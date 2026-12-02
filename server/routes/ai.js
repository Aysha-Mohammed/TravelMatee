
// server/routes/ai.js
// AI Trip Planner: recommendations, day-wise itinerary, restaurants,
// attractions and answers to travel questions, using Google Gemini.
const express = require('express');
const axios = require('axios');

const router = express.Router();

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const ALLOWED = {
  budget: ['Budget', 'Mid-range', 'Luxury'],
  travelWith: ['Solo', 'Couple', 'Family', 'Friends'],
  pace: ['Relaxed', 'Balanced', 'Packed'],
};

// Simple in-memory cache: the same request within 1 hour is answered instantly
// and does not use up the free Gemini quota.
const CACHE_TTL_MS = 60 * 60 * 1000;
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
  if (cache.size >= 100) cache.delete(cache.keys().next().value);
  cache.set(key, { time: Date.now(), data });
}

// ---------------------------------------------------------------------------
// Choosing a Gemini model
// Google renames models often, so we use GEMINI_MODEL from .env if it is set,
// and otherwise ask Google which "flash" models this API key can use.
// ---------------------------------------------------------------------------
let modelList = null;
let modelListTime = 0;

function versionOf(name) {
  const m = name.match(/gemini-(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

async function getModels(apiKey) {
  const fromEnv = (process.env.GEMINI_MODEL || '').trim();
  if (!modelList || Date.now() - modelListTime > CACHE_TTL_MS) {
    try {
      const r = await axios.get(`${GEMINI_BASE}/models`, {
        headers: { 'x-goog-api-key': apiKey },
        params: { pageSize: 200 },
        timeout: 15000,
      });
      modelList = (r.data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((n) => /flash/.test(n) && !/image|tts|audio|live|embedding/.test(n))
        .sort((a, b) => {
          // stable models before preview/experimental ones, then newest first
          const pa = /preview|exp/.test(a) ? 1 : 0;
          const pb = /preview|exp/.test(b) ? 1 : 0;
          if (pa !== pb) return pa - pb;
          return versionOf(b) - versionOf(a);
        });
      modelListTime = Date.now();
    } catch (err) {
      console.warn('Could not list Gemini models:', err.response?.status || '', err.message);
      modelList = [];
    }
  }
  const all = fromEnv ? [fromEnv, ...modelList.filter((m) => m !== fromEnv)] : modelList;
  return all.slice(0, 4); // try at most 4 models
}

async function callGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('AI is not set up yet: add GEMINI_API_KEY to server/.env and restart the server.');
    err.status = 500;
    throw err;
  }

  const models = await getModels(apiKey);
  if (models.length === 0) {
    const err = new Error('No Gemini model is available for this API key. Check that the key is correct.');
    err.status = 502;
    throw err;
  }

  let lastErr;
  for (const model of models) {
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
    };

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await axios.post(`${GEMINI_BASE}/models/${model}:generateContent`, body, {
          headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
          timeout: 90000,
        });
        const text = (r.data.candidates?.[0]?.content?.parts || [])
          .map((p) => p.text || '')
          .join('');
        if (!text) throw new Error('Gemini returned an empty answer');
        console.log(`Gemini answered with model ${model}`);
        return text;
      } catch (err) {
        lastErr = err;
        const status = err.response?.status;
        const msg = JSON.stringify(err.response?.data || err.message);
        console.warn(`Gemini request failed (${model}):`, status || '', msg.slice(0, 300));
        // Some models do not accept responseMimeType: retry once without it
        if (status === 400 && /responseMimeType|response_mime_type|generationConfig/i.test(msg) && body.generationConfig) {
          delete body.generationConfig;
          continue;
        }
        if (status === 400 || status === 401 || status === 403) {
          const e = new Error(
            status === 400 && /API key/i.test(msg)
              ? 'The Gemini API key is not valid. Check GEMINI_API_KEY in server/.env.'
              : 'Gemini refused the request. Check your API key and try again.'
          );
          e.status = 502;
          throw e;
        }
        break; // 404 (model gone), 429 (limit reached), 5xx, timeout: try the next model
      }
    }
  }

  const e = new Error(
    lastErr?.response?.status === 429
      ? 'The free AI limit has been reached for now. Please try again later.'
      : 'The AI service is busy right now. Please try again in a moment.'
  );
  e.status = 503;
  throw e;
}

// The model is asked for JSON only, but just in case it adds extra text or ```json fences
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('The AI answer was not valid JSON');
    return JSON.parse(text.slice(start, end + 1));
  }
}

function buildPrompt(p) {
  return `You are TravelMate, a friendly and practical travel assistant.
Plan a trip with these details:
- Destination: ${p.destination}
- Number of days: ${p.days}
- Interests: ${p.interests.length ? p.interests.join(', ') : 'general sightseeing'}
- Budget: ${p.budget}
- Travelling: ${p.travelWith}
- Pace: ${p.pace}
${p.question ? `- The traveller also asks: "${p.question}"` : ''}

Rules:
- Recommend only real, well-known places, attractions and restaurants that exist in or near ${p.destination}. If you are not sure a restaurant exists, suggest a type of food or a well-known food street or market instead of inventing a name.
- Match the interests, budget, travel group and pace. A "Relaxed" pace has 2 activities a day, "Balanced" 3, "Packed" 4.
- The itinerary must have exactly ${p.days} day(s), in order. Group places that are close to each other on the same day.
- Keep every description to one or two short sentences, in simple English.
- If the traveller asked a question, answer it helpfully in "answer"; otherwise set "answer" to "".
- If the destination is not a real place, set "summary" to a short message saying so and leave the lists empty.

Reply with ONLY a JSON object, no other text, in exactly this shape:
{
  "destination": "City, Country",
  "summary": "2-3 sentences about why this trip suits the traveller",
  "bestTimeToVisit": "short answer",
  "answer": "answer to the traveller's question, or empty string",
  "recommendedPlaces": [
    { "name": "", "category": "e.g. Historical place, Museum, Park, Market", "why": "why it matches their interests" }
  ],
  "itinerary": [
    {
      "day": 1,
      "title": "short theme for the day",
      "activities": [
        { "time": "Morning | Afternoon | Evening", "place": "", "description": "" }
      ],
      "meals": [
        { "meal": "Breakfast | Lunch | Dinner", "suggestion": "restaurant name or food to try", "note": "" }
      ]
    }
  ],
  "restaurants": [
    { "name": "", "cuisine": "", "priceRange": "$ | $$ | $$$", "why": "" }
  ],
  "attractions": [
    { "name": "", "type": "", "why": "", "tip": "" }
  ],
  "tips": ["practical tip"]
}
Give 5-8 recommendedPlaces, 4-6 restaurants, 5-8 attractions and 4-6 tips.`;
}

// Make sure every list exists and is an array, so the page never crashes on a missing field
function clean(plan) {
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    destination: String(plan.destination || ''),
    summary: String(plan.summary || ''),
    bestTimeToVisit: String(plan.bestTimeToVisit || ''),
    answer: String(plan.answer || ''),
    recommendedPlaces: list(plan.recommendedPlaces),
    itinerary: list(plan.itinerary).map((d, i) => ({
      day: d.day || i + 1,
      title: String(d.title || ''),
      activities: list(d.activities),
      meals: list(d.meals),
    })),
    restaurants: list(plan.restaurants),
    attractions: list(plan.attractions),
    tips: list(plan.tips).map(String),
  };
}

// POST /api/ai/plan
// body: { destination, days, interests[], budget, travelWith, pace, question? }
router.post('/plan', async (req, res) => {
  const b = req.body || {};
  const destination = String(b.destination || '').trim().slice(0, 100);
  const days = parseInt(b.days, 10);
  const interests = Array.isArray(b.interests)
    ? b.interests.map((i) => String(i).trim().slice(0, 40)).filter(Boolean).slice(0, 10)
    : [];
  const budget = ALLOWED.budget.includes(b.budget) ? b.budget : 'Mid-range';
  const travelWith = ALLOWED.travelWith.includes(b.travelWith) ? b.travelWith : 'Solo';
  const pace = ALLOWED.pace.includes(b.pace) ? b.pace : 'Balanced';
  const question = String(b.question || '').trim().slice(0, 500);

  if (!destination) {
    return res.status(400).json({ error: 'Enter a destination, for example "Kyoto, Japan".' });
  }
  if (!Number.isInteger(days) || days < 1 || days > 7) {
    return res.status(400).json({ error: 'Choose between 1 and 7 days.' });
  }

  const params = { destination, days, interests, budget, travelWith, pace, question };
  const cacheKey = JSON.stringify(params).toLowerCase();
  const cached = getCached(cacheKey);
  if (cached) return res.json(cached);

  try {
    const text = await callGemini(buildPrompt(params));
    const plan = clean(parseJson(text));
    setCached(cacheKey, plan);
    res.json(plan);
  } catch (err) {
    console.error('AI plan error:', err.message);
    res.status(err.status || 500).json({
      error: err.status ? err.message : 'Something went wrong while planning your trip. Please try again.',
    });
  }
});

module.exports = router;