import { useEffect, useRef, useState } from "react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import NearbyPlaces from "../components/NearbyPlaces";
import "./DestinationDetails.css";
import "./PlaceOverview.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const CATEGORY_CARDS = [
  { id: "historic", title: "Historical places", subtitle: "Temples, monuments and castles", icon: "landmark" },
  { id: "hotels", title: "Hotels and stays", subtitle: "Accommodation options", icon: "bed" },
  { id: "shopping", title: "Shopping", subtitle: "Markets and shopping malls", icon: "bag" },
  { id: "attractions", title: "Tourist attractions", subtitle: "Popular places and activities", icon: "pin" },
  { id: "restaurants", title: "Food and cafés", subtitle: "Restaurants, cafés and street food", icon: "cup" },
  { id: "nature", title: "Nature and parks", subtitle: "Parks, gardens, beaches and viewpoints", icon: "tree" },
  { id: "religious", title: "Religious places", subtitle: "Mosques, temples, churches and shrines", icon: "dome" },
  { id: "entertainment", title: "Entertainment", subtitle: "Cinemas, theatres and nightlife", icon: "ticket" },
  { id: "health", title: "Health and emergency", subtitle: "Hospitals, pharmacies and police", icon: "cross" },
  { id: "transport", title: "Transport", subtitle: "Stations, terminals and car rental", icon: "bus" },
];

function Icon({ name }) {
  const common = {
    width: 26,
    height: 26,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  if (name === "landmark") {
    return (
      <svg {...common}>
        <path d="M3 21h18M5 21v-9M9.5 21v-9M14.5 21v-9M19 21v-9M3 12h18M12 3 3 8.5h18L12 3z" />
      </svg>
    );
  }
  if (name === "bed") {
    return (
      <svg {...common}>
        <path d="M3 6v13M21 19v-5a3 3 0 0 0-3-3h-8v6M3 17h18" />
        <circle cx="6.5" cy="12.5" r="1.6" />
      </svg>
    );
  }
  if (name === "bag") {
    return (
      <svg {...common}>
        <path d="M6 8h12l-1 13H7L6 8z" />
        <path d="M9 8V6.5a3 3 0 0 1 6 0V8" />
      </svg>
    );
  }
  if (name === "cup") {
    return (
      <svg {...common}>
        <path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z" />
        <path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3" />
      </svg>
    );
  }
  if (name === "tree") {
    return (
      <svg {...common}>
        <path d="M12 3 6 11h3l-4 6h14l-4-6h3L12 3z" />
        <path d="M12 17v4" />
      </svg>
    );
  }
  if (name === "dome") {
    return (
      <svg {...common}>
        <path d="M4 21h16M5 21v-8h14v8M7 13a5 5 0 0 1 10 0M12 4v4M10 21v-4a2 2 0 0 1 4 0v4" />
      </svg>
    );
  }
  if (name === "ticket") {
    return (
      <svg {...common}>
        <path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v8a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2V8z" />
        <path d="M14 6v12" strokeDasharray="2 2" />
      </svg>
    );
  }
  if (name === "cross") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <path d="M12 8v8M8 12h8" />
      </svg>
    );
  }
  if (name === "bus") {
    return (
      <svg {...common}>
        <rect x="5" y="3" width="14" height="14" rx="3" />
        <path d="M5 11h14M8 17v3M16 17v3" />
        <circle cx="8.5" cy="14" r="0.6" />
        <circle cx="15.5" cy="14" r="0.6" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function PlaceOverview({ query, onNavigate, onSearch, user, onLogout }) {
  const [place, setPlace] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | error | done
  const [errorMessage, setErrorMessage] = useState("");
  const [category, setCategory] = useState(null);
  const [searchText, setSearchText] = useState(query || "");
  const nearbyRef = useRef(null);

  // Load the overview whenever the search changes
  useEffect(() => {
    setSearchText(query || "");
    setCategory(null);
    setPlace(null);

    if (!query) {
      setStatus("error");
      setErrorMessage("Type a city or country to start exploring.");
      return;
    }

    const controller = new AbortController();
    setStatus("loading");

    fetch(`${API_URL}/api/places/overview?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Something went wrong");
        return data;
      })
      .then((data) => {
        setPlace(data);
        setStatus("done");
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setStatus("error");
        setErrorMessage(err.message);
      });

    return () => controller.abort();
  }, [query]);

  function openCategory(id) {
    setCategory(id);
    // wait for the nearby section to render, then scroll to it
    setTimeout(() => {
      nearbyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function handleSubmit(e) {
    e.preventDefault();
    const text = searchText.trim();
    if (text) onSearch(text);
  }

  const showsCountry =
    place && place.type !== "country" && place.country && place.country !== place.name;

  return (
    <main className="magazine-page place-page">
      <Navbar onNavigate={onNavigate} user={user} onLogout={onLogout} />

      <section className="place-shell">
        {/* Search again */}
        <form className="search-box place-search" onSubmit={handleSubmit}>
          <span aria-hidden="true">
            <Icon name="pin" />
          </span>
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search a city or country, e.g. Kyoto, Japan"
            aria-label="Search a city or country"
          />
          <button type="submit">Explore</button>
        </form>

        {/* Loading skeleton */}
        {status === "loading" && (
          <div className="place-card" aria-busy="true">
            <div className="place-hero place-skeleton" />
            <div className="place-skeleton-line wide" />
            <div className="place-skeleton-line" />
          </div>
        )}

        {/* Not found / error */}
        {status === "error" && (
          <div className="place-card place-error">
            <h2>Let's try that again</h2>
            <p>{errorMessage}</p>
          </div>
        )}

        {/* The overview card */}
        {status === "done" && place && (
          <article className="place-card">
            <div className="place-hero">
              {place.image ? (
                <img src={place.image} alt={`${place.name} scenery`} />
              ) : (
                <div className="place-hero-fallback">
                  <span>{place.name}</span>
                </div>
              )}

              {place.imageCredit && (
                <span className="place-credit">{place.imageCredit}</span>
              )}
            </div>

            <h1 className="place-title">
              {place.name}
              {place.countryCode && <small>{place.countryCode}</small>}
            </h1>

            <p className="place-subtitle">
              {showsCountry && `${place.country} · `}
              Explore your destination with TravelMate
            </p>
            
            {onPlanTrip && (
              <button
                type="button"
                className="place-ai-button"
                onClick={() => onPlanTrip(place.name)}
              >
                ✦ Plan a trip to {place.name} with AI
              </button>
            )} 

            <div className="place-categories">
              {CATEGORY_CARDS.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className={`place-category ${
                    category === card.id ? "active" : ""
                  }`}
                  onClick={() => openCategory(card.id)}
                >
                  <span className="place-category-icon">
                    <Icon name={card.icon} />
                  </span>
                  <strong>{card.title}</strong>
                  <span>{card.subtitle}</span>
                </button>
              ))}
            </div>

            {place.centreName && place.centreName !== place.name && (
              <p className="place-note">
                {place.name} is a big area, so nearby places are shown around{" "}
                {place.centreName}.
              </p>
            )}
          </article>
        )}
      </section>

      {/* Nearby list + map, opened by the cards */}
      {status === "done" && place && category && (
        <div ref={nearbyRef}>
          <NearbyPlaces
            key={`${place.lat},${place.lon}`}
            lat={place.lat}
            lon={place.lon}
            placeName={place.centreName || place.name}
            category={category}
            onCategoryChange={setCategory}
            eyebrow="NEARBY"
            title={`Around ${place.centreName || place.name}`}
          />
        </div>
      )}

      <Footer onNavigate={onNavigate} />
    </main>
  );
}

export default PlaceOverview;
