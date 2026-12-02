
import { useState } from "react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import "./DestinationDetails.css";
import "./AiAssistant.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const INTERESTS = [
  "History & culture",
  "Food",
  "Nature",
  "Shopping",
  "Art & museums",
  "Religious sites",
  "Adventure",
  "Nightlife",
  "Relaxation",
  "Photography",
];

const BUDGETS = ["Budget", "Mid-range", "Luxury"];
const TRAVEL_WITH = ["Solo", "Couple", "Family", "Friends"];
const PACES = ["Relaxed", "Balanced", "Packed"];

function mapLink(name, destination) {
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(
    `${name}, ${destination}`
  )}`;
}

function AiAssistant({ initialDestination, onNavigate, onSearch, user, onLogout }) {
  const [form, setForm] = useState({
    destination: initialDestination || "",
    days: 3,
    interests: [],
    budget: "Mid-range",
    travelWith: "Solo",
    pace: "Balanced",
    question: "",
  });
  const [formError, setFormError] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | error | done
  const [errorMessage, setErrorMessage] = useState("");
  const [plan, setPlan] = useState(null);

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    if (field === "destination") setFormError("");
  }

  function toggleInterest(interest) {
    setForm((f) => ({
      ...f,
      interests: f.interests.includes(interest)
        ? f.interests.filter((i) => i !== interest)
        : [...f.interests, interest],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.destination.trim()) {
      setFormError("Enter a destination first.");
      return;
    }

    setStatus("loading");
    setPlan(null);

    try {
      const res = await fetch(`${API_URL}/api/ai/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, destination: form.destination.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong");
      setPlan(data);
      setStatus("done");
      setTimeout(() => {
        document
          .getElementById("ai-results")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } catch (err) {
      setStatus("error");
      setErrorMessage(
        err.message === "Failed to fetch"
          ? "Can't reach the TravelMate server. Make sure it is running."
          : err.message
      );
    }
  }

  const destination = plan?.destination || form.destination;

  return (
    <main className="magazine-page ai-page">
      <Navbar onNavigate={onNavigate} user={user} onLogout={onLogout} />

      {/* INTRO + FORM */}
      <section className="ai-shell">
        <p className="eyebrow">AI TRIP PLANNER</p>
        <h1 className="ai-title">Plan your trip in seconds.</h1>
        <p className="ai-intro">
          Tell us where you're going and what you enjoy. TravelMate's AI will
          recommend places, plan each day, suggest restaurants and answer your
          travel questions.
        </p>

        <form className="ai-form" onSubmit={handleSubmit}>
          <div className="ai-row">
            <label className="ai-field ai-grow">
              <span>Destination</span>
              <input
                value={form.destination}
                onChange={(e) => update("destination", e.target.value)}
                placeholder="e.g. Kyoto, Japan"
              />
              {formError && <em className="ai-field-error">{formError}</em>}
            </label>

            <label className="ai-field">
              <span>Days</span>
              <select
                value={form.days}
                onChange={(e) => update("days", Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>
                    {d} {d === 1 ? "day" : "days"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="ai-field">
            <span>Interests</span>
            <div className="ai-chips">
              {INTERESTS.map((interest) => (
                <button
                  type="button"
                  key={interest}
                  className={`ai-chip ${
                    form.interests.includes(interest) ? "active" : ""
                  }`}
                  aria-pressed={form.interests.includes(interest)}
                  onClick={() => toggleInterest(interest)}
                >
                  {interest}
                </button>
              ))}
            </div>
          </div>

          <div className="ai-row">
            <label className="ai-field">
              <span>Budget</span>
              <select
                value={form.budget}
                onChange={(e) => update("budget", e.target.value)}
              >
                {BUDGETS.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>

            <label className="ai-field">
              <span>Travelling</span>
              <select
                value={form.travelWith}
                onChange={(e) => update("travelWith", e.target.value)}
              >
                {TRAVEL_WITH.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>

            <label className="ai-field">
              <span>Pace</span>
              <select
                value={form.pace}
                onChange={(e) => update("pace", e.target.value)}
              >
                {PACES.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="ai-field">
            <span>Any travel question? (optional)</span>
            <textarea
              rows={3}
              value={form.question}
              onChange={(e) => update("question", e.target.value)}
              placeholder="e.g. Do I need a visa? What should I wear? Is it safe to walk at night?"
            />
          </label>

          <button
            type="submit"
            className="ai-submit"
            disabled={status === "loading"}
          >
            {status === "loading" ? "Planning your trip…" : "Plan my trip"}
          </button>
        </form>

        {status === "loading" && (
          <p className="ai-message">
            Planning your trip to {form.destination}… this can take up to 30
            seconds.
          </p>
        )}

        {status === "error" && (
          <p className="ai-message ai-error">{errorMessage}</p>
        )}
      </section>

      {/* RESULTS */}
      {status === "done" && plan && (
        <div id="ai-results">
          <section className="ai-summary">
            <p className="eyebrow">YOUR TRIP</p>
            <h2>{destination}</h2>
            {plan.summary && <p>{plan.summary}</p>}
            {plan.bestTimeToVisit && (
              <div className="best-time">
                <span>BEST TIME TO VISIT</span>
                <strong>{plan.bestTimeToVisit}</strong>
              </div>
            )}
          </section>

          {plan.answer && (
            <section className="ai-section">
              <div className="ai-answer">
                <span className="eyebrow">YOUR QUESTION</span>
                <p className="ai-question">{form.question}</p>
                <p>{plan.answer}</p>
              </div>
            </section>
          )}

          {plan.recommendedPlaces.length > 0 && (
            <section className="ai-section">
              <div className="section-heading">
                <span>01 / FOR YOU</span>
                <h2>Places you'll love</h2>
              </div>
              <div className="ai-grid">
                {plan.recommendedPlaces.map((p, i) => (
                  <article className="ai-card" key={`${p.name}-${i}`}>
                    <span className="ai-card-type">
                      {(p.category || "Place").toUpperCase()}
                    </span>
                    <h3>{p.name}</h3>
                    <p>{p.why}</p>
                    <a href={mapLink(p.name, destination)} target="_blank" rel="noreferrer">
                      View on map
                    </a>
                  </article>
                ))}
              </div>
            </section>
          )}

          {plan.itinerary.length > 0 && (
            <section className="ai-section ai-itinerary-section">
              <div className="section-heading">
                <span>02 / ITINERARY</span>
                <h2>Day by day</h2>
              </div>
              <div className="ai-days">
                {plan.itinerary.map((day) => (
                  <article className="ai-day" key={day.day}>
                    <div className="ai-day-head">
                      <span>DAY {String(day.day).padStart(2, "0")}</span>
                      <h3>{day.title}</h3>
                    </div>

                    <ul className="ai-activities">
                      {day.activities.map((a, i) => (
                        <li key={i}>
                          <span className="ai-time">{a.time}</span>
                          <div>
                            <strong>{a.place}</strong>
                            <p>{a.description}</p>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {day.meals.length > 0 && (
                      <div className="ai-meals">
                        {day.meals.map((m, i) => (
                          <p key={i}>
                            <span>{m.meal}:</span> {m.suggestion}
                            {m.note && <em> — {m.note}</em>}
                          </p>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {(plan.restaurants.length > 0 || plan.attractions.length > 0) && (
            <section className="lifestyle-section">
              <div className="lifestyle-column">
                <span className="eyebrow">03 / RESTAURANTS</span>
                <h2>Where to eat.</h2>
                {plan.restaurants.map((r, i) => (
                  <div className="lifestyle-item" key={i}>
                    <strong>{r.name}</strong>
                    {(r.cuisine || r.priceRange) && (
                      <span className="ai-meta">
                        {" "}
                        · {[r.cuisine, r.priceRange].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    <br />
                    {r.why}
                  </div>
                ))}
              </div>

              <div className="lifestyle-column">
                <span className="eyebrow">04 / ATTRACTIONS</span>
                <h2>Don't miss.</h2>
                {plan.attractions.map((a, i) => (
                  <div className="lifestyle-item" key={i}>
                    <strong>{a.name}</strong>
                    {a.type && <span className="ai-meta"> · {a.type}</span>}
                    <br />
                    {a.why}
                    {a.tip && <em className="ai-tip"> Tip: {a.tip}</em>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {plan.tips.length > 0 && (
            <section className="experience-section">
              <div className="section-heading">
                <span>05 / TIPS</span>
                <h2>Good to know</h2>
              </div>
              <ul className="experience-list">
                {plan.tips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="ai-actions">
            <button
              type="button"
              className="ai-submit"
              onClick={() => onSearch(destination)}
            >
              Explore nearby places in {destination}
            </button>
            <p className="ai-disclaimer">
              These suggestions are made by AI and may contain mistakes. Check
              opening hours, prices and travel rules before you go.
            </p>
          </section>
        </div>
      )}

      <Footer onNavigate={onNavigate} />
    </main>
  );
}

export default AiAssistant;