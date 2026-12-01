import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./NearbyPlaces.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const CATEGORIES = [
  { id: "attractions", label: "Attractions" },
  { id: "historic", label: "Historic places" },
  { id: "hotels", label: "Hotels" },
  { id: "shopping", label: "Shopping" },
  { id: "restaurants", label: "Food & cafés" },
  { id: "nature", label: "Nature & parks" },
  { id: "religious", label: "Religious places" },
  { id: "entertainment", label: "Entertainment" },
  { id: "health", label: "Health & emergency" },
  { id: "transport", label: "Transport" },
];

const RADIUS_OPTIONS = [
  { value: 1000, label: "1 km" },
  { value: 2000, label: "2 km" },
  { value: 5000, label: "5 km" },
];

function formatDistance(metres) {
  return metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(1)} km`;
}

// Moves the map to the place the user clicked in the list
function FlyToPlace({ place }) {
  const map = useMap();

  useEffect(() => {
    if (place) map.flyTo([place.lat, place.lon], 16, { duration: 0.8 });
  }, [place, map]);

  return null;
}

function NearbyPlaces({
  lat,
  lon,
  placeName,
  category: controlledCategory, // optional: parent decides the tab
  onCategoryChange,
  eyebrow = "06 / NEARBY",
  title = "What's around you",
}) {
  const [coords, setCoords] = useState(
    lat != null && lon != null ? { lat, lon } : null
  );
  const [ownCategory, setOwnCategory] = useState("attractions");
  const category = controlledCategory || ownCategory;
  const setCategory = (id) =>
    onCategoryChange ? onCategoryChange(id) : setOwnCategory(id);
  const [radius, setRadius] = useState(2000);
  const [places, setPlaces] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | loading | error | done
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  // 1) If we weren't given coordinates, look the place up by name
  useEffect(() => {
    if (lat != null && lon != null) {
      // keep the same object if nothing changed, so we don't fetch twice
      setCoords((prev) =>
        prev && prev.lat === lat && prev.lon === lon ? prev : { lat, lon }
      );
      return;
    }
    if (!placeName) return;

    const controller = new AbortController();

    fetch(
      `${API_URL}/api/places/geocode?q=${encodeURIComponent(placeName)}`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => setCoords({ lat: data.lat, lon: data.lon }))
      .catch((err) => {
        if (err.name === "AbortError") return;
        setStatus("error");
        setErrorMessage(`We couldn't find ${placeName} on the map.`);
      });

    return () => controller.abort();
  }, [lat, lon, placeName]);

  // 2) Load nearby places whenever the location, category or radius changes
  useEffect(() => {
    if (!coords) return;

    const controller = new AbortController();
    setStatus("loading");
    setSelectedId(null);

    const params = new URLSearchParams({
      lat: coords.lat,
      lon: coords.lon,
      category,
      radius,
    });

    fetch(`${API_URL}/api/places/nearby?${params}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Something went wrong");
        return data;
      })
      .then((data) => {
        setPlaces(data);
        setStatus("done");
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setPlaces([]);
        setStatus("error");
        setErrorMessage(err.message);
      });

    return () => controller.abort();
  }, [coords, category, radius]);

  const selectedPlace = places.find((p) => p.id === selectedId) || null;
  const categoryLabel =
    CATEGORIES.find((c) => c.id === category)?.label.toLowerCase() || "places";

  return (
    <section className="magazine-section nearby-section">
      <div className="section-heading">
        <span>{eyebrow}</span>
        <h2>{title}</h2>
      </div>

      {/* Category tabs + radius */}
      <div className="nearby-controls">
        <div className="nearby-tabs" role="tablist">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={category === c.id}
              className={`nearby-tab ${category === c.id ? "active" : ""}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <label className="nearby-radius">
          Within
          <select
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
          >
            {RADIUS_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="nearby-layout">
        {/* LIST */}
        <div className="nearby-list">
          {status === "loading" && (
            <p className="nearby-message">Finding {categoryLabel} nearby…</p>
          )}

          {status === "error" && (
            <p className="nearby-message nearby-error">{errorMessage}</p>
          )}

          {status === "done" && places.length === 0 && (
            <p className="nearby-message">
              No {categoryLabel} found within {formatDistance(radius)}. Try a
              bigger distance.
            </p>
          )}

          {status === "done" &&
            places.map((place, index) => (
              <article
                key={place.id}
                className={`nearby-card ${
                  selectedId === place.id ? "selected" : ""
                }`}
                onClick={() => setSelectedId(place.id)}
              >
                <span className="nearby-number">
                  {String(index + 1).padStart(2, "0")}
                </span>

                <div className="nearby-info">
                  <p className="nearby-type">
                    {place.type.toUpperCase()}
                    {place.stars && ` · ${"★".repeat(Number(place.stars) || 0)}`}
                  </p>

                  <h3>{place.name}</h3>

                  {place.address && (
                    <p className="nearby-address">{place.address}</p>
                  )}

                  <div className="nearby-meta">
                    <span>{formatDistance(place.distance)} away</span>

                    <a
                      href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=18/${place.lat}/${place.lon}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      View on map ↗
                    </a>

                    {place.website && (
                      <a
                        href={place.website}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        Website ↗
                      </a>
                    )}
                  </div>
                </div>
              </article>
            ))}
        </div>

        {/* MAP */}
        <div className="nearby-map-wrapper">
          {coords ? (
            <MapContainer
              center={[coords.lat, coords.lon]}
              zoom={14}
              scrollWheelZoom={false}
              className="nearby-map"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {/* The destination centre */}
              <CircleMarker
                center={[coords.lat, coords.lon]}
                radius={9}
                pathOptions={{
                  color: "#ffffff",
                  weight: 3,
                  fillColor: "#a47e4f",
                  fillOpacity: 1,
                }}
              >
                <Tooltip>{placeName} centre</Tooltip>
              </CircleMarker>

              {places.map((place) => {
                const isSelected = place.id === selectedId;
                return (
                  <CircleMarker
                    key={place.id}
                    center={[place.lat, place.lon]}
                    radius={isSelected ? 11 : 7}
                    pathOptions={{
                      color: "#ffffff",
                      weight: 2,
                      fillColor: isSelected ? "#a47e4f" : "#315b48",
                      fillOpacity: 0.95,
                    }}
                    eventHandlers={{ click: () => setSelectedId(place.id) }}
                  >
                    <Popup>
                      <strong>{place.name}</strong>
                      <br />
                      {place.type} · {formatDistance(place.distance)}
                    </Popup>
                  </CircleMarker>
                );
              })}

              <FlyToPlace place={selectedPlace} />
            </MapContainer>
          ) : (
            <div className="nearby-map nearby-map-placeholder">
              Loading map…
            </div>
          )}
        </div>
      </div>

      <p className="nearby-credit">
        Place data © OpenStreetMap contributors
      </p>
    </section>
  );
}

export default NearbyPlaces;