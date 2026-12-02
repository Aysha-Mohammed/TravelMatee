// server/routes/places.js
// Nearby places (OpenStreetMap Overpass API) + city geocoding (Nominatim).
const express = require('express');
const axios = require('axios');

const router = express.Router();

const OVERPASS_URLS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

// OSM asks every app to identify itself
const USER_AGENT = 'TravelMate/1.0 (student travel project)';

// Each TravelMate category -> one or more OSM tag filters
const CATEGORIES = {
  hotels: {
    label: 'Hotels',
    filters: ['["tourism"~"^(hotel|hostel|guest_house|motel|apartment)$"]'],
  },
  attractions: {
    label: 'Attractions',
    filters: ['["tourism"~"^(attraction|museum|viewpoint|gallery|zoo|theme_park|aquarium)$"]'],
  },
  historic: {
    label: 'Historic places',
    filters: ['["historic"]'],
  },
  shopping: {
    label: 'Shopping',
    filters: [
      '["shop"~"^(mall|department_store|gift|souvenir|clothes|jewelry|art|books|craft)$"]',
      '["amenity"="marketplace"]',
    ],
  },
  restaurants: {
    label: 'Food & cafés',
    filters: ['["amenity"~"^(restaurant|cafe|fast_food|food_court)$"]'],
  },
  nature: {
    label: 'Nature & parks',
    filters: [
      '["leisure"~"^(park|garden|nature_reserve)$"]',
      '["natural"~"^(beach|peak|waterfall|cave_entrance)$"]',
    ],
  },
  religious: {
    label: 'Religious places',
    filters: ['["amenity"="place_of_worship"]'],
  },
  entertainment: {
    label: 'Entertainment',
    filters: [
      '["amenity"~"^(cinema|theatre|arts_centre|nightclub)$"]',
      '["leisure"~"^(water_park|amusement_arcade|stadium)$"]',
    ],
  },
  health: {
    label: 'Health & emergency',
    filters: [
      '["amenity"~"^(hospital|clinic|pharmacy|police)$"]',
    ],
  },
  transport: {
    label: 'Transport',
    filters: [
      '["railway"~"^(station|halt)$"]',
      '["amenity"~"^(bus_station|ferry_terminal|car_rental)$"]',
    ],
  },
};

// Simple in-memory cache so we don't hammer the free public servers
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_CACHE_ENTRIES = 200;
const cache = new Map();

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.time > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value); // drop the oldest entry
  }
  cache.set(key, { time: Date.now(), data });
}

// Distance between two coordinates in metres (Haversine formula)
function distanceInMetres(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function prettyType(tags) {
  if (tags.amenity === 'place_of_worship' && tags.religion) {
    const religion = tags.religion.replace(/_/g, ' ');
    return `${religion.charAt(0).toUpperCase() + religion.slice(1)} place of worship`;
  }
  const raw =
    tags.tourism || tags.historic || tags.shop || tags.amenity ||
    tags.leisure || tags.natural || tags.railway || 'place';
  const text = raw === 'yes' ? 'historic site' : raw.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildAddress(tags) {
  const street = [tags['addr:housenumber'], tags['addr:street']]
    .filter(Boolean)
    .join(' ');
  return [street, tags['addr:city']].filter(Boolean).join(', ');
}

// Ask all Overpass servers at the same time and use the first good answer
async function runOverpass(query) {
  const body = new URLSearchParams({ data: query }).toString();
  const controllers = OVERPASS_URLS.map(() => new AbortController());

  const attempts = OVERPASS_URLS.map((url, i) =>
    axios
      .post(url, body, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
        },
        timeout: 45000,
        signal: controllers[i].signal,
      })
      .then((response) => {
        if (!response.data || !Array.isArray(response.data.elements)) {
          throw new Error('Unexpected response');
        }
        // got an answer: cancel the slower servers
        controllers.forEach((c, j) => {
          if (j !== i) c.abort();
        });
        console.log(`Overpass answered from ${url}`);
        return response.data;
      })
      .catch((err) => {
        if (!axios.isCancel(err)) {
          console.warn(
            `Overpass request failed at ${url}:`,
            err.response?.status || '',
            err.message
          );
        }
        throw err;
      })
  );

    try {
    return await Promise.any(attempts);
  } catch (allFailed) {
    console.error('Overpass errors:',allFailed);
    throw new Error('All Overpass servers failed or timed out', {cause: allFailed});
  }
}

// GET /api/places/categories
router.get('/categories', (req, res) => {
  res.json(
    Object.entries(CATEGORIES).map(([id, c]) => ({ id, label: c.label }))
  );
});

// GET /api/places/nearby?lat=48.8566&lon=2.3522&category=hotels&radius=2000
router.get('/nearby', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  const category = req.query.category || 'attractions';
  const radius = Math.min(Math.max(Number(req.query.radius) || 2000, 200), 5000);
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 50);

  // Validate numbers so nothing unexpected ends up inside the query
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
      !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Valid lat and lon are required' });
  }
  if (!CATEGORIES[category]) {
    return res.status(400).json({
      error: `Unknown category. Use one of: ${Object.keys(CATEGORIES).join(', ')}`,
    });
  }

  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)},${category},${radius}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached.slice(0, limit));

  const statements = CATEGORIES[category].filters
    .map((f) => `  nwr${f}["name"](around:${radius},${lat},${lon});`)
    .join('\n');

  const query = `[out:json][timeout:25];
(
${statements}
);
out center tags 80;`;

  try {
    const data = await runOverpass(query);

    const places = (data.elements || [])
      .map((el) => {
        const placeLat = el.lat ?? el.center?.lat;
        const placeLon = el.lon ?? el.center?.lon;
        if (placeLat == null || placeLon == null) return null;
        const tags = el.tags || {};
        return {
          id: `${el.type}/${el.id}`,
          name: tags['name:en'] || tags.name,
          type: prettyType(tags),
          lat: placeLat,
          lon: placeLon,
          distance: distanceInMetres(lat, lon, placeLat, placeLon),
          address: buildAddress(tags),
          website: tags.website || tags['contact:website'] || '',
          phone: tags.phone || tags['contact:phone'] || '',
          openingHours: tags.opening_hours || '',
          stars: tags.stars || '',
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.distance - b.distance);

    setCached(cacheKey, places);
    res.json(places.slice(0, limit));
  } catch (err) {
    console.error('Nearby places error:', err.message);
    res.status(503).json({
      error: 'The map service is busy right now. Please try again in a moment.',
    });
  }
});

// GET /api/places/geocode?q=Cox's Bazar  ->  { name, lat, lon }
router.get('/geocode', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Query "q" is required' });

  const cacheKey = `geocode:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const response = await axios.get(NOMINATIM_URL, {
      params: { q, format: 'json', limit: 1 },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 15000,
    });

    const first = response.data?.[0];
    if (!first) return res.status(404).json({ error: 'Place not found' });

    const result = {
      name: first.display_name,
      lat: Number(first.lat),
      lon: Number(first.lon),
    };
    setCached(cacheKey, result);
    res.json(result);
  } catch (err) {
    console.error('Geocode error:', err.message);
    res.status(503).json({ error: 'Could not look up that place right now' });
  }
});

// ---------------------------------------------------------------------------
// Place overview: everything the search results page needs for ANY city/country
// ---------------------------------------------------------------------------

// Results of these types are already "a town", so we search around them directly.
// Anything bigger (country, state, province, region…) gets a hub city instead.
const LOCAL_TYPES = new Set([
  'city', 'town', 'village', 'hamlet', 'suburb', 'neighbourhood', 'quarter',
  'city_district', 'borough', 'municipality', 'island', 'islet',
]);

function parsePopulation(value) {
  const n = parseInt(String(value || '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

// For a country -> its capital. For a state/region -> its biggest city.
async function findHubCity(osmType, osmId, isCountry) {
  if (osmType !== 'relation' || !osmId) return null;

  const areaId = 3600000000 + Number(osmId); // Overpass area id for a relation
  const query = `[out:json][timeout:25];
area(id:${areaId})->.a;
node["place"="city"](area.a);
out body;`;

  const data = await runOverpass(query);
  const cities = (data.elements || []).filter((el) => el.tags?.name);
  if (cities.length === 0) return null;

  let hub = null;
  if (isCountry) {
    hub = cities.find((c) => ['yes', '2'].includes(c.tags.capital));
  }
  if (!hub) {
    hub = cities.reduce((best, c) =>
      parsePopulation(c.tags.population) > parsePopulation(best.tags.population)
        ? c
        : best
    );
  }

  return {
    name: hub.tags['name:en'] || hub.tags.name,
    lat: hub.lat,
    lon: hub.lon,
  };
}

// A nice landscape photo: Wikivoyage banner first, then the Wikipedia lead image
async function findCoverImage(title) {
  const headers = { 'User-Agent': USER_AGENT };

  try {
    const r = await axios.get('https://en.wikivoyage.org/w/api.php', {
      params: {
        action: 'query',
        titles: title,
        prop: 'pageprops',
        ppprop: 'wpb_banner',
        redirects: 1,
        format: 'json',
      },
      headers,
      timeout: 10000,
    });
    const page = Object.values(r.data?.query?.pages || {})[0];
    const banner = page?.pageprops?.wpb_banner;
    if (banner) {
      return {
        url: `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(banner)}?width=1800`,
        credit: 'Wikivoyage',
      };
    }
  } catch (err) {
    console.warn('Wikivoyage image lookup failed:', err.message);
  }

  try {
    const r = await axios.get('https://en.wikipedia.org/w/api.php', {
      params: {
        action: 'query',
        titles: title,
        prop: 'pageimages',
        piprop: 'thumbnail|name',
        pithumbsize: 1600,
        redirects: 1,
        format: 'json',
      },
      headers,
      timeout: 10000,
    });
    const page = Object.values(r.data?.query?.pages || {})[0];
    const fileName = page?.pageimage || '';
    const src = page?.thumbnail?.source;
    // skip flags, maps and emblems — we want a scenic photo
    if (src && !/flag|map|locator|location|coat_of_arms|emblem|seal|\.svg$/i.test(fileName)) {
      return { url: src, credit: 'Wikipedia' };
    }
  } catch (err) {
    console.warn('Wikipedia image lookup failed:', err.message);
  }

  return null;
}

// GET /api/places/overview?q=Kyoto, Japan
router.get('/overview', async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.status(400).json({ error: 'Type a city or country to search' });

  const cacheKey = `overview:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  let found;
  try {
    const response = await axios.get(NOMINATIM_URL, {
      params: {
        q,
        format: 'jsonv2',
        limit: 1,
        addressdetails: 1,
        'accept-language': 'en',
      },
      headers: { 'User-Agent': USER_AGENT },
      timeout: 15000,
    });
    found = response.data?.[0];
  } catch (err) {
    console.error('Overview geocode error:', err.message);
    return res.status(503).json({ error: 'Could not look up that place right now. Please try again.' });
  }

  if (!found) {
    return res.status(404).json({
      error: `We couldn't find "${q}". Try a city and country, like "Kyoto, Japan".`,
    });
  }

  const type = found.addresstype || found.type || 'place';
  const name = found.name || found.display_name.split(',')[0];
  const isCountry = type === 'country';

  let centre = { name, lat: Number(found.lat), lon: Number(found.lon) };

  // Countries and states are too big to search "nearby" from their middle point
  if (!LOCAL_TYPES.has(type)) {
    try {
      const hub = await findHubCity(found.osm_type, found.osm_id, isCountry);
      if (hub) centre = hub;
    } catch (err) {
      console.warn('Hub city lookup failed, using centre point:', err.message);
    }
  }

  const image = await findCoverImage(name);

  const result = {
    query: q,
    name,
    type,
    country: found.address?.country || '',
    countryCode: (found.address?.country_code || '').toUpperCase(),
    centreName: centre.name,
    lat: centre.lat,
    lon: centre.lon,
    image: image?.url || '',
    imageCredit: image?.credit || '',
  };

  setCached(cacheKey, result);
  res.json(result);
});

module.exports = router;

