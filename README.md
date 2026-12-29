# KAIROS

KAIROS is a responsive, space-inspired weather dashboard for exploring live conditions anywhere on Earth. Search a city, allow optional browser geolocation, or choose a place on the interactive globe or map. Weather and air-quality readings come from live APIs; if a request fails, the page reports the problem instead of showing sample weather.

## Features

- Worldwide city search with Open-Meteo Geocoding and an OpenStreetMap Nominatim search fallback.
- Optional location permission, requested only after you choose **Allow location**. There is no silent default city.
- Current conditions, hourly and seven-day forecasts, temperature chart, feels-like temperature, UV, sunrise and sunset, dew point, wind gusts, pressure, and visibility.
- Interactive Three.js satellite Earth with texture-aligned geographic picking, a highlighted selected-country outline, Natural Earth borders, and front-facing country labels. City markers are geocoded at runtime through Open-Meteo; wheel and pinch zoom switch from country to city labels, and clicking a marker or globe point loads live weather.
- Leaflet map with Esri satellite imagery and OpenStreetMap street tiles. Clicking the map selects that exact point.
- Live Open-Meteo air-quality readings and forecast-based weather advisories. KAIROS advisories are not official emergency alerts.
- Celsius/Fahrenheit display, selected-location clock, favorites, and saved preferences in local storage.
- Floating Iris assistant with typed questions, supported browser voice input, and spoken replies. Iris uses current live weather or fetches live data for another searched city; it does not invent readings.
- Responsive dark glass interface and automatic, lightweight Canvas effects:
  - Rain: falling rain, moving clouds, and a cool blue glow.
  - Clear conditions: warm glow and floating light particles.
  - Snow: falling snow and an icy glow.
  - Thunderstorms: rain and occasional lightning.
  - Cloud and fog conditions: soft moving clouds.
  - Fall: leaves when the selected location's real local season and temperature meet the effect condition.
  - Night: darker sky and brighter stars based on the location's sunrise and sunset.
- No animation preview or manual weather-effect selector. The effect follows the loaded conditions.
- On mobile, the globe has its own full-width section and the four main weather cards stack below it in a two-column grid.
- Honest loading and error messages with retry for weather requests.

## Iris AI

Iris is a weather-focused assistant, not a general-purpose language model. Typed questions and supported Web Speech API voice input are answered from the selected location's live current conditions and forecast. Questions about another city trigger a live place lookup and weather request. Iris speaks replies when browser speech synthesis is available. Typing remains available if microphone or speech-recognition support is unavailable.

## Technology and data sources

- HTML, CSS, and vanilla JavaScript.
- Open-Meteo Forecast API for current conditions and forecasts.
- Open-Meteo Geocoding API for place search.
- Open-Meteo Air Quality API for air-quality readings.
- OpenStreetMap Nominatim for reverse geocoding and place-search fallback.
- Natural Earth country-boundary GeoJSON for globe outlines and country label positions.
- Three.js for the interactive Earth globe, loaded from jsDelivr; planet textures are loaded from the Three.js examples texture repository.
- Leaflet from unpkg, Esri World Imagery tiles, and OpenStreetMap tiles.
- Browser Geolocation, local storage, Web Speech API, and speech synthesis where supported.

The public data services and libraries are used without an app API key. Their availability, usage policies, and attribution requirements still apply. An internet connection is required for live data, map tiles, and the globe textures.

## Run

Open `index.html` in a modern browser, or serve this folder with the **Live Server** extension in VS Code and open the local URL. Live Server is recommended because browsers may restrict geolocation and microphone access on `file://` pages. Browser support and permission are required for location and voice features. City search, typed Iris questions, and weather data continue to work without microphone access.

On first visit, choose **Allow location** to request GPS access or **Not now** to leave the dashboard unselected. Search for a city or choose a point on the globe/map to load weather. KAIROS does not silently substitute another city when location is unavailable.

## Folder structure

```text
KAIROS/
├── index.html
├── style.css
├── script.js
├── README.md
├── kairos.jpeg
├── iris.jpeg
└── reference.jpeg
```

KAIROS is completely free: there is no login, signup, paid tier, or upgrade flow. Weather, air quality, and city search are based on live data; no mock weather is used as a fallback.
