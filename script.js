const OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
const REVERSE_GEOCODE = "https://nominatim.openstreetmap.org/reverse";
const AIR_QUALITY = "https://air-quality-api.open-meteo.com/v1/air-quality";
const COUNTRY_GEOJSON = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";
const THREE_MODULE = "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js";
const ORBIT_MODULE = "https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/controls/OrbitControls.js";
const TEXTURE_ROOT = "https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/";
const CITY_MARKER_NAMES = [
  "Chennai", "Coimbatore", "Madurai", "Bengaluru", "Hyderabad", "Mumbai", "Delhi",
  "Kolkata", "Dubai", "Singapore", "London", "New York", "Tokyo", "Sydney", "Paris"
];
const STORAGE = {
  unit: "kairos-unit",
  favorites: "kairos-favorites",
  motion: "kairos-reduce-motion",
  place: "kairos-selected-place",
  locationChoice: "kairos-location-choice"
};
const $ = (selector) => document.querySelector(selector);
const elements = {
  canvas: $("#skyCanvas"), header: $(".site-header"), nav: $("#mainNav"), navToggle: $("#navToggle"),
  mobileSearchToggle: $("#mobileSearchToggle"),
  searchForm: $("#searchForm"), search: $("#citySearch"), searchResults: $("#searchResults"),
  liveMapLink: $("#liveMapLink"),
  cityPill: $("#cityPill"), cityName: $("#cityName"), favoriteButton: $("#favoriteButton"),
  settingsButton: $("#settingsButton"), settingsPopover: $("#settingsPopover"), closeSettings: $("#closeSettings"),
  unitSelect: $("#unitSelect"), motionToggle: $("#motionToggle"), favoritesList: $("#favoritesList"),
  currentTemp: $("#currentTemp"), currentUnit: $("#currentUnit"), currentCondition: $("#currentCondition"),
  conditionGlyph: $("#conditionGlyph"), tempContext: $("#tempContext"), tempSparkline: $("#tempSparkline"),
  rainChance: $("#rainChance"), rainContext: $("#rainContext"), rainBar: $("#rainBar"), rainAmount: $("#rainAmount"),
  windSpeed: $("#windSpeed"), windDirection: $("#windDirection"), windDetails: $("#windDetails"),
  compassNeedle: $("#compassNeedle"), gustValue: $("#gustValue"), humidity: $("#humidity"),
  humidityContext: $("#humidityContext"), comfortBar: $("#comfortBar"), dewMarker: $("#dewMarker"),
  dewValue: $("#dewValue"), weekPreview: $("#weekPreview"), forecastPlace: $("#forecastPlace"),
  hourlyMeta: $("#hourlyMeta"), hourlyList: $("#hourlyList"), chartUnit: $("#chartUnit"),
  temperatureChart: $("#temperatureChart"), dailyDetail: $("#dailyDetail"),
  detailFeelsLike: $("#detailFeelsLike"), detailUv: $("#detailUv"), detailSunrise: $("#detailSunrise"),
  detailSunset: $("#detailSunset"), detailDew: $("#detailDew"), detailGusts: $("#detailGusts"),
  detailPressure: $("#detailPressure"), detailVisibility: $("#detailVisibility"),
  mapSatelliteButton: $("#mapSatelliteButton"), mapStreetButton: $("#mapStreetButton"),
  mapStatus: $("#mapStatus"), airPlace: $("#airPlace"), aqiDial: $("#aqiDial"), aqiValue: $("#aqiValue"),
  aqiLevel: $("#aqiLevel"), aqiDescription: $("#aqiDescription"), aqiTimestamp: $("#aqiTimestamp"),
  pm25: $("#pm25"), pm10: $("#pm10"), ozone: $("#ozone"), no2: $("#no2"), airError: $("#airError"),
  alertsPlace: $("#alertsPlace"), alertsList: $("#alertsList"), alertDot: $("#alertDot"),
  globeMount: $("#globeMount"), globeFallback: $("#globeFallback"), globePinLabel: $("#globePinLabel"),
  globePinName: $("#globePinName"), globeHint: $("#globeHint"), homeMap: $("#homeMap"),
  globeModeButton: $("#globeModeButton"), satelliteModeButton: $("#satelliteModeButton"),
  irisOrb: $("#irisOrb"), irisPanel: $("#irisPanel"), closeIris: $("#closeIris"),
  chatMessages: $("#chatMessages"), chatForm: $("#chatForm"), chatInput: $("#chatInput"),
  micButton: $("#micButton"), micHint: $("#micHint"), voiceStateText: $("#voiceStateText"),
  locationDialog: $("#locationDialog"), allowLocation: $("#allowLocation"), skipLocation: $("#skipLocation"),
  globalNotice: $("#globalNotice"), weatherError: $("#weatherError"), weatherErrorTitle: $("#weatherErrorTitle"),
  weatherErrorText: $("#weatherErrorText"), retryWeather: $("#retryWeather"), dismissError: $("#dismissError"),
  alertsShortcut: $("#alertsShortcut")
};

const state = {
  unit: readStorage(STORAGE.unit, "celsius") === "fahrenheit" ? "fahrenheit" : "celsius",
  reduceMotion: readStorage(STORAGE.motion, "false") === "true",
  favorites: readFavorites(),
  place: readPlace(readStorage(STORAGE.place, "")),
  weather: null,
  air: null,
  requestId: 0,
  searchId: 0,
  searchTimer: 0,
  currentRetry: null,
  globe: null,
  maps: { home: null, main: null, layer: "satellite" },
  speechRecognition: null,
  clockTimer: 0,
  noticeTimer: 0,
  irisRequestId: 0,
  effects: { kind: null, isNight: false, isFall: false }
};
let reverseQueue = Promise.resolve();
let lastReverseRequestAt = 0;
let countryFeaturesPromise = null;

function readStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored;
  } catch (error) {
    console.warn("KAIROS could not read a saved preference.", error);
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn("KAIROS could not save a preference.", error);
    showNotice("Your browser did not allow this preference to be saved.");
    return false;
  }
}

function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE.favorites) || "[]");
    return Array.isArray(saved) ? saved.filter(validPlace) : [];
  } catch (error) {
    console.warn("KAIROS could not read saved places.", error);
    return [];
  }
}

function readPlace(value) {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return validPlace(parsed) ? parsed : null;
  } catch (error) {
    console.warn("KAIROS could not read the last selected place.", error);
    return null;
  }
}

function validPlace(place) {
  return Boolean(place && typeof place.name === "string" &&
    place.latitude !== null && place.longitude !== null &&
    Number.isFinite(Number(place.latitude)) && Number.isFinite(Number(place.longitude)));
}

function isCoordinatePlaceName(name) {
  return /^\d+(?:\.\d+)?°\s*[NS],\s*\d+(?:\.\d+)?°\s*[EW]$/i.test(String(name || ""));
}

function placeLabel(place) {
  if (!place) return "Choose a location";
  const country = place.countryCode || place.country;
  if (country && place.name.toLowerCase() === country.toLowerCase()) return place.name;
  return [place.name, country].filter(Boolean).join(", ");
}

function placeKey(place) {
  return `${place.name.toLowerCase()}|${Number(place.latitude).toFixed(4)}|${Number(place.longitude).toFixed(4)}`;
}

function setText(element, value) {
  element.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
}

function isNumber(value) {
  return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
}

function celsius(value) {
  if (!isNumber(value)) return null;
  return state.unit === "fahrenheit" ? Number(value) * 9 / 5 + 32 : Number(value);
}

function temperature(value, includeUnit = true) {
  const converted = celsius(value);
  if (converted === null) return "—";
  return `${Math.round(converted)}${includeUnit ? state.unit === "fahrenheit" ? "°F" : "°C" : "°"}`;
}

function windSpeed(value) {
  if (!isNumber(value)) return "—";
  return state.unit === "fahrenheit" ? `${Math.round(Number(value) * 0.621371)} mph` : `${Math.round(Number(value))} km/h`;
}

function distance(value) {
  if (!isNumber(value)) return "—";
  const result = state.unit === "fahrenheit" ? Number(value) / 1609.344 : Number(value) / 1000;
  return `${result < 10 ? result.toFixed(1) : Math.round(result)} ${state.unit === "fahrenheit" ? "mi" : "km"}`;
}

function pressure(value) {
  return isNumber(value) ? `${Math.round(Number(value))} hPa` : "—";
}

function numeric(value, decimals = 0) {
  return isNumber(value) ? Number(value).toFixed(decimals) : "—";
}

function condition(code) {
  const table = {
    0: ["Clear sky", "sunny", "☀"], 1: ["Mainly clear", "sunny", "◐"],
    2: ["Partly cloudy", "cloudy", "◐"], 3: ["Overcast", "cloudy", "☁"],
    45: ["Fog", "cloudy", "≋"], 48: ["Rime fog", "cloudy", "≋"],
    51: ["Light drizzle", "rain", "⌁"], 53: ["Drizzle", "rain", "⌁"], 55: ["Dense drizzle", "rain", "⌁"],
    56: ["Freezing drizzle", "snow", "❄"], 57: ["Dense freezing drizzle", "snow", "❄"],
    61: ["Slight rain", "rain", "⌁"], 63: ["Rain", "rain", "⌁"], 65: ["Heavy rain", "rain", "⌁"],
    66: ["Freezing rain", "snow", "❄"], 67: ["Heavy freezing rain", "snow", "❄"],
    71: ["Slight snow", "snow", "❄"], 73: ["Snow", "snow", "❄"], 75: ["Heavy snow", "snow", "❄"], 77: ["Snow grains", "snow", "❄"],
    80: ["Rain showers", "rain", "⌁"], 81: ["Rain showers", "rain", "⌁"], 82: ["Heavy rain showers", "rain", "⌁"],
    85: ["Snow showers", "snow", "❄"], 86: ["Heavy snow showers", "snow", "❄"],
    95: ["Thunderstorm", "thunder", "ϟ"], 96: ["Thunderstorm with hail", "thunder", "ϟ"], 99: ["Thunderstorm with hail", "thunder", "ϟ"]
  };
  return table[Number(code)] || ["Condition unavailable", "cloudy", "◌"];
}

function safeDate(value) {
  if (typeof value === "number") return new Date(value * 1000);
  const match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  return match ? new Date(`${match[1]}T${match[2]}:${match[3]}:00Z`) : new Date(value);
}

function localTime(value, timezone) {
  const date = safeDate(value);
  if (Number.isNaN(date.getTime())) return "—";
  const hasWallTime = typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value);
  try {
    return new Intl.DateTimeFormat("en", {
      hour: "numeric", minute: "2-digit", timeZone: hasWallTime ? "UTC" : timezone
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(date);
  }
}

function localDay(value, options = { weekday: "short" }) {
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(date);
}

function formatLiveClock() {
  if (!state.weather || !state.place) return;
  try {
    $("#liveClock").textContent = new Intl.DateTimeFormat("en", {
      weekday: "short", hour: "numeric", minute: "2-digit", timeZone: state.weather.timezone
    }).format(new Date());
  } catch {
    $("#liveClock").textContent = "";
  }
}

function showNotice(message) {
  elements.globalNotice.textContent = message;
  elements.globalNotice.hidden = false;
  if (state.noticeTimer) clearTimeout(state.noticeTimer);
  state.noticeTimer = window.setTimeout(() => { elements.globalNotice.hidden = true; }, 4800);
}

function showError(title, message, retry) {
  elements.weatherErrorTitle.textContent = title;
  elements.weatherErrorText.textContent = message;
  elements.weatherError.hidden = false;
  elements.retryWeather.hidden = typeof retry !== "function";
  state.currentRetry = retry || null;
}

function hideError() {
  elements.weatherError.hidden = true;
  state.currentRetry = null;
}

function clearWeatherView() {
  for (const id of [
    "#currentTemp", "#rainChance", "#windSpeed", "#windDirection", "#humidity", "#gustValue",
    "#dewValue", "#detailFeelsLike", "#detailUv", "#detailSunrise", "#detailSunset", "#detailDew",
    "#detailGusts", "#detailPressure", "#detailVisibility"
  ]) setText($(id), null);
  elements.currentUnit.textContent = state.unit === "fahrenheit" ? "°F" : "°C";
  elements.currentCondition.textContent = "Waiting for live conditions";
  elements.tempContext.textContent = "Weather appears after a location is selected";
  elements.rainContext.textContent = "Live precipitation outlook";
  elements.rainAmount.textContent = "—";
  elements.windDetails.textContent = "Wind and gusts from the live forecast";
  elements.humidityContext.textContent = "Relative humidity";
  elements.conditionGlyph.textContent = "◌";
  elements.rainBar.style.width = "0%";
  elements.comfortBar.style.width = "0%";
  elements.dewMarker.style.left = "0%";
  elements.weekPreview.innerHTML = '<p class="muted-empty">Choose a location to load the real forecast.</p>';
  elements.hourlyList.innerHTML = '<p class="muted-empty">Select a location to load hourly conditions.</p>';
  elements.dailyDetail.innerHTML = '<p class="muted-empty">Seven-day conditions will appear here after a location is selected.</p>';
  elements.forecastPlace.textContent = "No location selected";
  elements.airPlace.textContent = "No location selected";
  elements.alertsPlace.textContent = "No location selected";
  elements.alertsList.innerHTML = '<article class="section-panel glass empty-alert"><span class="alert-mark">i</span><div><h3>Alerts appear with live weather</h3><p>Select a location to check current conditions and the forecast.</p></div></article>';
  elements.aqiValue.textContent = "—";
  elements.aqiLevel.textContent = "Waiting for a selected location";
  elements.aqiDescription.textContent = "Open-Meteo air-quality data will appear here.";
  elements.aqiTimestamp.textContent = "—";
  elements.aqiDial.style.setProperty("--aqi-angle", "0deg");
  [elements.pm25, elements.pm10, elements.ozone, elements.no2].forEach((item) => setText(item, null));
  elements.airError.hidden = true;
  drawTemperatureChart(null);
  drawSparkline(null);
  setEffect(null, false, false);
}

function makeSearchPlace(result) {
  return {
    name: result.name,
    country: result.country || "",
    countryCode: result.country_code ? result.country_code.toUpperCase() : "",
    admin1: result.admin1 || "",
    latitude: Number(result.latitude),
    longitude: Number(result.longitude),
    timezone: result.timezone || ""
  };
}

function displayCountryCode(countryCode, country) {
  if (countryCode) return String(countryCode).toUpperCase();
  return country || "";
}

async function fetchJSON(url, sourceName) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${sourceName} returned HTTP ${response.status}.`);
  const data = await response.json();
  if (data && data.error) throw new Error(data.reason || `${sourceName} returned an error.`);
  return data;
}

async function searchPlaces(query, useOSMFallback = false) {
  const searchGeneration = ++state.searchId;
  await searchOpenMeteo(query, searchGeneration, useOSMFallback);
}

async function searchOpenMeteo(query, searchGeneration, useOSMFallback) {
  const url = new URL(GEOCODE);
  url.search = new URLSearchParams({ name: query, count: "8", language: "en", format: "json" }).toString();
  try {
    const data = await fetchJSON(url, "Open-Meteo geocoding");
    if (searchGeneration !== state.searchId) return;
    let places = Array.isArray(data.results) ? data.results.map(makeSearchPlace).filter(validPlace) : [];
    if (!places.length && useOSMFallback) places = await searchOpenStreetMap(query, searchGeneration);
    if (searchGeneration !== state.searchId) return;
    renderSearchResults(places, useOSMFallback);
  } catch (error) {
    if (searchGeneration !== state.searchId) return;
    closeSearchResults();
    showNotice(`City search could not reach live geocoding: ${error.message}`);
    console.error("KAIROS city search failed.", error);
  }
}

async function searchOpenStreetMap(query, searchGeneration = null) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    format: "jsonv2",
    q: query,
    addressdetails: "1",
    limit: "8",
    "accept-language": "en"
  }).toString();
  const results = await fetchJSON(url, "OpenStreetMap place search");
  if ((searchGeneration !== null && searchGeneration !== state.searchId) || !Array.isArray(results)) return [];
  return results.map((item) => {
    const address = item.address || {};
    const name = item.name || address.city || address.town || address.village ||
      address.municipality || address.suburb || String(item.display_name || "").split(",")[0].trim();
    return {
      name,
      country: address.country || "",
      countryCode: address.country_code ? address.country_code.toUpperCase() : "",
      admin1: address.state || address.region || "",
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      timezone: ""
    };
  }).filter(validPlace);
}

function renderSearchResults(places, fullSearch) {
  elements.searchResults.replaceChildren();
  if (!places.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = fullSearch
      ? "No matching places found. Try a different name."
      : "No Open-Meteo match yet. Press Enter to search the wider place index.";
    elements.searchResults.append(empty);
  } else {
    places.forEach((place) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "search-result";
      option.setAttribute("role", "option");
      const name = document.createElement("span");
      name.textContent = place.name;
      const detail = document.createElement("small");
      detail.textContent = [place.admin1, place.country].filter(Boolean).join(", ");
      option.append(name, detail);
      option.addEventListener("click", () => {
        closeSearchResults();
        elements.search.value = "";
        activatePlace(place);
      });
      elements.searchResults.append(option);
    });
  }
  elements.searchResults.hidden = false;
  elements.search.setAttribute("aria-expanded", "true");
}

function closeSearchResults() {
  elements.searchResults.hidden = true;
  elements.search.setAttribute("aria-expanded", "false");
}

function weatherUrl(place) {
  const url = new URL(OPEN_METEO);
  url.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code,dew_point_2m,pressure_msl,visibility,wind_gusts_10m",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "7"
  }).toString();
  return url;
}

async function fetchWeather(place) {
  const data = await fetchJSON(weatherUrl(place), "Open-Meteo weather");
  if (!data.current || !data.hourly || !data.daily || !Array.isArray(data.daily.time)) {
    throw new Error("Open-Meteo did not return the expected current and forecast fields.");
  }
  return data;
}

function airQualityUrl(place) {
  const url = new URL(AIR_QUALITY);
  url.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: "us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide",
    hourly: "us_aqi,pm2_5,pm10",
    timezone: "auto",
    forecast_days: "1"
  }).toString();
  return url;
}

async function fetchAirQuality(place) {
  return fetchJSON(airQualityUrl(place), "Open-Meteo air quality");
}

function reverseGeocode(latitude, longitude) {
  const operation = reverseQueue.then(async () => {
    const wait = Math.max(0, 1000 - (Date.now() - lastReverseRequestAt));
    if (wait) await new Promise((resolve) => window.setTimeout(resolve, wait));
    lastReverseRequestAt = Date.now();
    return reverseGeocodeRequest(latitude, longitude);
  });
  reverseQueue = operation.then(
    () => undefined,
    (error) => {
      console.warn("KAIROS reverse-geocoding request did not complete.", error);
    }
  );
  return operation;
}

async function reverseGeocodeRequest(latitude, longitude) {
  const url = new URL(REVERSE_GEOCODE);
  url.search = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "10",
    addressdetails: "1",
    "accept-language": "en"
  }).toString();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`OpenStreetMap reverse geocoding returned HTTP ${response.status}.`);
  const result = await response.json();
  if (result.error) {
    if (/unable to geocode/i.test(result.error)) return coordinatePlace(latitude, longitude);
    throw new Error(`OpenStreetMap reverse geocoding: ${result.error}`);
  }
  const address = result.address || {};
  const name = address.city || address.town || address.village || address.municipality ||
    address.suburb || address.county || address.state_district || result.name ||
    String(result.display_name || "").split(",")[0].trim();
  if (!name) return coordinatePlace(latitude, longitude);
  return {
    name,
    country: address.country || "",
    countryCode: address.country_code ? address.country_code.toUpperCase() : "",
    latitude: Number(latitude),
    longitude: Number(longitude),
    timezone: ""
  };
}

function getCountryFeatures() {
  if (!countryFeaturesPromise) {
    countryFeaturesPromise = fetchJSON(COUNTRY_GEOJSON, "Natural Earth country boundaries")
      .then((data) => {
        if (!Array.isArray(data.features)) throw new Error("Country boundary data did not include features.");
        return data.features;
      })
      .catch((error) => {
        countryFeaturesPromise = null;
        throw error;
      });
  }
  return countryFeaturesPromise;
}

function pointInRing(longitude, latitude, ring) {
  let inside = false;
  const alignLongitude = (value) => {
    let aligned = Number(value);
    while (aligned - longitude > 180) aligned -= 360;
    while (aligned - longitude < -180) aligned += 360;
    return aligned;
  };
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = alignLongitude(ring[i][0]);
    const yi = Number(ring[i][1]);
    const xj = alignLongitude(ring[j][0]);
    const yj = Number(ring[j][1]);
    const crosses = (yi > latitude) !== (yj > latitude) &&
      longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function featureContainsCoordinate(feature, latitude, longitude) {
  return featurePolygons(feature.geometry).some((polygon) =>
    polygon[0] && pointInRing(longitude, latitude, polygon[0]) &&
    !polygon.slice(1).some((hole) => pointInRing(longitude, latitude, hole))
  );
}

async function coordinatePlace(latitude, longitude) {
  const features = await getCountryFeatures();
  const feature = features.find((candidate) => featureContainsCoordinate(candidate, latitude, longitude));
  const properties = feature?.properties || {};
  const name = feature ? countryLabelText(properties) : "Open ocean";
  return {
    name,
    country: "",
    countryCode: "",
    latitude: Number(latitude),
    longitude: Number(longitude),
    timezone: ""
  };
}

async function chooseCoordinates(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    showNotice("That map point is outside valid Earth coordinates.");
    return;
  }
  const id = ++state.requestId;
  state.place = null;
  state.weather = null;
  state.air = null;
  writeStorage(STORAGE.place, "");
  renderFavoriteButton();
  elements.cityName.textContent = "Resolving selected place…";
  elements.mapStatus.textContent = "Finding the selected place, then loading its real forecast…";
  clearWeatherView();
  try {
    const place = await reverseGeocode(latitude, longitude);
    if (id !== state.requestId) return;
    await loadSelectedPlace(place, id);
  } catch (error) {
    if (id !== state.requestId) return;
    console.error("KAIROS could not name the selected coordinates.", error);
    elements.cityName.textContent = "Choose a location";
    showError("Place lookup unavailable", `Could not identify the selected coordinates. ${error.message}`, () => chooseCoordinates(latitude, longitude));
  }
}

async function activatePlace(place) {
  if (!validPlace(place)) {
    showError("Location unavailable", "Select a valid place from live search results or choose a point on the globe or map.");
    return;
  }
  const id = ++state.requestId;
  await loadSelectedPlace(place, id);
}

async function loadSelectedPlace(place, requestId) {
  if (requestId !== state.requestId) return;
  state.place = place;
  state.weather = null;
  state.air = null;
  clearWeatherView();
  writeStorage(STORAGE.place, JSON.stringify(place));
  elements.cityName.textContent = placeLabel(place);
  elements.forecastPlace.textContent = placeLabel(place);
  elements.airPlace.textContent = placeLabel(place);
  elements.alertsPlace.textContent = placeLabel(place);
  elements.currentCondition.textContent = "Loading live conditions…";
  elements.tempContext.textContent = "Fetching live data for this place";
  elements.globePinLabel.hidden = false;
  elements.globePinName.textContent = place.name;
  setGlobePin(place.latitude, place.longitude);
  setMapPlace(place);
  renderFavoriteButton();
  renderFavorites();
  hideError();
  elements.airError.hidden = true;
  elements.mapStatus.textContent = `Selected ${placeLabel(place)}.`;
  const weatherPromise = fetchWeather(place);
  const airPromise = fetchAirQuality(place);
  const [weatherResult, airResult] = await Promise.allSettled([weatherPromise, airPromise]);
  if (requestId !== state.requestId) return;

  if (weatherResult.status === "fulfilled") {
    state.weather = weatherResult.value;
    renderWeather();
    hideError();
    startClock();
  } else {
    state.weather = null;
    console.error("KAIROS could not load live weather.", weatherResult.reason);
    clearWeatherView();
    elements.cityName.textContent = placeLabel(place);
    elements.forecastPlace.textContent = placeLabel(place);
    elements.airPlace.textContent = placeLabel(place);
    elements.alertsPlace.textContent = placeLabel(place);
    showError("Weather unavailable", `Live weather could not be loaded for ${placeLabel(place)}. ${weatherResult.reason.message || "Check your connection and retry."}`, () => activatePlace(place));
  }

  if (airResult.status === "fulfilled") {
    state.air = airResult.value;
    renderAirQuality();
  } else {
    state.air = null;
    elements.airError.textContent = `Live air quality could not be loaded. ${airResult.reason.message || "Check your connection and retry."}`;
    elements.airError.hidden = false;
    clearAirValues();
  }
  renderAlerts();
  updateIrisGreeting();
}

function nearestHourlyIndex(data = state.weather) {
  if (!data?.hourly?.time?.length || !data.current?.time) return -1;
  const currentTime = String(data.current.time);
  const found = data.hourly.time.findIndex((value) => String(value) >= currentTime);
  return found < 0 ? data.hourly.time.length - 1 : found;
}

function currentDayIndex(data = state.weather) {
  if (!data?.daily?.time?.length) return -1;
  const currentDate = String(data.current?.time || "").slice(0, 10);
  const index = data.daily.time.indexOf(currentDate);
  return index < 0 ? 0 : index;
}

function currentDaylight(data = state.weather) {
  const index = currentDayIndex(data);
  if (index < 0) return null;
  const currentTime = String(data.current?.time || "").slice(11, 16);
  const sunrise = String(data.daily.sunrise?.[index] || "").slice(11, 16);
  const sunset = String(data.daily.sunset?.[index] || "").slice(11, 16);
  if (currentTime && sunrise && sunset) return currentTime >= sunrise && currentTime < sunset;
  if (isNumber(data.current?.is_day)) return Number(data.current.is_day) === 1;
  return null;
}

function fallSeason(data = state.weather) {
  if (!data || !state.place) return false;
  const monthString = new Intl.DateTimeFormat("en", {
    month: "numeric",
    timeZone: data.timezone || "UTC"
  }).format(new Date());
  const month = Number(monthString);
  const southern = Number(state.place.latitude) < 0;
  const months = southern ? [3, 4, 5] : [9, 10, 11];
  const temperatureC = Number(data.current?.temperature_2m);
  return months.includes(month) && Number.isFinite(temperatureC) && temperatureC <= 17;
}

function setEffect(kind, isNight, isFall) {
  state.effects = { kind, isNight, isFall };
  document.body.dataset.weather = kind || "unselected";
  document.body.classList.toggle("is-night", Boolean(isNight));
  document.body.classList.toggle("is-fall", Boolean(isFall));
  if (effectsEngine) effectsEngine.setState(state.effects, state.reduceMotion);
}

function renderWeather() {
  const data = state.weather;
  const place = state.place;
  if (!data || !place) return;
  const current = data.current;
  const index = nearestHourlyIndex(data);
  const dayIndex = currentDayIndex(data);
  const currentCondition = condition(current.weather_code);
  const probability = index >= 0 ? data.hourly.precipitation_probability?.[index] : null;
  const dew = index >= 0 ? data.hourly.dew_point_2m?.[index] : null;
  const gust = index >= 0 ? data.hourly.wind_gusts_10m?.[index] : null;
  const pressureValue = index >= 0 ? data.hourly.pressure_msl?.[index] : null;
  const visibility = index >= 0 ? data.hourly.visibility?.[index] : null;
  const max = data.daily.temperature_2m_max?.[dayIndex];
  const min = data.daily.temperature_2m_min?.[dayIndex];
  const daylight = currentDaylight(data);
  const fall = fallSeason(data);

  const currentTemperature = celsius(current.temperature_2m);
  setText(elements.currentTemp, currentTemperature === null ? null : Math.round(currentTemperature));
  elements.currentUnit.textContent = state.unit === "fahrenheit" ? "°F" : "°C";
  elements.currentCondition.textContent = currentCondition[0];
  elements.conditionGlyph.textContent = currentCondition[2];
  elements.tempContext.textContent = `${placeLabel(place)} · Feels like ${temperature(current.apparent_temperature)} · H ${temperature(max)} / L ${temperature(min)}`;
  setText(elements.rainChance, isNumber(probability) ? `${Math.round(Number(probability))}%` : null);
  elements.rainContext.textContent = isNumber(current.precipitation)
    ? `Current precipitation ${Number(current.precipitation).toFixed(1)} mm`
    : "Live precipitation probability";
  elements.rainBar.style.width = isNumber(probability) ? `${Math.max(0, Math.min(100, Number(probability)))}%` : "0%";
  elements.rainAmount.textContent = isNumber(data.daily.precipitation_probability_max?.[dayIndex])
    ? `Daily chance ${Math.round(Number(data.daily.precipitation_probability_max[dayIndex]))}%`
    : "Daily chance unavailable";
  setText(elements.windSpeed, windSpeed(current.wind_speed_10m));
  const direction = isNumber(current.wind_direction_10m) ? `${Math.round(Number(current.wind_direction_10m))}°` : "—";
  elements.windDirection.textContent = direction;
  if (isNumber(current.wind_direction_10m)) elements.compassNeedle.style.transform = `rotate(${Number(current.wind_direction_10m)}deg)`;
  elements.windDetails.textContent = `Wind direction ${compassDirection(current.wind_direction_10m)}`;
  elements.gustValue.textContent = `Gusts ${windSpeed(gust)}`;
  setText(elements.humidity, isNumber(current.relative_humidity_2m) ? `${Math.round(Number(current.relative_humidity_2m))}%` : null);
  elements.humidityContext.textContent = "Relative humidity";
  const humidity = isNumber(current.relative_humidity_2m) ? Number(current.relative_humidity_2m) : 0;
  elements.comfortBar.style.width = `${Math.max(0, Math.min(100, humidity))}%`;
  elements.dewMarker.style.left = `${Math.max(0, Math.min(100, humidity))}%`;
  elements.dewValue.textContent = `Dew point ${temperature(dew)}`;

  setText(elements.detailFeelsLike, temperature(current.apparent_temperature));
  setText(elements.detailUv, isNumber(data.daily.uv_index_max?.[dayIndex]) ? numeric(data.daily.uv_index_max[dayIndex], 1) : null);
  setText(elements.detailSunrise, data.daily.sunrise?.[dayIndex] ? localTime(data.daily.sunrise[dayIndex], data.timezone) : null);
  setText(elements.detailSunset, data.daily.sunset?.[dayIndex] ? localTime(data.daily.sunset[dayIndex], data.timezone) : null);
  setText(elements.detailDew, temperature(dew));
  setText(elements.detailGusts, windSpeed(gust));
  setText(elements.detailPressure, pressure(pressureValue));
  setText(elements.detailVisibility, distance(visibility));
  elements.chartUnit.textContent = state.unit === "fahrenheit" ? "°F" : "°C";
  elements.hourlyMeta.textContent = `${placeLabel(place)} · local time`;

  renderWeekPreview();
  renderHourly();
  renderDaily();
  drawTemperatureChart(data);
  drawSparkline(data);
  renderAlerts();
  setEffect(currentCondition[1], daylight === false, fall && !["rain", "snow", "thunder"].includes(currentCondition[1]));
  formatLiveClock();
}

function compassDirection(value) {
  if (!isNumber(value)) return "Direction unavailable";
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return `${points[Math.round((Number(value) % 360) / 45) % 8]} direction`;
}

function renderWeekPreview() {
  const daily = state.weather?.daily;
  if (!daily) return;
  elements.weekPreview.replaceChildren();
  daily.time.slice(0, 7).forEach((date, index) => {
    const item = document.createElement("article");
    const weather = condition(daily.weather_code?.[index]);
    item.className = "week-day";
    item.dataset.kind = weather[1];
    const day = document.createElement("span");
    day.className = "week-day-label";
    day.textContent = index === 0 ? "Today" : localDay(date);
    const icon = document.createElement("span");
    icon.className = "week-icon";
    icon.textContent = weather[2];
    icon.setAttribute("aria-label", weather[0]);
    const temps = document.createElement("span");
    temps.className = "week-temps";
    temps.textContent = `${temperature(daily.temperature_2m_max?.[index], false)} / `;
    const low = document.createElement("span");
    low.textContent = temperature(daily.temperature_2m_min?.[index], false);
    temps.append(low);
    item.append(day, icon, temps);
    elements.weekPreview.append(item);
  });
}

function renderHourly() {
  const data = state.weather;
  if (!data) return;
  const start = nearestHourlyIndex();
  if (start < 0) return;
  const items = [];
  const end = Math.min(start + 24, data.hourly.time.length);
  for (let index = start; index < end; index += 2) {
    const weather = condition(data.hourly.weather_code?.[index]);
    const item = document.createElement("article");
    item.className = "hourly-card";
    item.dataset.kind = weather[1];
    const time = document.createElement("span");
    time.className = "hourly-time";
    time.textContent = index === start ? "Now" : localTime(data.hourly.time[index], data.timezone);
    const icon = document.createElement("span");
    icon.className = "weather-icon";
    icon.textContent = weather[2];
    icon.setAttribute("aria-label", weather[0]);
    const temp = document.createElement("strong");
    temp.className = "hourly-temp";
    temp.textContent = temperature(data.hourly.temperature_2m?.[index]);
    const chance = document.createElement("span");
    chance.className = "hourly-rain";
    chance.textContent = isNumber(data.hourly.precipitation_probability?.[index])
      ? `${Math.round(Number(data.hourly.precipitation_probability[index]))}% rain` : "—";
    item.append(time, icon, temp, chance);
    items.push(item);
  }
  elements.hourlyList.replaceChildren(...items);
}

function renderDaily() {
  const daily = state.weather?.daily;
  if (!daily) return;
  const items = daily.time.slice(0, 7).map((date, index) => {
    const weather = condition(daily.weather_code?.[index]);
    const item = document.createElement("article");
    item.className = "daily-card";
    const day = document.createElement("span");
    day.className = "daily-date";
    day.textContent = index === 0 ? "Today" : localDay(date, { weekday: "long" });
    const icon = document.createElement("span");
    icon.className = "weather-icon";
    icon.textContent = weather[2];
    icon.setAttribute("aria-label", weather[0]);
    const label = document.createElement("span");
    label.className = "daily-label";
    label.textContent = weather[0];
    const values = document.createElement("span");
    values.className = "daily-values";
    const high = document.createElement("span");
    high.textContent = temperature(daily.temperature_2m_max?.[index]);
    const low = document.createElement("span");
    low.textContent = temperature(daily.temperature_2m_min?.[index]);
    values.append(high, low);
    const rain = document.createElement("span");
    rain.className = "daily-rain";
    rain.textContent = isNumber(daily.precipitation_probability_max?.[index])
      ? `${Math.round(Number(daily.precipitation_probability_max[index]))}% rain` : "—";
    item.append(day, icon, label, values, rain);
    return item;
  });
  elements.dailyDetail.replaceChildren(...items);
}

function drawTemperatureChart(data) {
  const canvas = elements.temperatureChart;
  const context = canvas.getContext("2d");
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(bounds.width * dpr);
  canvas.height = Math.round(bounds.height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, bounds.width, bounds.height);
  if (!data?.daily?.time?.length) return;
  const highs = data.daily.temperature_2m_max.slice(0, 7).map((value) => celsius(value));
  const lows = data.daily.temperature_2m_min.slice(0, 7).map((value) => celsius(value));
  const values = [...highs, ...lows].filter(Number.isFinite);
  if (!values.length) return;
  const min = Math.min(...values) - 2;
  const max = Math.max(...values) + 2;
  const left = 23;
  const right = bounds.width - 16;
  const top = 14;
  const bottom = bounds.height - 31;
  const x = (index) => left + index * (right - left) / Math.max(1, highs.length - 1);
  const y = (value) => bottom - (value - min) / Math.max(1, max - min) * (bottom - top);
  context.font = "9px DM Sans, sans-serif";
  context.textAlign = "left";
  for (let row = 0; row < 3; row += 1) {
    const gridY = top + row * (bottom - top) / 2;
    context.strokeStyle = "rgba(204, 216, 238, .08)";
    context.beginPath();
    context.moveTo(left, gridY);
    context.lineTo(right, gridY);
    context.stroke();
  }
  const lines = [
    { list: highs, color: "#edc77e" },
    { list: lows, color: "#74bce6" }
  ];
  lines.forEach((line) => {
    context.beginPath();
    line.list.forEach((value, index) => {
      if (!Number.isFinite(value)) return;
      if (index === 0) context.moveTo(x(index), y(value));
      else context.lineTo(x(index), y(value));
    });
    context.strokeStyle = line.color;
    context.lineWidth = 2;
    context.stroke();
    line.list.forEach((value, index) => {
      if (!Number.isFinite(value)) return;
      context.beginPath();
      context.arc(x(index), y(value), 3, 0, Math.PI * 2);
      context.fillStyle = line.color;
      context.fill();
      context.fillStyle = "#bfc5d0";
      context.textAlign = "center";
      context.fillText(`${Math.round(value)}°`, x(index), y(value) - 8);
      context.fillStyle = "#939baa";
      context.fillText(index === 0 ? "Today" : localDay(data.daily.time[index]), x(index), bounds.height - 9);
    });
  });
}

function drawSparkline(data) {
  const canvas = elements.tempSparkline;
  const context = canvas.getContext("2d");
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(bounds.width * dpr);
  canvas.height = Math.round(bounds.height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, bounds.width, bounds.height);
  const start = data ? nearestHourlyIndex(data) : -1;
  const values = start < 0 ? [] : data.hourly.temperature_2m.slice(start, start + 10).map(celsius).filter(Number.isFinite);
  if (values.length < 2) return;
  const min = Math.min(...values);
  const max = Math.max(...values);
  context.beginPath();
  values.forEach((value, index) => {
    const x = index * bounds.width / (values.length - 1);
    const y = max === min ? bounds.height / 2 : bounds.height - 2 - (value - min) / (max - min) * (bounds.height - 5);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.strokeStyle = "#e8c27f";
  context.lineWidth = 1.4;
  context.stroke();
}

function aqiCategory(value) {
  if (!isNumber(value)) return { label: "Unavailable", color: "#8d97a6", description: "Air-quality index is not available in the live response." };
  const aqi = Number(value);
  if (aqi <= 50) return { label: "Good", color: "#79d7a5", description: "Air quality is considered satisfactory; air pollution poses little or no risk." };
  if (aqi <= 100) return { label: "Moderate", color: "#e5d278", description: "Air quality is acceptable; unusually sensitive people may be affected." };
  if (aqi <= 150) return { label: "Unhealthy for sensitive groups", color: "#eda96e", description: "Sensitive groups may experience health effects." };
  if (aqi <= 200) return { label: "Unhealthy", color: "#e98275", description: "Some members of the public may experience health effects." };
  if (aqi <= 300) return { label: "Very unhealthy", color: "#c18ed2", description: "Health alert: the risk of health effects is increased for everyone." };
  return { label: "Hazardous", color: "#be7788", description: "Health warning: everyone may experience more serious health effects." };
}

function renderAirQuality() {
  const data = state.air;
  if (!data?.current) {
    clearAirValues();
    return;
  }
  const current = data.current;
  const aqi = current.us_aqi;
  const category = aqiCategory(aqi);
  elements.aqiValue.textContent = isNumber(aqi) ? String(Math.round(Number(aqi))) : "—";
  elements.aqiLevel.textContent = category.label;
  elements.aqiDescription.textContent = category.description;
  elements.aqiDial.style.setProperty("--aqi-color", category.color);
  elements.aqiDial.style.setProperty("--aqi-angle", `${Math.max(0, Math.min(500, Number(aqi) || 0)) / 500 * 360}deg`);
  elements.aqiTimestamp.textContent = data.current.time ? `Updated ${localTime(data.current.time, data.timezone)} local time` : "Update time unavailable";
  setText(elements.pm25, isNumber(current.pm2_5) ? numeric(current.pm2_5, 1) : null);
  setText(elements.pm10, isNumber(current.pm10) ? numeric(current.pm10, 1) : null);
  setText(elements.ozone, isNumber(current.ozone) ? numeric(current.ozone, 1) : null);
  setText(elements.no2, isNumber(current.nitrogen_dioxide) ? numeric(current.nitrogen_dioxide, 1) : null);
  elements.airError.hidden = true;
}

function clearAirValues() {
  elements.aqiValue.textContent = "—";
  elements.aqiLevel.textContent = "Air quality unavailable";
  elements.aqiDescription.textContent = "No live air-quality values are available for this request.";
  elements.aqiDial.style.setProperty("--aqi-angle", "0deg");
  [elements.pm25, elements.pm10, elements.ozone, elements.no2].forEach((item) => setText(item, null));
}

function renderAlerts() {
  const data = state.weather;
  if (!data) return;
  const items = [];
  const currentCode = Number(data.current.weather_code);
  const index = nearestHourlyIndex(data);
  const end = index < 0 ? 0 : Math.min(index + 12, data.hourly.time.length);
  let stormAt = -1;
  let heavyRainAt = -1;
  let rainAt = -1;
  for (let i = index; i >= 0 && i < end; i += 1) {
    const code = Number(data.hourly.weather_code?.[i]);
    const chance = Number(data.hourly.precipitation_probability?.[i]);
    if ([95, 96, 99].includes(code) && stormAt < 0) stormAt = i;
    if ([65, 67, 82].includes(code) && heavyRainAt < 0) heavyRainAt = i;
    if (condition(code)[1] === "rain" && Number.isFinite(chance) && chance >= 60 && rainAt < 0) rainAt = i;
  }
  if ([95, 96, 99].includes(currentCode) || stormAt >= 0) {
    const when = stormAt >= 0 ? `around ${localTime(data.hourly.time[stormAt], data.timezone)}` : "in current conditions";
    items.push({ level: "severe", title: "Thunderstorm conditions", detail: `Open-Meteo reports thunderstorm weather ${when} for ${placeLabel(state.place)}. Conditions can change quickly.` });
  }
  if (heavyRainAt >= 0) {
    items.push({ level: "watch", title: "Heavy rain in the forecast", detail: `Heavy rain is forecast around ${localTime(data.hourly.time[heavyRainAt], data.timezone)} for ${placeLabel(state.place)}.` });
  } else if (rainAt >= 0) {
    const chance = Math.round(Number(data.hourly.precipitation_probability[rainAt]));
    items.push({ level: "watch", title: "Rain likely", detail: `The precipitation probability reaches ${chance}% around ${localTime(data.hourly.time[rainAt], data.timezone)}.` });
  }
  const dayIndex = currentDayIndex(data);
  const high = data.daily.temperature_2m_max?.[dayIndex];
  const highC = isNumber(high) ? Number(high) : NaN;
  const highInC = state.unit === "fahrenheit" ? (highC - 32) * 5 / 9 : highC;
  if (Number.isFinite(highInC) && highInC >= 38) {
    items.push({ level: "watch", title: "High heat forecast", detail: `The forecast high is ${temperature(high)} in ${placeLabel(state.place)}. Stay aware of local heat guidance.` });
  }

  elements.alertsList.replaceChildren();
  if (!items.length) {
    const card = document.createElement("article");
    card.className = "section-panel glass empty-alert";
    card.innerHTML = '<span class="alert-mark">✓</span><div><h3>No significant weather advisories detected</h3><p>Current conditions and the available forecast show no KAIROS threshold-based advisory for this place.</p></div>';
    elements.alertsList.append(card);
  } else {
    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = "section-panel glass alert-card";
      card.dataset.level = item.level;
      const mark = document.createElement("span");
      mark.className = "alert-mark";
      mark.textContent = item.level === "severe" ? "!" : "△";
      const content = document.createElement("div");
      const title = document.createElement("h3");
      title.textContent = item.title;
      const description = document.createElement("p");
      description.textContent = item.detail;
      content.append(title, description);
      card.append(mark, content);
      elements.alertsList.append(card);
    });
  }
  elements.alertDot.hidden = items.length === 0;
}

function startClock() {
  if (state.clockTimer) clearInterval(state.clockTimer);
  formatLiveClock();
  state.clockTimer = window.setInterval(formatLiveClock, 30000);
}

function renderFavoriteButton() {
  const saved = state.place && state.favorites.some((place) => placeKey(place) === placeKey(state.place));
  elements.favoriteButton.classList.toggle("is-saved", Boolean(saved));
  elements.favoriteButton.textContent = saved ? "★" : "☆";
  elements.favoriteButton.setAttribute("aria-label", saved ? "Remove this place from favorites" : "Save this place to favorites");
}

function renderFavorites() {
  if (!state.favorites.length) {
    elements.favoritesList.innerHTML = '<span class="favorites-empty">No favorite places saved.</span>';
    return;
  }
  elements.favoritesList.replaceChildren();
  state.favorites.forEach((place) => {
    const button = document.createElement("button");
    button.className = "favorite-chip";
    button.type = "button";
    button.textContent = placeLabel(place);
    button.addEventListener("click", () => {
      activatePlace(place);
      closeSettings();
    });
    elements.favoritesList.append(button);
  });
}

function toggleFavorite() {
  if (!state.place) {
    showNotice("Choose a real place before saving a favorite.");
    return;
  }
  const key = placeKey(state.place);
  const index = state.favorites.findIndex((place) => placeKey(place) === key);
  if (index >= 0) state.favorites.splice(index, 1);
  else state.favorites.unshift({ ...state.place });
  state.favorites = state.favorites.slice(0, 15);
  writeStorage(STORAGE.favorites, JSON.stringify(state.favorites));
  renderFavoriteButton();
  renderFavorites();
}

function closeSettings() {
  elements.settingsPopover.hidden = true;
  elements.settingsButton.setAttribute("aria-expanded", "false");
}

function setUnit(nextUnit) {
  state.unit = nextUnit === "fahrenheit" ? "fahrenheit" : "celsius";
  writeStorage(STORAGE.unit, state.unit);
  elements.unitSelect.value = state.unit;
  clearUnitDisplays();
  if (state.weather) renderWeather();
}

function clearUnitDisplays() {
  elements.currentUnit.textContent = state.unit === "fahrenheit" ? "°F" : "°C";
  elements.chartUnit.textContent = state.unit === "fahrenheit" ? "°F" : "°C";
}

async function handleLocationAllow() {
  elements.locationDialog.hidden = true;
  writeStorage(STORAGE.locationChoice, "allow");
  if (!navigator.geolocation) {
    showNotice("This browser does not support location access. Search for a city or choose a point on the globe or map.");
    elements.search.focus();
    return;
  }
  showNotice("Waiting for your location permission…");
  navigator.geolocation.getCurrentPosition(async (position) => {
    const latitude = Number(position.coords.latitude);
    const longitude = Number(position.coords.longitude);
    await chooseCoordinates(latitude, longitude);
  }, (error) => {
    const reason = error.code === 1 ? "Location access was not granted." :
      error.code === 3 ? "The location request timed out." : "Your location could not be determined.";
    showNotice(`${reason} Search for a place or choose one on the globe or map.`);
    elements.search.focus();
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
}

function handleLocationSkip() {
  elements.locationDialog.hidden = true;
  writeStorage(STORAGE.locationChoice, "not-now");
  showNotice("No location selected. Search for a city or choose a point on the globe or map.");
  elements.search.focus();
}

function setupNavigation() {
  elements.navToggle.addEventListener("click", () => {
    const open = elements.nav.classList.toggle("is-open");
    elements.navToggle.setAttribute("aria-expanded", String(open));
  });
  elements.mobileSearchToggle.addEventListener("click", () => elements.search.focus());
  elements.nav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      elements.nav.querySelectorAll("a").forEach((item) => item.classList.toggle("active", item === link));
      elements.nav.classList.remove("is-open");
      elements.navToggle.setAttribute("aria-expanded", "false");
      if (link.getAttribute("href") === "#maps") ensureMaps();
    });
  });
  elements.liveMapLink.addEventListener("click", () => ensureMaps());
  elements.alertsShortcut.addEventListener("click", () => $("#alerts").scrollIntoView({ behavior: state.reduceMotion ? "auto" : "smooth" }));
  elements.cityPill.addEventListener("click", () => elements.search.focus());
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search-wrap")) closeSearchResults();
    if (!event.target.closest(".header-tools")) closeSettings();
  });
}

function setupSearch() {
  elements.searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = elements.search.value.trim();
    if (query.length < 2) {
      showNotice("Enter at least two characters to search for a place.");
      return;
    }
    clearTimeout(state.searchTimer);
    searchPlaces(query, true);
  });
  elements.search.addEventListener("input", () => {
    clearTimeout(state.searchTimer);
    const query = elements.search.value.trim();
    if (query.length < 2) {
      closeSearchResults();
      return;
    }
    state.searchTimer = window.setTimeout(() => searchPlaces(query, false), 300);
  });
  elements.search.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSearchResults();
    if (event.key === "ArrowDown") elements.searchResults.querySelector(".search-result")?.focus();
    if (event.key === "Enter" && !elements.searchResults.hidden && elements.searchResults.querySelector(".search-result")) {
      event.preventDefault();
      elements.searchResults.querySelector(".search-result").click();
    }
  });
}

function initMaps() {
  if (!window.L) return false;
  const makeMap = (container, isHome) => {
    if (!container || state.maps[isHome ? "home" : "main"]) return;
    const map = window.L.map(container, { zoomControl: true, minZoom: 2, maxZoom: 18, worldCopyJump: true });
    map.fitWorld({ padding: [12, 12] });
    map.attributionControl.setPrefix("");
    const satellite = window.L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { attribution: "Tiles © Esri", maxZoom: 18, crossOrigin: true }
    );
    const street = window.L.tileLayer(
      "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
      { attribution: "© OpenStreetMap contributors", maxZoom: 19, crossOrigin: true }
    );
    const layers = { satellite, street };
    layers[state.maps.layer].addTo(map);
    map.on("click", (event) => chooseCoordinates(event.latlng.lat, event.latlng.lng));
    map.on("tileerror", () => {
      elements.mapStatus.textContent = "Map tiles could not be loaded. Check your connection or switch map layers.";
    });
    map._kairosLayers = layers;
    map._kairosMarker = null;
    state.maps[isHome ? "home" : "main"] = map;
    if (state.place) setMapPlace(state.place, map);
    window.setTimeout(() => map.invalidateSize(), 100);
  };
  makeMap(elements.homeMap, true);
  makeMap($("#mainMap"), false);
  return true;
}

let leafletWait = null;
function ensureMaps() {
  if (window.L) {
    initMaps();
    return Promise.resolve(true);
  }
  if (!leafletWait) {
    leafletWait = new Promise((resolve) => {
      const started = Date.now();
      const timer = window.setInterval(() => {
        if (window.L) {
          clearInterval(timer);
          resolve(initMaps());
        } else if (Date.now() - started > 12000) {
          clearInterval(timer);
          elements.mapStatus.textContent = "The map library did not load. Check your connection and reload.";
          resolve(false);
        }
      }, 100);
    });
  }
  return leafletWait;
}

function setMapPlace(place, specificMap) {
  const maps = specificMap ? [specificMap] : [state.maps.home, state.maps.main].filter(Boolean);
  maps.forEach((map) => {
    map.setView([Number(place.latitude), Number(place.longitude)], Math.max(map.getZoom(), 6), { animate: !state.reduceMotion });
    if (map._kairosMarker) map.removeLayer(map._kairosMarker);
    map._kairosMarker = window.L.circleMarker([place.latitude, place.longitude], {
      radius: 7, color: "#ffe0a2", weight: 2, fillColor: "#e8b75f", fillOpacity: .88
    }).addTo(map).bindTooltip(placeLabel(place), { direction: "top", offset: [0, -8] });
  });
}

function setMapLayer(layerName) {
  state.maps.layer = layerName === "street" ? "street" : "satellite";
  elements.mapSatelliteButton.classList.toggle("active", state.maps.layer === "satellite");
  elements.mapSatelliteButton.setAttribute("aria-pressed", String(state.maps.layer === "satellite"));
  elements.mapStreetButton.classList.toggle("active", state.maps.layer === "street");
  elements.mapStreetButton.setAttribute("aria-pressed", String(state.maps.layer === "street"));
  [state.maps.home, state.maps.main].filter(Boolean).forEach((map) => {
    Object.entries(map._kairosLayers).forEach(([name, layer]) => {
      if (name === state.maps.layer && !map.hasLayer(layer)) map.addLayer(layer);
      if (name !== state.maps.layer && map.hasLayer(layer)) map.removeLayer(layer);
    });
  });
}

function setHomeViewMode(mode) {
  const isMap = mode === "map";
  elements.globeMount.hidden = isMap;
  elements.globeFallback.hidden = isMap || !state.globe?.fallback;
  elements.homeMap.hidden = !isMap;
  elements.globeModeButton.classList.toggle("active", !isMap);
  elements.globeModeButton.setAttribute("aria-pressed", String(!isMap));
  elements.satelliteModeButton.classList.toggle("active", isMap);
  elements.satelliteModeButton.setAttribute("aria-pressed", String(isMap));
  elements.globeHint.textContent = isMap ? "Click the map to select a location" : "Drag to rotate · Click anywhere to explore";
  if (isMap) {
    ensureMaps().then(() => {
      if (state.maps.home) window.setTimeout(() => state.maps.home.invalidateSize(), 120);
    });
  }
}

function setupMapControls() {
  elements.globeModeButton.addEventListener("click", () => setHomeViewMode("globe"));
  elements.satelliteModeButton.addEventListener("click", () => setHomeViewMode("map"));
  elements.mapSatelliteButton.addEventListener("click", () => setMapLayer("satellite"));
  elements.mapStreetButton.addEventListener("click", () => setMapLayer("street"));
}

function setupSettings() {
  elements.settingsButton.addEventListener("click", () => {
    const open = elements.settingsPopover.hidden;
    elements.settingsPopover.hidden = !open;
    elements.settingsButton.setAttribute("aria-expanded", String(open));
  });
  elements.closeSettings.addEventListener("click", closeSettings);
  elements.unitSelect.value = state.unit;
  elements.unitSelect.addEventListener("change", () => setUnit(elements.unitSelect.value));
  elements.motionToggle.checked = state.reduceMotion;
  document.body.classList.toggle("reduce-motion", state.reduceMotion);
  elements.motionToggle.addEventListener("change", () => {
    state.reduceMotion = elements.motionToggle.checked;
    document.body.classList.toggle("reduce-motion", state.reduceMotion);
    writeStorage(STORAGE.motion, String(state.reduceMotion));
    if (effectsEngine) effectsEngine.setState(state.effects, state.reduceMotion);
  });
  renderFavorites();
}

function setIrisOpen(open) {
  elements.irisPanel.hidden = !open;
  elements.irisOrb.setAttribute("aria-expanded", String(open));
  if (open) window.setTimeout(() => elements.chatInput.focus(), 50);
}

function appendChat(text, isUser) {
  const message = document.createElement("div");
  message.className = `chat-bubble ${isUser ? "user-message" : "iris-message"}`;
  message.textContent = text;
  elements.chatMessages.append(message);
  while (elements.chatMessages.children.length > 32) elements.chatMessages.firstElementChild.remove();
  elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

function updateIrisGreeting() {
  if (!state.place) return;
  const greeting = elements.chatMessages.querySelector(".iris-message");
  if (greeting && elements.chatMessages.children.length === 1) {
    greeting.textContent = `Hi, I'm Iris. Ask me about weather anywhere in the world. Live weather is ready for ${placeLabel(state.place)}.`;
  }
}

function extractRequestedPlace(question) {
  const match = question.match(/\b(?:in|for)\s+([^?!.]+)/i);
  if (!match) return "";
  return match[1]
    .replace(/\b(today|tomorrow|tonight|this week|next week|right now|currently)\b.*$/i, "")
    .trim();
}

function answerFromWeather(question, data, place) {
  const text = question.toLowerCase();
  const current = data.current;
  const placeName = placeLabel(place);
  const dayIndex = currentDayIndex(data);
  const hourIndex = nearestHourlyIndex(data);
  const hourly = data.hourly;
  if (/rain|precip|umbrella|storm|thunder/.test(text)) {
    let highest = -1;
    let highestIndex = -1;
    let rainCodeIndex = -1;
    for (let i = hourIndex; i >= 0 && i < Math.min(hourIndex + 12, hourly.time.length); i += 1) {
      const chance = Number(hourly.precipitation_probability?.[i]);
      if (isNumber(hourly.precipitation_probability?.[i]) && chance > highest) {
        highest = chance;
        highestIndex = i;
      }
      if (rainCodeIndex < 0 && ["rain", "thunder"].includes(condition(hourly.weather_code?.[i])[1])) rainCodeIndex = i;
    }
    if (rainCodeIndex >= 0) {
      const chance = hourly.precipitation_probability?.[rainCodeIndex];
      return `The forecast for ${placeName} shows ${condition(hourly.weather_code[rainCodeIndex])[0].toLowerCase()} around ${localTime(hourly.time[rainCodeIndex], data.timezone)}${isNumber(chance) ? ` with a ${Math.round(Number(chance))}% precipitation chance` : ""}.${highestIndex >= 0 ? ` The highest chance in the next 12 hours is ${Math.round(highest)}% around ${localTime(hourly.time[highestIndex], data.timezone)}.` : ""}`;
    }
    if (highestIndex >= 0) return `For ${placeName}, the highest precipitation probability in the next 12 hours is ${Math.round(highest)}% around ${localTime(hourly.time[highestIndex], data.timezone)}.`;
    return `Open-Meteo did not provide precipitation probability for the next 12 hours in ${placeName}.`;
  }
  if (/sunrise|sunset/.test(text)) {
    const sunrise = /sunrise/.test(text);
    const value = sunrise ? data.daily.sunrise?.[dayIndex] : data.daily.sunset?.[dayIndex];
    return value ? `Today in ${placeName}, ${sunrise ? "sunrise" : "sunset"} is at ${localTime(value, data.timezone)} local time, from the live forecast.` : `The live forecast does not include today's ${sunrise ? "sunrise" : "sunset"} time for ${placeName}.`;
  }
  if (/wind|breez|gust/.test(text)) {
    const gust = hourIndex >= 0 ? hourly.wind_gusts_10m?.[hourIndex] : null;
    return isNumber(current.wind_speed_10m)
      ? `Current wind in ${placeName} is ${windSpeed(current.wind_speed_10m)} from ${compassDirection(current.wind_direction_10m).replace(" direction", "")}${isNumber(gust) ? `, with gusts at ${windSpeed(gust)}` : ""}.`
      : `Wind speed is unavailable in the live data for ${placeName}.`;
  }
  if (/humid/.test(text)) {
    return isNumber(current.relative_humidity_2m)
      ? `Current relative humidity in ${placeName} is ${Math.round(Number(current.relative_humidity_2m))}%.`
      : `Humidity is unavailable in the live data for ${placeName}.`;
  }
  if (/uv|ultraviolet/.test(text)) {
    const value = data.daily.uv_index_max?.[dayIndex];
    return isNumber(value) ? `The forecast maximum UV index for ${placeName} today is ${numeric(value, 1)}.` : `Today's UV index is unavailable in the live forecast for ${placeName}.`;
  }
  if (/tomorrow|week|forecast|next day/.test(text)) {
    const first = /tomorrow/.test(text) ? dayIndex + 1 : dayIndex;
    const last = /week/.test(text) ? Math.min(dayIndex + 6, data.daily.time.length - 1) : Math.min(first, data.daily.time.length - 1);
    const days = [];
    for (let i = first; i <= last; i += 1) {
      const label = i === dayIndex ? "Today" : localDay(data.daily.time[i], { weekday: "long" });
      days.push(`${label}: ${condition(data.daily.weather_code?.[i])[0].toLowerCase()}, high ${temperature(data.daily.temperature_2m_max?.[i])}, low ${temperature(data.daily.temperature_2m_min?.[i])}`);
    }
    return days.length ? `Live forecast for ${placeName}: ${days.join("; ")}.` : `A daily forecast is unavailable for ${placeName}.`;
  }
  if (/feel|apparent/.test(text)) {
    return isNumber(current.apparent_temperature)
      ? `It feels like ${temperature(current.apparent_temperature)} in ${placeName}. The air temperature is ${temperature(current.temperature_2m)}.`
      : `Feels-like temperature is unavailable for ${placeName}.`;
  }
  if (/pressure/.test(text)) {
    const pressureValue = hourIndex >= 0 ? hourly.pressure_msl?.[hourIndex] : null;
    return isNumber(pressureValue) ? `The forecast pressure in ${placeName} is ${pressure(pressureValue)}.` : `Pressure is unavailable in the live data for ${placeName}.`;
  }
  if (/visibility/.test(text)) {
    const value = hourIndex >= 0 ? hourly.visibility?.[hourIndex] : null;
    return isNumber(value) ? `Forecast visibility in ${placeName} is ${distance(value)}.` : `Visibility is unavailable in the live data for ${placeName}.`;
  }
  const humidity = isNumber(current.relative_humidity_2m) ? ` Relative humidity is ${Math.round(Number(current.relative_humidity_2m))}%.` : "";
  return `In ${placeName}, it is ${temperature(current.temperature_2m)} and ${condition(current.weather_code)[0].toLowerCase()}. It feels like ${temperature(current.apparent_temperature)}.${humidity}`;
}

function setVoiceState(kind, label) {
  elements.irisPanel.dataset.state = kind;
  elements.voiceStateText.textContent = label;
}

function speak(text) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    setVoiceState("idle", "Text reply ready · speech unavailable");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en";
  utterance.onstart = () => setVoiceState("speaking", "Iris is speaking");
  utterance.onend = () => setVoiceState("idle", "Reply spoken");
  utterance.onerror = () => setVoiceState("idle", "Text reply ready · speech unavailable");
  window.speechSynthesis.speak(utterance);
}

async function askIris(question) {
  const clean = question.trim();
  if (!clean) return;
  appendChat(clean, true);
  const requestId = ++state.irisRequestId;
  setVoiceState("thinking", "Checking live weather");
  let answer;
  const requested = extractRequestedPlace(clean);
  try {
    if (requested) {
      const query = new URL(GEOCODE);
      query.search = new URLSearchParams({ name: requested, count: "5", language: "en", format: "json" }).toString();
      const searchResult = await fetchJSON(query, "Open-Meteo geocoding");
      let place = searchResult.results?.map(makeSearchPlace).find(validPlace);
      if (!place) place = (await searchOpenStreetMap(requested)).find(validPlace);
      if (!place) {
        answer = `I couldn't find a matching place for “${requested}” in live geocoding. Try another spelling or country.`;
      } else {
        const remoteWeather = await fetchWeather(place);
        answer = answerFromWeather(clean, remoteWeather, place);
      }
    } else if (state.weather && state.place) {
      answer = answerFromWeather(clean, state.weather, state.place);
    } else {
      answer = "I don't have live weather loaded yet. Search for a city, ask me about a named city, or allow location access first.";
    }
  } catch (error) {
    console.error("Iris could not fetch the requested live data.", error);
    answer = `I couldn't fetch live weather for that question. ${error.message || "Check your connection and try again."}`;
  }
  if (requestId !== state.irisRequestId) return;
  appendChat(answer, false);
  speak(answer);
}

function setupIris() {
  elements.irisOrb.addEventListener("click", () => {
    const open = elements.irisPanel.hidden;
    setIrisOpen(open);
  });
  elements.closeIris.addEventListener("click", () => setIrisOpen(false));
  elements.chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const question = elements.chatInput.value;
    elements.chatInput.value = "";
    askIris(question);
  });
  document.querySelectorAll(".suggestion-chip").forEach((button) => {
    button.addEventListener("click", () => askIris(button.textContent));
  });
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    elements.micButton.disabled = true;
    elements.micButton.title = "Voice input is not supported in this browser";
    elements.micHint.textContent = "Voice input is unavailable here. You can type to Iris.";
    return;
  }
  state.speechRecognition = new Recognition();
  state.speechRecognition.lang = "en-US";
  state.speechRecognition.interimResults = true;
  state.speechRecognition.continuous = false;
  state.speechRecognition.onstart = () => {
    elements.micButton.classList.add("is-listening");
    elements.micButton.setAttribute("aria-label", "Stop listening");
    setVoiceState("listening", "Listening…");
  };
  state.speechRecognition.onresult = (event) => {
    let transcript = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      transcript += event.results[index][0].transcript;
    }
    elements.chatInput.value = transcript;
    if (event.results[event.results.length - 1].isFinal) {
      elements.chatInput.value = "";
      askIris(transcript);
    }
  };
  state.speechRecognition.onerror = (event) => {
    const message = event.error === "not-allowed" ? "Microphone permission was not granted. You can type to Iris." :
      event.error === "no-speech" ? "No speech was detected. Try again or type your question." :
      `Voice input failed (${event.error}). You can type to Iris.`;
    elements.micHint.textContent = message;
    setVoiceState("idle", "Voice input ended");
  };
  state.speechRecognition.onend = () => {
    elements.micButton.classList.remove("is-listening");
    elements.micButton.setAttribute("aria-label", "Ask Iris by voice");
    if (elements.irisPanel.dataset.state === "listening") setVoiceState("idle", "Ready when you are");
  };
  elements.micButton.addEventListener("click", () => {
    if (!state.speechRecognition) return;
    if (elements.irisPanel.dataset.state === "listening") state.speechRecognition.stop();
    else {
      try {
        state.speechRecognition.start();
      } catch (error) {
        console.error("Iris voice input could not start.", error);
        elements.micHint.textContent = "Voice input could not start. You can type to Iris.";
        setVoiceState("idle", "Voice input unavailable");
      }
    }
  });
}

function setupLocationDialog() {
  elements.allowLocation.addEventListener("click", handleLocationAllow);
  elements.skipLocation.addEventListener("click", handleLocationSkip);
  elements.locationDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") handleLocationSkip();
  });
}

function setupGeneralControls() {
  elements.favoriteButton.addEventListener("click", toggleFavorite);
  elements.dismissError.addEventListener("click", hideError);
  elements.retryWeather.addEventListener("click", () => {
    if (state.currentRetry) state.currentRetry();
  });
}

let effectsEngine = null;
function startCanvasEffects() {
  const canvas = elements.canvas;
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) return;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let last = 0;
  let lightningAt = 0;
  let lightningUntil = 0;
  let sunPhase = 0;
  let stars = [];
  const particles = [];
  const leafColors = ["#d1904e", "#b96f42", "#dfb967", "#8a5940"];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.max(65, Math.round(width * height / 6200));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: .4 + Math.random() * 1.05,
      alpha: .2 + Math.random() * .58,
      phase: Math.random() * Math.PI * 2
    }));
    seedParticles();
  }

  function seedParticles() {
    particles.length = 0;
    const kind = state.effects.kind;
    if (!kind || state.reduceMotion) return;
    const count = kind === "rain" || kind === "thunder" ? Math.round(width * .12) :
      kind === "snow" ? 62 : kind === "sunny" ? 32 : state.effects.isFall ? 20 : 0;
    for (let i = 0; i < count; i += 1) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: kind === "rain" || kind === "thunder" ? 10 + Math.random() * 20 : 2 + Math.random() * 4,
        speed: kind === "rain" || kind === "thunder" ? 440 + Math.random() * 320 :
          kind === "snow" ? 14 + Math.random() * 30 : kind === "sunny" ? 5 + Math.random() * 12 : 20 + Math.random() * 30,
        drift: (Math.random() - .5) * (kind === "rain" ? 75 : 32),
        phase: Math.random() * Math.PI * 2,
        alpha: .18 + Math.random() * .46,
        color: leafColors[i % leafColors.length],
        rotate: Math.random() * Math.PI * 2,
        spin: (Math.random() - .5) * 1.8
      });
    }
  }

  function drawStars(time, delta) {
    stars.forEach((star) => {
      const nightBoost = state.effects.isNight ? .32 : 0;
      const alpha = Math.max(.08, star.alpha + nightBoost + Math.sin(time * .0008 + star.phase) * .1);
      context.fillStyle = `rgba(218,231,255,${alpha})`;
      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      context.fill();
      if (state.effects.isNight) star.y += delta * .35;
      if (star.y > height + 1) star.y = -1;
    });
  }

  function drawMoon() {
    if (!state.effects.isNight) return;
    const x = width * .83;
    const y = height * .17;
    const radius = Math.max(14, Math.min(width, height) * .019);
    const glow = context.createRadialGradient(x, y, radius * .3, x, y, radius * 4);
    glow.addColorStop(0, "rgba(189,211,255,.23)");
    glow.addColorStop(1, "rgba(112,151,226,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, radius * 4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(223,233,255,.84)";
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(11,17,31,.88)";
    context.beginPath();
    context.arc(x + radius * .48, y - radius * .17, radius * .9, 0, Math.PI * 2);
    context.fill();
  }

  function drawSunRays(delta) {
    if (state.effects.kind !== "sunny" || state.effects.isNight) return;
    sunPhase += delta * .000025;
    const x = width * .57;
    const y = height * .36;
    const radius = Math.min(width, height) * .25;
    context.save();
    context.translate(x, y);
    context.rotate(sunPhase);
    const rays = 30;
    for (let index = 0; index < rays; index += 1) {
      context.rotate(Math.PI * 2 / rays);
      const gradient = context.createLinearGradient(0, -radius * .55, 0, -radius * 1.8);
      gradient.addColorStop(0, "rgba(241,197,122,.12)");
      gradient.addColorStop(1, "rgba(241,197,122,0)");
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(-2, -radius * .55);
      context.lineTo(-radius * .055, -radius * 1.72);
      context.lineTo(radius * .055, -radius * 1.72);
      context.lineTo(2, -radius * .55);
      context.fill();
    }
    context.restore();
  }

  function drawClouds(time) {
    if (!["cloudy", "rain", "thunder"].includes(state.effects.kind)) return;
    const alpha = state.effects.kind === "cloudy" ? .075 : .11;
    for (let layer = 0; layer < 4; layer += 1) {
      const cloudX = ((time * (.009 + layer * .0014) + layer * width * .37) % (width + 470)) - 230;
      const cloudY = height * (.15 + layer * .16);
      context.fillStyle = `rgba(100,128,160,${alpha})`;
      context.filter = `blur(${18 + layer * 4}px)`;
      context.beginPath();
      context.ellipse(cloudX, cloudY, 170 + layer * 17, 26 + layer * 7, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.filter = "none";
  }

  function drawParticles(delta, time) {
    if (state.reduceMotion) return;
    particles.forEach((particle) => {
      particle.phase += delta * .001;
      particle.y += particle.speed * delta / 1000;
      particle.x += particle.drift * delta / 1000 + Math.sin(particle.phase) * .14;
      if (particle.y > height + 35) {
        particle.y = -25;
        particle.x = Math.random() * width;
      }
      if (particle.x > width + 15) particle.x = -10;
      if (particle.x < -15) particle.x = width + 10;
      if (state.effects.kind === "rain" || state.effects.kind === "thunder") {
        context.strokeStyle = `rgba(133,197,244,${particle.alpha})`;
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(particle.x, particle.y);
        context.lineTo(particle.x - particle.size * .32, particle.y + particle.size);
        context.stroke();
      } else if (state.effects.kind === "snow") {
        context.fillStyle = `rgba(225,241,255,${particle.alpha + .18})`;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.fill();
      } else if (state.effects.kind === "sunny") {
        const alpha = .18 + (Math.sin(time * .001 + particle.phase) + 1) * .23;
        context.fillStyle = `rgba(255,215,146,${alpha})`;
        context.shadowBlur = 9;
        context.shadowColor = "rgba(255,205,126,.45)";
        context.beginPath();
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.fill();
        context.shadowBlur = 0;
      } else if (state.effects.isFall) {
        context.save();
        context.translate(particle.x, particle.y);
        context.rotate(particle.rotate += particle.spin * delta / 1000);
        context.fillStyle = particle.color;
        context.globalAlpha = particle.alpha;
        context.beginPath();
        context.ellipse(0, 0, particle.size * 1.3, particle.size * 2.2, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    });
  }

  function drawLightning(time) {
    if (state.effects.kind !== "thunder" || state.reduceMotion) return;
    if (time > lightningAt) {
      lightningAt = time + 6500 + Math.random() * 9000;
      lightningUntil = time + 125;
    }
    if (time < lightningUntil) {
      context.fillStyle = `rgba(212,229,255,${.08 + Math.random() * .15})`;
      context.fillRect(0, 0, width, height);
    }
  }

  function frame(time) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const delta = Math.min(35, time - (last || time));
    last = time;
    context.clearRect(0, 0, width, height);
    drawStars(time, delta);
    drawMoon();
    drawClouds(time);
    drawSunRays(delta);
    drawParticles(delta, time);
    drawLightning(time);
  }

  effectsEngine = {
    setState(next, reduced) {
      state.effects = next;
      state.reduceMotion = reduced;
      seedParticles();
      if (next.kind !== "thunder") {
        lightningAt = 0;
        lightningUntil = 0;
      }
    }
  };
  resize();
  window.addEventListener("resize", resize);
  requestAnimationFrame(frame);
}

function geoVector(THREE, latitude, longitude, radius) {
  const lat = Number(latitude) * Math.PI / 180;
  const lon = Number(longitude) * Math.PI / 180;
  return new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon) * radius,
    Math.sin(lat) * radius,
    -Math.cos(lat) * Math.sin(lon) * radius
  );
}

function makeGlobeLabel(THREE, text, kind) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas text rendering is unavailable for globe labels.");
  const fontSize = kind === "city" ? 25 : 24;
  context.font = `600 ${fontSize}px "DM Sans", sans-serif`;
  const width = Math.ceil(context.measureText(text).width + 28);
  canvas.width = width;
  canvas.height = 46;
  context.font = `600 ${fontSize}px "DM Sans", sans-serif`;
  context.fillStyle = "rgba(5, 12, 24, .83)";
  context.strokeStyle = kind === "city" ? "rgba(104, 207, 255, .72)" : "rgba(236, 206, 145, .54)";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(1, 1, canvas.width - 2, canvas.height - 2, 15);
  context.fill();
  context.stroke();
  context.fillStyle = kind === "city" ? "#dff6ff" : "#f4e3bf";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: true, depthWrite: false, sizeAttenuation: true
  }));
  const widthScale = Math.min(kind === "city" ? .78 : .8, Math.max(.3, text.length * .035 + .16));
  sprite.scale.set(widthScale, .15, 1);
  return sprite;
}

function featurePolygons(geometry) {
  if (!geometry) return [];
  if (geometry.type === "Polygon") return [geometry.coordinates];
  if (geometry.type === "MultiPolygon") return geometry.coordinates;
  return [];
}

function centroidOfRing(ring) {
  let x = 0;
  let y = 0;
  let z = 0;
  ring.forEach(([longitude, latitude]) => {
    const lat = Number(latitude) * Math.PI / 180;
    const lon = Number(longitude) * Math.PI / 180;
    x += Math.cos(lat) * Math.cos(lon);
    y += Math.sin(lat);
    z += Math.cos(lat) * Math.sin(lon);
  });
  const length = Math.hypot(x, y, z);
  if (!length) return null;
  return {
    latitude: Math.asin(y / length) * 180 / Math.PI,
    longitude: Math.atan2(z, x) * 180 / Math.PI
  };
}

function countryLabelText(properties) {
  const name = properties.NAME_EN || properties.NAME || properties.ADMIN || properties.name || "";
  if (/united states/i.test(name)) return "USA";
  return name;
}

async function loadCountryGeography(THREE, root, globe) {
  const features = await getCountryFeatures();
  if (globe !== state.globe) return;
  const positions = [];
  const labels = [];
  features.forEach((feature) => {
    const polygons = featurePolygons(feature.geometry);
    polygons.forEach((polygon) => {
      polygon.forEach((ring) => {
        for (let index = 1; index < ring.length; index += 1) {
          const previous = geoVector(THREE, ring[index - 1][1], ring[index - 1][0], 2.025);
          const current = geoVector(THREE, ring[index][1], ring[index][0], 2.025);
          positions.push(previous.x, previous.y, previous.z, current.x, current.y, current.z);
        }
      });
    });
    const properties = feature.properties || {};
    const population = Number(properties.POP_EST || properties.pop_est || 0);
    const area = Number(properties.AREA_KM2 || properties.AREA || properties.area_km2 || 0);
    if (population < 25000000 && area < 600000) return;
    const outerRings = polygons.map((polygon) => polygon[0]).filter((ring) => ring && ring.length);
    const largestRing = outerRings.sort((a, b) => b.length - a.length)[0];
    const center = Number.isFinite(Number(properties.LABEL_X)) && Number.isFinite(Number(properties.LABEL_Y))
      ? { latitude: Number(properties.LABEL_Y), longitude: Number(properties.LABEL_X) }
      : largestRing && centroidOfRing(largestRing);
    const label = countryLabelText(properties);
    if (!center || !label) return;
    const sprite = makeGlobeLabel(THREE, label, "country");
    sprite.position.copy(geoVector(THREE, center.latitude, center.longitude, 2.055));
    sprite.userData.countryName = label;
    sprite.userData.labelPriority = Math.max(population, area * 10);
    root.add(sprite);
    labels.push(sprite);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const borders = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: 0xe7d5ab, transparent: true, opacity: .48, depthWrite: false
  }));
  borders.renderOrder = 2;
  root.add(borders);
  globe.countryLabels = labels;
  globe.countryBorders = borders;
  globe.countryFeatures = features;
  if (state.place) updateCountryHighlight(globe, state.place);
}

function updateCountryHighlight(globe, place) {
  if (!globe || globe.fallback || !globe.countryFeatures) return;
  if (globe.countryHighlight) {
    globe.root.remove(globe.countryHighlight);
    globe.countryHighlight.geometry.dispose();
    globe.countryHighlight.material.dispose();
    globe.countryHighlight = null;
  }
  if (!place) return;
  const feature = globe.countryFeatures.find((candidate) =>
    featureContainsCoordinate(candidate, Number(place.latitude), Number(place.longitude))
  );
  if (!feature) return;
  const positions = [];
  featurePolygons(feature.geometry).forEach((polygon) => {
    polygon.forEach((ring) => {
      for (let index = 1; index < ring.length; index += 1) {
        const previous = geoVector(globe.THREE, ring[index - 1][1], ring[index - 1][0], 2.04);
        const current = geoVector(globe.THREE, ring[index][1], ring[index][0], 2.04);
        positions.push(previous.x, previous.y, previous.z, current.x, current.y, current.z);
      }
    });
  });
  const geometry = new globe.THREE.BufferGeometry();
  geometry.setAttribute("position", new globe.THREE.Float32BufferAttribute(positions, 3));
  const highlight = new globe.THREE.LineSegments(geometry, new globe.THREE.LineBasicMaterial({
    color: 0xffd27f, transparent: true, opacity: .96, depthWrite: false
  }));
  highlight.renderOrder = 4;
  globe.root.add(highlight);
  globe.countryHighlight = highlight;
}

async function loadCityMarkers(THREE, root, globe) {
  const markers = [];
  const markerGroup = new THREE.Group();
  root.add(markerGroup);
  const material = new THREE.MeshBasicMaterial({ color: 0x85e2ff, toneMapped: false });
  for (let start = 0; start < CITY_MARKER_NAMES.length; start += 4) {
    const batch = CITY_MARKER_NAMES.slice(start, start + 4);
    const results = await Promise.all(batch.map(async (name) => {
      const url = new URL(GEOCODE);
      url.search = new URLSearchParams({ name, count: "1", language: "en", format: "json" }).toString();
      const data = await fetchJSON(url, `Open-Meteo geocoding for ${name}`);
      const place = data.results?.map(makeSearchPlace).find(validPlace);
      return place ? { name, place } : null;
    }));
    if (globe !== state.globe) return;
    results.filter(Boolean).forEach(({ name, place }) => {
      const position = geoVector(THREE, place.latitude, place.longitude, 2.045);
      const marker = new THREE.Mesh(new THREE.SphereGeometry(.027, 12, 10), material);
      marker.position.copy(position);
      marker.userData.place = place;
      markerGroup.add(marker);
      const label = makeGlobeLabel(THREE, name, "city");
      label.position.copy(geoVector(THREE, place.latitude, place.longitude, 2.13));
      label.visible = false;
      label.userData.place = place;
      markerGroup.add(label);
      markers.push({ marker, label, place });
    });
  }
  globe.cityMarkerGroup = markerGroup;
  globe.cityMarkers = markers;
}

function updateGlobeLabels(THREE, globe, camera, now) {
  if (now - (globe.lastLabelUpdate || 0) < 120) return;
  globe.lastLabelUpdate = now;
  const distance = camera.position.length();
  const showCountries = distance > 6.45;
  const showCities = distance <= 6.45;
  const cameraDirection = camera.position.clone().normalize();
  const occupied = [];
  const placeLabels = (entries, visible, limit) => {
    entries.forEach(({ label }) => { label.visible = false; });
    if (!visible) return;
    const height = globe.renderer.domElement.clientHeight;
    const width = globe.renderer.domElement.clientWidth;
    const pixelsPerUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const candidates = entries.map((entry) => {
      if (entry.skip) return null;
      const position = entry.label.getWorldPosition(new THREE.Vector3());
      const front = position.clone().normalize().dot(cameraDirection) > .14;
      const projected = position.clone().project(camera);
      if (!front || projected.z < -1 || projected.z > 1) return null;
      const depth = camera.position.distanceTo(position);
      const centerX = (projected.x * .5 + .5) * width;
      const centerY = (-projected.y * .5 + .5) * height;
      const halfWidth = entry.label.scale.x * pixelsPerUnit / depth / 2 + 5;
      const halfHeight = entry.label.scale.y * pixelsPerUnit / depth / 2 + 4;
      return {
        ...entry,
        bounds: { left: centerX - halfWidth, right: centerX + halfWidth, top: centerY - halfHeight, bottom: centerY + halfHeight }
      };
    }).filter(Boolean).sort((a, b) => b.priority - a.priority);
    let placed = 0;
    candidates.forEach((candidate) => {
      if (placed >= limit) return;
      const overlaps = occupied.some((bounds) =>
        candidate.bounds.left < bounds.right && candidate.bounds.right > bounds.left &&
        candidate.bounds.top < bounds.bottom && candidate.bounds.bottom > bounds.top);
      if (overlaps) return;
      candidate.label.visible = true;
      occupied.push(candidate.bounds);
      placed += 1;
    });
  };
  placeLabels((globe.countryLabels || []).map((label) => ({
    label,
    priority: label.userData.labelPriority || 0
  })), showCountries, 14);
  const cityLabels = (globe.cityMarkers || []).map(({ marker, label, place }) => {
    const markerPosition = marker.getWorldPosition(new THREE.Vector3());
    const front = markerPosition.clone().normalize().dot(cameraDirection) > .12;
    const latitudeDelta = Math.abs(Number(state.place?.latitude) - Number(place.latitude));
    const longitudeDifference = Math.abs(Number(state.place?.longitude) - Number(place.longitude));
    const longitudeDelta = Math.min(longitudeDifference, 360 - longitudeDifference);
    const selected = state.place && latitudeDelta < .15 && longitudeDelta < .15;
    marker.visible = front && !selected;
    return { label, priority: front ? 1 : 0, skip: selected };
  });
  placeLabels(cityLabels, showCities, 15);
}

async function createThreeGlobe() {
  try {
    const [THREE, controlsModule] = await Promise.all([import(THREE_MODULE), import(ORBIT_MODULE)]);
    const OrbitControls = controlsModule.OrbitControls;
    const mount = elements.globeMount;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.replaceChildren(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, mount.clientWidth / mount.clientHeight, .1, 100);
    camera.position.set(0, 0, 7.1);
    const root = new THREE.Group();
    scene.add(root);
    scene.add(new THREE.AmbientLight(0x9fb8d7, .82));
    const sun = new THREE.DirectionalLight(0xffe6be, 2.15);
    sun.position.set(4.5, 1.7, 5.5);
    scene.add(sun);
    const earthMaterial = new THREE.ShaderMaterial({
      uniforms: {
        dayMap: { value: null },
        nightMap: { value: null },
        sunDirection: { value: new THREE.Vector3(.58, .24, .78).normalize() }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalWorld;
        void main() {
          vUv = uv;
          vNormalWorld = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D dayMap;
        uniform sampler2D nightMap;
        uniform vec3 sunDirection;
        varying vec2 vUv;
        varying vec3 vNormalWorld;
        void main() {
          vec3 n = normalize(vNormalWorld);
          float facing = dot(n, normalize(sunDirection));
          float day = smoothstep(-0.24, 0.18, facing);
          vec3 blueMarble = texture2D(dayMap, vUv).rgb;
          vec3 nightBase = blueMarble * vec3(0.18, 0.27, 0.43);
          vec3 cityLights = texture2D(nightMap, vUv).rgb * vec3(1.0, 0.78, 0.48) * 1.65;
          vec3 nighttime = nightBase + cityLights;
          vec3 daytime = blueMarble * (0.58 + 0.68 * max(facing, 0.0));
          vec3 color = mix(nighttime, daytime, day);
          gl_FragColor = vec4(color, 1.0);
        }
      `
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(2, 96, 64), earthMaterial);
    root.add(earth);
    const cloudMaterial = new THREE.MeshPhongMaterial({
      transparent: true, opacity: .43, depthWrite: false, color: 0xd9e8f2, shininess: 12
    });
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(2.018, 96, 64), cloudMaterial);
    root.add(clouds);
    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(2.075, 80, 56),
      new THREE.ShaderMaterial({
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          varying vec3 vView;
          void main() {
            float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 2.1);
            gl_FragColor = vec4(0.13, 0.56, 1.0, rim * 0.48);
          }
        `,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    root.add(atmosphere);
    const pin = new THREE.Group();
    const pinDot = new THREE.Mesh(
      new THREE.SphereGeometry(.035, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xffdd94, transparent: true, opacity: .98 })
    );
    const pinRing = new THREE.Mesh(
      new THREE.TorusGeometry(.065, .007, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffcd76, transparent: true, opacity: .9 })
    );
    pin.add(pinDot, pinRing);
    pin.visible = false;
    root.add(pin);

    const textureLoader = new THREE.TextureLoader();
    textureLoader.setCrossOrigin("anonymous");
    const loadTexture = (name, assign) => textureLoader.load(
      `${TEXTURE_ROOT}${name}`,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        assign(texture);
      },
      undefined,
      (error) => console.warn(`KAIROS could not load the optional ${name} globe texture.`, error)
    );
    loadTexture("earth_atmos_2048.jpg", (texture) => {
      earthMaterial.uniforms.dayMap.value = texture;
      earthMaterial.needsUpdate = true;
      state.globe.texture = texture.image;
      drawFallbackGlobe();
    });
    loadTexture("earth_lights_2048.png", (texture) => {
      earthMaterial.uniforms.nightMap.value = texture;
      earthMaterial.needsUpdate = true;
    });
    loadTexture("earth_clouds_1024.png", (texture) => {
      cloudMaterial.map = texture;
      cloudMaterial.needsUpdate = true;
    });

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = .055;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.zoomSpeed = .68;
    controls.rotateSpeed = .44;
    controls.minDistance = 4.25;
    controls.maxDistance = 9.5;
    controls.minPolarAngle = .18;
    controls.maxPolarAngle = Math.PI - .18;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let down = null;
    let focusUntil = 0;
    const pick = (event) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const markerObjects = globe.cityMarkers
        .flatMap(({ marker, label }) => [marker, label])
        .filter((object) => object.visible);
      const markerHit = raycaster.intersectObjects(markerObjects, false)[0];
      if (markerHit?.object.userData.place) {
        activatePlace(markerHit.object.userData.place);
        return;
      }
      const hit = raycaster.intersectObject(earth, false)[0];
      if (!hit) return;
      const local = root.worldToLocal(hit.point.clone()).normalize();
      const latitude = hit.uv
        ? (Number(hit.uv.y) - .5) * 180
        : Math.asin(Math.max(-1, Math.min(1, local.y))) * 180 / Math.PI;
      const longitude = hit.uv
        ? (Number(hit.uv.x) - .5) * 360
        : Math.atan2(-local.z, local.x) * 180 / Math.PI;
      chooseCoordinates(latitude, longitude);
    };
    renderer.domElement.addEventListener("pointerdown", (event) => {
      down = { x: event.clientX, y: event.clientY, time: performance.now(), id: event.pointerId };
    });
    renderer.domElement.addEventListener("pointerup", (event) => {
      if (!down || down.id !== event.pointerId) return;
      const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
      if (distance < 7 && performance.now() - down.time < 700) pick(event);
      down = null;
    });
    renderer.domElement.addEventListener("pointercancel", () => { down = null; });

    state.globe = {
      THREE, root, earth, clouds, pin, camera, renderer, controls, fallback: false,
      texture: null, countryLabels: [], cityMarkers: [],
      focus(latitude, longitude) {
        const location = geoVector(THREE, latitude, longitude, 1).normalize();
        root.quaternion.setFromUnitVectors(location, new THREE.Vector3(0, 0, 1));
        focusUntil = performance.now() + 7000;
      }
    };
    const globe = state.globe;
    loadCountryGeography(THREE, root, globe).catch((error) => {
      console.warn("KAIROS could not load Natural Earth country labels and borders.", error);
    });
    loadCityMarkers(THREE, root, globe).catch((error) => {
      console.warn("KAIROS could not load live city markers.", error);
    });
    if (state.place) setGlobePin(state.place.latitude, state.place.longitude);
    let previous = performance.now();
    const animate = (now) => {
      state.globe?.renderer && requestAnimationFrame(animate);
      if (document.hidden) return;
      const delta = Math.min(.05, (now - previous) / 1000);
      previous = now;
      controls.update();
      if (now > focusUntil && !state.reduceMotion) root.rotation.y += delta * .018;
      clouds.rotation.y += delta * .006;
      updateGlobeLabels(THREE, globe, camera, now);
      if (state.place && pin.visible && elements.homeMap.hidden) {
        const worldPosition = pin.getWorldPosition(new THREE.Vector3());
        const front = worldPosition.clone().normalize().dot(camera.position.clone().normalize()) > .06;
        const screenPosition = worldPosition.clone().multiplyScalar(1.035).project(camera);
        elements.globePinLabel.hidden = !front || screenPosition.z < -1 || screenPosition.z > 1;
        if (!elements.globePinLabel.hidden) {
          elements.globePinLabel.style.left = `${mount.offsetLeft + (screenPosition.x * .5 + .5) * mount.clientWidth}px`;
          elements.globePinLabel.style.top = `${mount.offsetTop + (-screenPosition.y * .5 + .5) * mount.clientHeight}px`;
        }
      } else {
        elements.globePinLabel.hidden = true;
      }
      renderer.render(scene, camera);
    };
    requestAnimationFrame(animate);

    const observer = new ResizeObserver(() => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    });
    observer.observe(mount);
    elements.globeMount.hidden = false;
    elements.globeFallback.hidden = true;
  } catch (error) {
    console.warn("KAIROS could not initialize the optional Three.js globe; using the interactive canvas fallback.", error);
    initializeFallbackGlobe();
  }
}

function setGlobePin(latitude, longitude) {
  if (!state.globe || state.globe.fallback) {
    drawFallbackGlobe();
    return;
  }
  const THREE = state.globe.THREE;
  const normal = geoVector(THREE, latitude, longitude, 1);
  state.globe.pin.position.copy(normal.clone().multiplyScalar(2.035));
  state.globe.pin.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  state.globe.pin.visible = true;
  updateCountryHighlight(state.globe, state.place);
  if (state.place) {
    elements.globePinName.textContent = placeLabel(state.place);
    elements.globePinLabel.hidden = false;
  }
  state.globe.focus(latitude, longitude);
}

let fallbackState = { longitude: 0, latitude: 0, image: null, down: null, frame: 0 };
function initializeFallbackGlobe() {
  state.globe = { fallback: true, focus: fallbackFocus };
  elements.globeMount.hidden = true;
  elements.globeFallback.hidden = false;
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.onload = () => {
    fallbackState.image = image;
    drawFallbackGlobe();
  };
  image.onerror = () => console.warn("KAIROS could not load the optional Earth texture for the canvas fallback.");
  image.src = `${TEXTURE_ROOT}earth_atmos_2048.jpg`;
  const canvas = elements.globeFallback;
  canvas.addEventListener("pointerdown", (event) => {
    fallbackState.down = { x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!fallbackState.down) return;
    const dx = event.clientX - fallbackState.down.x;
    const dy = event.clientY - fallbackState.down.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) fallbackState.down.moved = true;
    if (fallbackState.down.moved) {
      fallbackState.longitude -= dx * .32;
      fallbackState.latitude = Math.max(-75, Math.min(75, fallbackState.latitude + dy * .2));
      fallbackState.down.x = event.clientX;
      fallbackState.down.y = event.clientY;
      drawFallbackGlobe();
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    const point = fallbackState.down;
    fallbackState.down = null;
    if (!point || point.moved) return;
    const bounds = canvas.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width - .5) * 2;
    const y = (.5 - (event.clientY - bounds.top) / bounds.height) * 2;
    const radius = Math.min(bounds.width, bounds.height) * .38;
    const nx = x * bounds.width / 2 / radius;
    const ny = y * bounds.height / 2 / radius;
    const surface = nx * nx + ny * ny;
    if (surface > 1) return;
    const latitude = Math.max(-90, Math.min(90, fallbackState.latitude + ny * 90));
    const longitude = fallbackState.longitude + nx * 90;
    chooseCoordinates(Math.max(-90, Math.min(90, latitude)), ((longitude + 540) % 360) - 180);
  });
  if (state.place) setGlobePin(state.place.latitude, state.place.longitude);
  drawFallbackGlobe();
}

function fallbackFocus(latitude, longitude) {
  fallbackState.latitude = Number(latitude);
  fallbackState.longitude = Number(longitude);
  drawFallbackGlobe();
}

function drawFallbackGlobe() {
  const canvas = elements.globeFallback;
  if (!canvas || canvas.hidden) return;
  const context = canvas.getContext("2d");
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(bounds.width * dpr);
  canvas.height = Math.round(bounds.height * dpr);
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, bounds.width, bounds.height);
  const radius = Math.min(bounds.width, bounds.height) * .36;
  const centerX = bounds.width / 2;
  const centerY = bounds.height / 2;
  const glow = context.createRadialGradient(centerX, centerY, radius * .6, centerX, centerY, radius * 1.45);
  glow.addColorStop(0, "rgba(54,151,224,.18)");
  glow.addColorStop(1, "rgba(38,117,208,0)");
  context.fillStyle = glow;
  context.beginPath();
  context.arc(centerX, centerY, radius * 1.45, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.clip();
  if (fallbackState.image) {
    const image = fallbackState.image;
    const imageHeight = radius * 2;
    const imageWidth = imageHeight * 2;
    const offsetX = -fallbackState.longitude / 360 * imageWidth;
    const offsetY = fallbackState.latitude / 180 * imageHeight;
    context.drawImage(image, centerX - imageWidth / 2 + offsetX, centerY - radius + offsetY, imageWidth, imageHeight);
    context.drawImage(image, centerX - imageWidth / 2 + offsetX - imageWidth, centerY - radius + offsetY, imageWidth, imageHeight);
  } else {
    const ocean = context.createRadialGradient(centerX - radius * .3, centerY - radius * .35, 1, centerX, centerY, radius);
    ocean.addColorStop(0, "#428bbb");
    ocean.addColorStop(.63, "#164875");
    ocean.addColorStop(1, "#07152d");
    context.fillStyle = ocean;
    context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
  }
  const shade = context.createRadialGradient(centerX - radius * .43, centerY - radius * .45, radius * .1, centerX, centerY, radius * 1.2);
  shade.addColorStop(0, "rgba(255,255,255,.19)");
  shade.addColorStop(.55, "rgba(3,10,26,.1)");
  shade.addColorStop(1, "rgba(0,3,14,.62)");
  context.fillStyle = shade;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
  context.restore();
  context.strokeStyle = "rgba(126,205,255,.72)";
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.stroke();
}

let resizeHandler = null;
function setupResize() {
  if (resizeHandler) window.removeEventListener("resize", resizeHandler);
  resizeHandler = () => {
    drawTemperatureChart(state.weather);
    drawSparkline(state.weather);
    if (state.globe?.fallback) drawFallbackGlobe();
  };
  window.addEventListener("resize", resizeHandler);
}

async function initialize() {
  startCanvasEffects();
  setupNavigation();
  setupSearch();
  setupSettings();
  setupMapControls();
  setupLocationDialog();
  setupGeneralControls();
  setupIris();
  setupResize();

  const savedPlace = state.place;
  const choice = readStorage(STORAGE.locationChoice, "");
  if (savedPlace) {
    if (isCoordinatePlaceName(savedPlace.name)) chooseCoordinates(savedPlace.latitude, savedPlace.longitude);
    else activatePlace(savedPlace);
  } else if (!choice) {
    elements.locationDialog.hidden = false;
    elements.allowLocation.focus();
  } else {
    showNotice("No location selected. Search for a city or choose a point on the globe or map.");
  }
  await createThreeGlobe();
  if (!window.L) ensureMaps();
}

initialize();
