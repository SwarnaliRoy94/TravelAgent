module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const duffelToken = process.env.DUFFEL_ACCESS_TOKEN;
  const duffelBaseUrl = process.env.DUFFEL_API_BASE_URL || "https://api.duffel.com";
  const duffelVersion = process.env.DUFFEL_VERSION || "v2";

  if (!duffelToken) {
    return res.status(500).json({
      error: "Server missing DUFFEL_ACCESS_TOKEN",
      detail: "Create a Duffel access token and set DUFFEL_ACCESS_TOKEN in env vars.",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const form = body.form || {};

    if (!form.from || !form.to || !form.startDate || !form.endDate || !form.travellers || !form.budget) {
      return res.status(400).json({ error: "Missing trip fields" });
    }

    const travellers = clampInt(form.travellers, 1, 9);

    const originPlace = await resolveDuffelPlace({
      baseUrl: duffelBaseUrl,
      version: duffelVersion,
      token: duffelToken,
      query: String(form.from),
    });
    const destinationPlace = await resolveDuffelPlace({
      baseUrl: duffelBaseUrl,
      version: duffelVersion,
      token: duffelToken,
      query: String(form.to),
    });

    if (!originPlace?.iataCode || !destinationPlace?.iataCode) {
      return res.status(400).json({
        error: "Could not resolve origin or destination to a Duffel place",
        detail: `from=${String(form.from || "").trim()} to=${String(form.to || "").trim()}`,
      });
    }

    let flights = [];
    let hotels = [];
    let flightsError = "";
    let hotelsError = "";

    try {
      flights = await fetchDuffelFlights({
        baseUrl: duffelBaseUrl,
        version: duffelVersion,
        token: duffelToken,
        originIata: originPlace.iataCode,
        destinationIata: destinationPlace.iataCode,
        departureDate: form.startDate,
        returnDate: form.endDate,
        travellers,
      });
    } catch (error) {
      flights = [];
      flightsError = error?.message || "Unknown flights error";
    }

    try {
      hotels = await fetchDuffelStays({
        baseUrl: duffelBaseUrl,
        version: duffelVersion,
        token: duffelToken,
        destination: destinationPlace,
        checkInDate: form.startDate,
        checkOutDate: form.endDate,
        travellers,
      });
    } catch (error) {
      hotels = [];
      hotelsError = error?.message || "Unknown stays error";
    }

    const options = buildLiveOptions({
      flights,
      hotels,
      destinationInput: String(form.to),
      destination: destinationPlace,
      fromInput: String(form.from),
      travellers,
    });

    if (!options.length) {
      const diagnostics = [];
      diagnostics.push(`flights=${flights.length}`);
      diagnostics.push(`stays=${hotels.length}`);
      if (flightsError) {
        diagnostics.push(`flights_error=${sanitizeDetail(flightsError)}`);
      }
      if (hotelsError) {
        diagnostics.push(`stays_error=${sanitizeDetail(hotelsError)}`);
      }
      if (String(duffelToken).startsWith("duffel_test_")) {
        diagnostics.push("token_mode=test");
        diagnostics.push(
          "hint=Test mode has limited/unstable supplier inventory. For broader results use live mode and ensure Stays access is enabled."
        );
      }

      return res.status(502).json({
        error: "No live travel options found",
        detail: diagnostics.join(" | "),
      });
    }

    const warnings = [];
    if (!hotels.length) {
      warnings.push(
        "Live hotel pricing is unavailable for this account. Request Duffel Stays access or connect another hotel provider."
      );
    }

    return res.status(200).json({
      source: "duffel-live",
      options,
      warnings,
    });
  } catch (error) {
    return res.status(502).json({
      error: "Live planning failed",
      detail: error.message,
    });
  }
};

async function resolveDuffelPlace({ baseUrl, version, token, query }) {
  const candidates = buildQueryCandidates(query);

  for (const candidate of candidates) {
    const url = `${baseUrl}/places/suggestions?query=${encodeURIComponent(candidate)}`;
    const data = await fetchDuffelJson({ url, version, token });
    const places = Array.isArray(data?.data) ? data.data : [];

    const picked = pickDuffelPlace(places, candidate);
    if (picked) {
      return picked;
    }
  }

  return getStaticPlaceMatch(query);
}

function buildQueryCandidates(rawQuery) {
  const value = String(rawQuery || "").trim();
  const parts = value
    .split(/[\/,|]/g)
    .map((part) => part.trim())
    .filter(Boolean);

  const unique = new Set();
  if (value) {
    unique.add(value);
  }
  for (const part of parts) {
    unique.add(part);
  }
  if (parts.length > 1) {
    unique.add(parts[parts.length - 1]);
    unique.add(parts[0]);
  }

  return Array.from(unique);
}

function pickDuffelPlace(places, query) {
  if (!places.length) {
    return null;
  }

  const normalizedQuery = normalizeText(query);
  const ranked = places
    .map((place) => {
      const iataCode = place?.iata_code || "";
      if (!iataCode) {
        return null;
      }

      const name = place?.name || "";
      const cityName = place?.city_name || "";
      const type = place?.type || "";
      const countryCode = place?.iata_country_code || "";
      const lat = Number(place?.latitude);
      const lng = Number(place?.longitude);

      let score = 0;
      if (type === "city") {
        score += 3;
      }
      if (type === "airport") {
        score += 2;
      }
      if (normalizeText(iataCode) === normalizedQuery) {
        score += 6;
      }
      if (normalizeText(name).includes(normalizedQuery)) {
        score += 4;
      }
      if (normalizeText(cityName).includes(normalizedQuery)) {
        score += 4;
      }

      return {
        iataCode,
        cityName,
        name,
        countryCode,
        latitude: Number.isFinite(lat) ? lat : null,
        longitude: Number.isFinite(lng) ? lng : null,
        score,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  if (!best) {
    return null;
  }

  return {
    iataCode: best.iataCode,
    cityName: best.cityName,
    countryCode: best.countryCode,
    countryName: countryNameFromCode(best.countryCode),
    latitude: best.latitude,
    longitude: best.longitude,
  };
}

function getStaticPlaceMatch(rawQuery) {
  const normalized = normalizeForAlias(rawQuery);
  if (!normalized) {
    return null;
  }

  const parts = normalized.split(/\s+/).filter(Boolean);
  const keysToTry = [normalized];
  if (parts.length > 1) {
    keysToTry.push(parts[parts.length - 1]);
    keysToTry.push(parts[0]);
  }

  for (const key of keysToTry) {
    const match = STATIC_PLACE_ALIASES[key];
    if (match) {
      return { ...match };
    }
  }

  for (const [alias, match] of Object.entries(STATIC_PLACE_ALIASES)) {
    if (normalized.includes(alias)) {
      return { ...match };
    }
  }

  return null;
}

async function fetchDuffelFlights({
  baseUrl,
  version,
  token,
  originIata,
  destinationIata,
  departureDate,
  returnDate,
  travellers,
}) {
  const passengers = Array.from({ length: travellers }, () => ({ type: "adult" }));
  const slices = [
    {
      origin: originIata,
      destination: destinationIata,
      departure_date: departureDate,
    },
  ];

  if (returnDate) {
    slices.push({
      origin: destinationIata,
      destination: originIata,
      departure_date: returnDate,
    });
  }

  const payload = {
    data: {
      slices,
      passengers,
      cabin_class: "economy",
    },
  };

  const url = `${baseUrl}/air/offer_requests?return_offers=true&supplier_timeout=15000`;
  const data = await fetchDuffelJson({
    url,
    version,
    token,
    method: "POST",
    body: payload,
  });

  const offers = Array.isArray(data?.data?.offers) ? data.data.offers : [];

  return offers
    .map((offer) => {
      const totalAmount = Number(offer?.total_amount || 0);
      const totalCurrency = String(offer?.total_currency || "USD").toUpperCase();
      if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        return null;
      }

      const totalUsd = convertAmountToUsd(totalAmount, totalCurrency);
      const perTravellerUsd = totalUsd / travellers;

      const firstSlice = Array.isArray(offer?.slices) ? offer.slices[0] : null;
      const segments = Array.isArray(firstSlice?.segments) ? firstSlice.segments : [];
      const firstSegment = segments[0] || null;
      const lastSegment = segments[segments.length - 1] || null;

      const departureAirport = firstSegment?.origin?.iata_code || originIata;
      const arrivalAirport = lastSegment?.destination?.iata_code || destinationIata;
      const stopsCount = Math.max(segments.length - 1, 0);
      const stops = stopsCount === 0 ? "Nonstop" : `${stopsCount} stop${stopsCount > 1 ? "s" : ""}`;

      const airlineName =
        firstSegment?.operating_carrier?.name ||
        firstSegment?.marketing_carrier?.name ||
        offer?.owner?.name ||
        "Duffel Airline";

      const bookingUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(
        `${originIata} to ${destinationIata} ${departureDate}`
      )}`;

      return {
        airline: airlineName,
        departureAirport,
        arrivalAirport,
        stops,
        priceUsd: Math.round(perTravellerUsd),
        bookingUrl,
      };
    })
    .filter(Boolean)
    .slice(0, 6);
}

async function fetchDuffelStays({
  baseUrl,
  version,
  token,
  destination,
  checkInDate,
  checkOutDate,
  travellers,
}) {
  if (!Number.isFinite(destination?.latitude) || !Number.isFinite(destination?.longitude)) {
    return [];
  }

  const rooms = clampInt(Math.ceil(travellers / 2), 1, 4);
  const guests = Array.from({ length: travellers }, () => ({ type: "adult" }));

  const payload = {
    data: {
      check_in_date: checkInDate,
      check_out_date: checkOutDate,
      rooms,
      guests,
      location: {
        radius: 25,
        geographic_coordinates: {
          latitude: destination.latitude,
          longitude: destination.longitude,
        },
      },
      free_cancellation_only: false,
    },
  };

  const url = `${baseUrl}/stays/search`;
  const data = await fetchDuffelJson({
    url,
    version,
    token,
    method: "POST",
    body: payload,
  });

  const results = Array.isArray(data?.data?.results) ? data.data.results : [];
  const nights = Math.max(daysBetween(checkInDate, checkOutDate), 1);

  return results
    .map((result) => {
      const accommodation = result?.accommodation || {};
      const name = accommodation?.name || "Hotel";
      const rating = Number(accommodation?.rating);
      const stars = Number.isFinite(rating) ? clampInt(rating, 1, 5) : 3;

      const totalAmountRaw = Number(result?.cheapest_rate_total_amount || 0);
      const totalCurrency = String(result?.cheapest_rate_total_currency || result?.cheapest_rate_currency || "USD").toUpperCase();
      if (!Number.isFinite(totalAmountRaw) || totalAmountRaw <= 0) {
        return null;
      }

      const totalUsd = convertAmountToUsd(totalAmountRaw, totalCurrency);
      const nightlyUsd = totalUsd / nights;

      const bookingUrl = `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(name)}`;

      return {
        name,
        stars,
        nightlyRateUsd: Math.round(nightlyUsd),
        totalEstimateUsd: Math.round(totalUsd),
        bookingUrl,
        isBookable: true,
      };
    })
    .filter(Boolean)
    .slice(0, 6);
}

function buildLiveOptions(params) {
  const flights = params.flights || [];
  const hotels = params.hotels || [];
  if (!flights.length) {
    return [];
  }

  const maxOptions = Math.min(4, flights.length);

  if (!maxOptions) {
    return [];
  }

  const destinationLabel = String(params.destinationInput || "Destination").trim() || "Destination";
  const country = params.destination?.countryName || countryNameFromCode(params.destination?.countryCode) || "Destination";

  const options = [];
  for (let i = 0; i < maxOptions; i += 1) {
    const flight = flights[i % flights.length];
    const hotel = hotels.length
      ? hotels[i % hotels.length]
      : {
          name: "Live hotel pricing unavailable",
          stars: 0,
          nightlyRateUsd: 0,
          totalEstimateUsd: 0,
          bookingUrl: "",
          isBookable: false,
        };

    const totalCost = Math.round(hotel.totalEstimateUsd + flight.priceUsd * params.travellers);

    options.push({
      city: destinationLabel,
      country,
      weatherQuery: destinationLabel,
      whyVisit: `Live fare + stay pricing fetched for ${destinationLabel}. Option ${i + 1} balances route convenience and stay cost.`,
      flight,
      hotel,
      totalCost,
    });
  }

  return options;
}

async function fetchDuffelJson({ url, version, token, method = "GET", body = null }) {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Duffel-Version": version,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  const data = safeJsonParse(text);

  if (!response.ok) {
    const message = data?.errors?.[0]?.message || data?.error || text.slice(0, 250) || `HTTP ${response.status}`;
    throw new Error(`Duffel error (${response.status}): ${message}`);
  }

  return data || {};
}

function convertAmountToUsd(amount, currencyCode) {
  const code = String(currencyCode || "USD").toUpperCase();
  if (code === "USD") {
    return amount;
  }

  const usdBasedRates = {
    USD: 1,
    BDT: 119,
    JPY: 151,
    EUR: 0.92,
    GBP: 0.78,
    INR: 83,
    CAD: 1.35,
    AUD: 1.52,
    SGD: 1.34,
    AED: 3.67,
    SAR: 3.75,
    QAR: 3.64,
    THB: 35.5,
    MXN: 16.8,
    BRL: 5.0,
  };

  const rate = usdBasedRates[code];
  if (!rate) {
    return amount;
  }

  return amount / rate;
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeForAlias(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.,]/g, " ")
    .replace(/[\/|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countryNameFromCode(code) {
  const normalized = String(code || "").toUpperCase();
  if (!normalized) {
    return "";
  }

  try {
    const displayNames = new Intl.DisplayNames(["en"], { type: "region" });
    return displayNames.of(normalized) || "";
  } catch (error) {
    return normalized;
  }
}

function clampInt(value, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return min;
  }

  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function daysBetween(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 1;
  }

  const diffMs = end.getTime() - start.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const diffDays = Math.ceil(diffMs / dayMs);
  return diffDays > 0 ? diffDays : 1;
}

function sanitizeDetail(detail) {
  return String(detail || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 220);
}

const STATIC_PLACE_ALIASES = {
  bangladesh: {
    iataCode: "DAC",
    cityName: "Dhaka",
    countryCode: "BD",
    countryName: "Bangladesh",
    latitude: 23.8103,
    longitude: 90.4125,
  },
  dhaka: {
    iataCode: "DAC",
    cityName: "Dhaka",
    countryCode: "BD",
    countryName: "Bangladesh",
    latitude: 23.8103,
    longitude: 90.4125,
  },
  japan: {
    iataCode: "HND",
    cityName: "Tokyo",
    countryCode: "JP",
    countryName: "Japan",
    latitude: 35.6762,
    longitude: 139.6503,
  },
  tokyo: {
    iataCode: "HND",
    cityName: "Tokyo",
    countryCode: "JP",
    countryName: "Japan",
    latitude: 35.6762,
    longitude: 139.6503,
  },
  hokkaido: {
    iataCode: "CTS",
    cityName: "Sapporo",
    countryCode: "JP",
    countryName: "Japan",
    latitude: 43.0618,
    longitude: 141.3545,
  },
  usa: {
    iataCode: "JFK",
    cityName: "New York",
    countryCode: "US",
    countryName: "United States",
    latitude: 40.7128,
    longitude: -74.006,
  },
  us: {
    iataCode: "JFK",
    cityName: "New York",
    countryCode: "US",
    countryName: "United States",
    latitude: 40.7128,
    longitude: -74.006,
  },
  "united states": {
    iataCode: "JFK",
    cityName: "New York",
    countryCode: "US",
    countryName: "United States",
    latitude: 40.7128,
    longitude: -74.006,
  },
  america: {
    iataCode: "JFK",
    cityName: "New York",
    countryCode: "US",
    countryName: "United States",
    latitude: 40.7128,
    longitude: -74.006,
  },
  "new york": {
    iataCode: "JFK",
    cityName: "New York",
    countryCode: "US",
    countryName: "United States",
    latitude: 40.7128,
    longitude: -74.006,
  },
  california: {
    iataCode: "LAX",
    cityName: "Los Angeles",
    countryCode: "US",
    countryName: "United States",
    latitude: 34.0522,
    longitude: -118.2437,
  },
  "los angeles": {
    iataCode: "LAX",
    cityName: "Los Angeles",
    countryCode: "US",
    countryName: "United States",
    latitude: 34.0522,
    longitude: -118.2437,
  },
  la: {
    iataCode: "LAX",
    cityName: "Los Angeles",
    countryCode: "US",
    countryName: "United States",
    latitude: 34.0522,
    longitude: -118.2437,
  },
  "san francisco": {
    iataCode: "SFO",
    cityName: "San Francisco",
    countryCode: "US",
    countryName: "United States",
    latitude: 37.7749,
    longitude: -122.4194,
  },
  sfo: {
    iataCode: "SFO",
    cityName: "San Francisco",
    countryCode: "US",
    countryName: "United States",
    latitude: 37.7749,
    longitude: -122.4194,
  },
  india: {
    iataCode: "DEL",
    cityName: "Delhi",
    countryCode: "IN",
    countryName: "India",
    latitude: 28.6139,
    longitude: 77.209,
  },
  delhi: {
    iataCode: "DEL",
    cityName: "Delhi",
    countryCode: "IN",
    countryName: "India",
    latitude: 28.6139,
    longitude: 77.209,
  },
  canada: {
    iataCode: "YYZ",
    cityName: "Toronto",
    countryCode: "CA",
    countryName: "Canada",
    latitude: 43.6532,
    longitude: -79.3832,
  },
  toronto: {
    iataCode: "YYZ",
    cityName: "Toronto",
    countryCode: "CA",
    countryName: "Canada",
    latitude: 43.6532,
    longitude: -79.3832,
  },
  uk: {
    iataCode: "LHR",
    cityName: "London",
    countryCode: "GB",
    countryName: "United Kingdom",
    latitude: 51.5072,
    longitude: -0.1276,
  },
  "united kingdom": {
    iataCode: "LHR",
    cityName: "London",
    countryCode: "GB",
    countryName: "United Kingdom",
    latitude: 51.5072,
    longitude: -0.1276,
  },
  london: {
    iataCode: "LHR",
    cityName: "London",
    countryCode: "GB",
    countryName: "United Kingdom",
    latitude: 51.5072,
    longitude: -0.1276,
  },
};
