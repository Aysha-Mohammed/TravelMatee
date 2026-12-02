# ✈ TravelMate - Your Personal Travel Guide

TravelMate is a web-based travel assistance platform. Search any city or country and instantly see nearby hotels, tourist attractions, historical places, restaurants, shopping areas and more, on a list and an interactive map. Read guides for featured destinations, and let AI plan a day-by-day trip for you. Built with the MERN stack (MongoDB, Express, React, Node.js) and free OpenStreetMap data, so it works for destinations anywhere in the world.

## Features
- Search any destination: type a city, region or country (e.g. Japan, Kyoto, Japan, Cox's Bazar) and see a cover photo, the name with its country code, and 10 place categories.
- Nearby places in 10 categories: Historical places, Hotels and stays, Shopping, Tourist attractions, Food and cafés, Nature and parks, Religious places, Entertainment, Health and emergency, Transport.
- Interactive map: places shown as markers on an OpenStreetMap map. Click a place to highlight it and zoom in. Choose a search distance of 1, 2 or 5 km.
- Smart centring: countries are centred on their capital (Japan → Tokyo) and states on their largest city (California → Los Angeles).
- AI Trip Planner: enter destination, days, interests, budget, who's travelling and pace. Google Gemini returns recommended places, a day-wise itinerary with meals, restaurants, attractions, tips and answers to your travel questions.
- Destination guides: magazine-style guides for Paris, Bali and New York.
- User accounts: sign up and log in, with passwords securely hashed.
- Responsive design: works on desktop and mobile.

## Tech Stack
| Part | Technology |
|---|---|
| Frontend | React 19, Vite 8, HTML, CSS, JavaScript |
| Maps | Leaflet, React-Leaflet, OpenStreetMap tiles |
| Backend | Node.js, Express 5, axios, bcryptjs, cors, dotenv |
| Database | MongoDB Atlas with Mongoose |
| Place Data | Nominatim (geocoding) and Overpass API (nearby places), from OpenStreetMap |
| Photo | Wikivoyage & Wikipedia |
| AI | Google Gemini API (free tier) |

```
travelmate/
├── node_modules/
├── public/
├── server/                     # Backend (Node.js + Express)
│   ├── models/
│   │   ├── User.js             # User account: name, email, hashed password
│   │   └── Destination.js      # Destination: name, country, description, image
│   ├── routes/
│   │   ├── places.js           # Place search, nearby places, geocoding
│   │   └── ai.js               # AI Trip Planner (Gemini)
│   ├── .env                   # Secrets (not uploaded to GitHub)
|   ├── node_modules/
│   ├── package.json
│   └── server.js               # Starts the server, auth routes, connects routes
├── src/                        # Frontend (React)
│   ├── components/
│   │   ├── Navbar.jsx
│   │   ├── Footer.jsx
│   │   ├── Hero.jsx
│   │   ├── DestinationCard.jsx
│   │   └── NearbyPlaces.jsx    # Category tabs, list and map
│   ├── pages/
│   │   ├── Home.jsx
│   │   ├── Explore.jsx
│   │   ├── Login.jsx
│   │   ├── DestinationDetails.jsx  # Paris, Bali, New York guides
│   │   ├── PlaceOverview.jsx       # Search results page
│   │   └── AiAssistant.jsx         # AI Trip Planner page
│   ├── App.jsx                 # Decides which page to show
│   └── main.jsx
├── eslint.config.js
├── index.html
├── package.json
├── package-lock.json
└── vite.config.js
```

## 👩‍💻 Contributors
Developed as a collaborative project by:
- Nusrat Jahan Nuva
  Id: 241-115-082
- Aysha Mohammed
  Id: 241-115-081

Department of Computer Science & Engineering
Metropolitan University
