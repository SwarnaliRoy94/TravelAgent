const { useEffect, useMemo, useState } = React;

const INITIAL_FORM = {
  travellers: 0,
  from: "",
  to: "",
  startDate: "",
  endDate: "",
  budget: 0,
};

const DEFAULT_CURRENCY = {
  countryName: "United States",
  currencyCode: "USD",
  currencySymbol: "$",
};

const COUNTRY_CURRENCY_MAP = {
  bangladesh: {
    countryName: "Bangladesh",
    currencyCode: "BDT",
    currencySymbol: "Tk",
  },
  japan: { countryName: "Japan", currencyCode: "JPY", currencySymbol: "JPY" },
  usa: {
    countryName: "United States",
    currencyCode: "USD",
    currencySymbol: "$",
  },
  us: {
    countryName: "United States",
    currencyCode: "USD",
    currencySymbol: "$",
  },
  "united states": {
    countryName: "United States",
    currencyCode: "USD",
    currencySymbol: "$",
  },
  america: {
    countryName: "United States",
    currencyCode: "USD",
    currencySymbol: "$",
  },
  india: { countryName: "India", currencyCode: "INR", currencySymbol: "Rs" },
  canada: { countryName: "Canada", currencyCode: "CAD", currencySymbol: "C$" },
  australia: {
    countryName: "Australia",
    currencyCode: "AUD",
    currencySymbol: "A$",
  },
  singapore: {
    countryName: "Singapore",
    currencyCode: "SGD",
    currencySymbol: "S$",
  },
  "united kingdom": {
    countryName: "United Kingdom",
    currencyCode: "GBP",
    currencySymbol: "GBP",
  },
  uk: {
    countryName: "United Kingdom",
    currencyCode: "GBP",
    currencySymbol: "GBP",
  },
  england: {
    countryName: "United Kingdom",
    currencyCode: "GBP",
    currencySymbol: "GBP",
  },
  germany: {
    countryName: "Germany",
    currencyCode: "EUR",
    currencySymbol: "EUR",
  },
  france: { countryName: "France", currencyCode: "EUR", currencySymbol: "EUR" },
  italy: { countryName: "Italy", currencyCode: "EUR", currencySymbol: "EUR" },
  spain: { countryName: "Spain", currencyCode: "EUR", currencySymbol: "EUR" },
  portugal: {
    countryName: "Portugal",
    currencyCode: "EUR",
    currencySymbol: "EUR",
  },
  "united arab emirates": {
    countryName: "United Arab Emirates",
    currencyCode: "AED",
    currencySymbol: "AED",
  },
  uae: {
    countryName: "United Arab Emirates",
    currencyCode: "AED",
    currencySymbol: "AED",
  },
  qatar: { countryName: "Qatar", currencyCode: "QAR", currencySymbol: "QAR" },
  "saudi arabia": {
    countryName: "Saudi Arabia",
    currencyCode: "SAR",
    currencySymbol: "SAR",
  },
  thailand: {
    countryName: "Thailand",
    currencyCode: "THB",
    currencySymbol: "THB",
  },
  mexico: { countryName: "Mexico", currencyCode: "MXN", currencySymbol: "MXN" },
  brazil: { countryName: "Brazil", currencyCode: "BRL", currencySymbol: "BRL" },
};

const CITY_TO_COUNTRY_ALIASES = {
  dhaka: "bangladesh",
  chittagong: "bangladesh",
  tokyo: "japan",
  hokkaido: "japan",
  osaka: "japan",
  kyoto: "japan",
  "new york": "usa",
  california: "usa",
  seattle: "usa",
  chicago: "usa",
  dallas: "usa",
  london: "uk",
  manchester: "uk",
  toronto: "canada",
  vancouver: "canada",
  sydney: "australia",
  melbourne: "australia",
  delhi: "india",
  mumbai: "india",
  bangalore: "india",
  lisbon: "portugal",
  barcelona: "spain",
  paris: "france",
  berlin: "germany",
  dubai: "uae",
  bangkok: "thailand",
};

function App() {
  const [step, setStep] = useState("welcome");
  const [form, setForm] = useState(INITIAL_FORM);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState([]);
  const [budgetConversion, setBudgetConversion] = useState({
    status: "idle",
    fromCode: "USD",
    toCode: "USD",
    convertedAmount: 0,
    rate: 1,
    errorMessage: "",
  });

  const tripDuration = useMemo(
    () => getTripDuration(form.startDate, form.endDate),
    [form.startDate, form.endDate]
  );
  const currencyContext = useMemo(
    () => getCurrencyContext(form.from, form.to),
    [form.from, form.to]
  );

  useEffect(() => {
    let isCancelled = false;

    async function updateBudgetConversion() {
      const amount = Number(form.budget);
      const fromCode = currencyContext.from.currencyCode;
      const toCode = currencyContext.to.currencyCode;

      if (!Number.isFinite(amount) || amount <= 0) {
        setBudgetConversion({
          status: "idle",
          fromCode,
          toCode,
          convertedAmount: 0,
          rate: 1,
          errorMessage: "",
        });
        return;
      }

      if (fromCode === toCode) {
        setBudgetConversion({
          status: "same",
          fromCode,
          toCode,
          convertedAmount: amount,
          rate: 1,
          errorMessage: "",
        });
        return;
      }

      setBudgetConversion({
        status: "loading",
        fromCode,
        toCode,
        convertedAmount: 0,
        rate: 0,
        errorMessage: "",
      });

      try {
        const converted = await convertCurrency(amount, fromCode, toCode);
        if (isCancelled) {
          return;
        }

        setBudgetConversion({
          status: "ok",
          fromCode,
          toCode,
          convertedAmount: converted.convertedAmount,
          rate: converted.rate,
          errorMessage: "",
        });
      } catch (conversionError) {
        if (isCancelled) {
          return;
        }

        setBudgetConversion({
          status: "error",
          fromCode,
          toCode,
          convertedAmount: 0,
          rate: 0,
          errorMessage:
            "Live FX conversion unavailable. Check internet or try again.",
        });
      }
    }

    updateBudgetConversion();

    return () => {
      isCancelled = true;
    };
  }, [
    form.budget,
    currencyContext.from.currencyCode,
    currencyContext.to.currencyCode,
  ]);

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({
      ...prev,
      [name]:
        name === "travellers" || name === "budget" ? Number(value) : value,
    }));
  };

  const resetFlow = () => {
    setError("");
    setResults([]);
    setStep("welcome");
  };

  const onPlanTrip = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.from || !form.to || !form.startDate || !form.endDate) {
      setError("Please fill in all fields before planning your trip.");
      return;
    }

    if (!Number.isFinite(form.travellers) || form.travellers <= 0) {
      setError("Please enter a valid number of travellers.");
      return;
    }

    if (!Number.isFinite(form.budget) || form.budget <= 0) {
      setError("Please enter a valid budget amount.");
      return;
    }

    if (new Date(form.startDate) > new Date(form.endDate)) {
      setError("Travel start date must be before the end date.");
      return;
    }

    let budgetUsd = Number(form.budget);
    if (currencyContext.from.currencyCode !== "USD") {
      try {
        const converted = await convertCurrency(
          form.budget,
          currencyContext.from.currencyCode,
          "USD"
        );
        budgetUsd = converted.convertedAmount;
      } catch (conversionError) {
        console.warn(
          "Falling back to entered budget as USD due to conversion error:",
          conversionError
        );
      }
    }

    const planningForm = {
      ...form,
      budgetUsd,
      originCurrency: currencyContext.from,
      destinationCurrency: currencyContext.to,
    };

    setIsLoading(true);
    try {
      const aiOptions = await getTripOptions(planningForm);
      const weatherEnrichedOptions = await Promise.all(
        aiOptions.map(async (option) => {
          const weather = await getWeatherForCity(
            option.weatherQuery || option.city
          );
          return { ...option, weather };
        })
      );
      setResults(weatherEnrichedOptions);
      setForm(planningForm);
      setStep("results");
    } catch (planningError) {
      setError(
        planningError.message ||
          "Something went wrong while planning your trip."
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="app-shell">
      {step === "welcome" ? (
        <WelcomeScreen onBegin={() => setStep("form")} />
      ) : null}

      {step === "form" ? (
        <FormScreen
          form={form}
          tripDuration={tripDuration}
          error={error}
          isLoading={isLoading}
          currencyContext={currencyContext}
          budgetConversion={budgetConversion}
          onChange={handleFormChange}
          onSubmit={onPlanTrip}
          onBack={resetFlow}
        />
      ) : null}

      {step === "results" ? (
        <ResultsScreen
          form={form}
          results={results}
          onStartOver={resetFlow}
          onEdit={() => setStep("form")}
          planningBudgetUsd={getPlanningBudgetUsd(form)}
        />
      ) : null}
    </div>
  );
}

function WelcomeScreen({ onBegin }) {
  return (
    <section className="screen welcome-screen">
      <div className="logo-wrap">
        <div className="logo-mark">✈️</div>
        <h1>TripTailor</h1>
        <p>Your AI travel sidekick for fast trip planning.</p>
      </div>
      <button className="cta-btn" onClick={onBegin}>
        Let&apos;s Begin
      </button>
      <p className="subtle-note">
        Enter details, plan your options, and book a flight to your next
        destination
      </p>
    </section>
  );
}

function FormScreen({
  form,
  tripDuration,
  error,
  isLoading,
  currencyContext,
  budgetConversion,
  onChange,
  onSubmit,
  onBack,
}) {
  return (
    <section className="screen form-screen">
      <h2>Tell us about your trip</h2>
      <form onSubmit={onSubmit}>
        <fieldset disabled={isLoading} className="form-fields">
          <label>
            Number of travellers
            <input
              className="no-spinner"
              min="0"
              max="12"
              type="number"
              name="travellers"
              value={form.travellers}
              onChange={onChange}
              required
            />
          </label>

          <label>
            Flying from
            <input
              type="text"
              name="from"
              value={form.from}
              onChange={onChange}
              placeholder="Enter your current country/city"
              required
            />
          </label>

          <label>
            Flying to
            <input
              type="text"
              name="to"
              value={form.to}
              onChange={onChange}
              placeholder="Enter your destination"
              required
            />
          </label>

          <div className="date-grid">
            <label>
              Travel starting date
              <input
                type="date"
                name="startDate"
                value={form.startDate}
                onChange={onChange}
                required
              />
            </label>

            <label>
              Travel ending date
              <input
                type="date"
                name="endDate"
                value={form.endDate}
                onChange={onChange}
                required
              />
            </label>
          </div>

          <label>
            Budget ({currencyContext.from.currencyCode})
            <input
              min="0"
              step="50"
              type="number"
              name="budget"
              value={form.budget}
              onChange={onChange}
              required
            />
          </label>
        </fieldset>

        <p className="conversion-line">
          {renderBudgetConversionText(
            form.budget,
            currencyContext,
            budgetConversion
          )}
        </p>
        <p className="trip-length">
          Trip length:{" "}
          {tripDuration > 0 ? `${tripDuration} days` : "Select valid dates"}
        </p>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-actions">
          <button
            type="button"
            className="ghost-btn"
            onClick={onBack}
            disabled={isLoading}
          >
            Back
          </button>
          <button type="submit" className="cta-btn" disabled={isLoading}>
            {isLoading ? "Planning..." : "plan my trip!"}
          </button>
        </div>
      </form>
    </section>
  );
}

function ResultsScreen({
  form,
  results,
  onStartOver,
  onEdit,
  planningBudgetUsd,
}) {
  const originCurrencyCode = form.originCurrency?.currencyCode || "USD";

  return (
    <section className="screen results-screen">
      <div className="results-header">
        <h2>Your trip options</h2>
        <p>
          {form.travellers} traveller(s) • {formatDate(form.startDate)} to{" "}
          {formatDate(form.endDate)} • Budget{" "}
          {formatCurrency(form.budget, originCurrencyCode)} (~
          {formatCurrency(planningBudgetUsd, "USD")})
        </p>
      </div>

      <div className="results-list">
        {results.map((option, idx) => (
          <article key={`${option.city}-${idx}`} className="result-card">
            <div className="result-top">
              <h3>
                {option.city}, {option.country}
              </h3>
              <span
                className={
                  option.totalCost <= planningBudgetUsd
                    ? "budget-pill in"
                    : "budget-pill out"
                }
              >
                {option.totalCost <= planningBudgetUsd
                  ? "Within budget"
                  : "Over budget"}
              </span>
            </div>

            <p>{option.whyVisit}</p>

            <div className="weather-chip">
              <strong>Weather:</strong> {renderWeather(option.weather)}
            </div>

            <div className="card-grid">
              <div>
                <h4>Flight</h4>
                <p>{option.flight.airline}</p>
                <p>
                  {option.flight.departureAirport} →{" "}
                  {option.flight.arrivalAirport}
                </p>
                <p>{option.flight.stops}</p>
                <p>
                  {formatCurrency(option.flight.priceUsd, "USD")} per traveller
                </p>
                <a
                  className="mini-cta"
                  href={option.flight.bookingUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  book
                </a>
              </div>
              <div>
                <h4>Hotel</h4>
                <p>{option.hotel.name}</p>
                <p>
                  {option.hotel.stars > 0 ? `${option.hotel.stars}★` : "N/A"}
                </p>
                <p>
                  {formatCurrency(option.hotel.nightlyRateUsd, "USD")} per night
                </p>
                <p>
                  {formatCurrency(option.hotel.totalEstimateUsd, "USD")} total
                  stay
                </p>
                {option.hotel.isBookable ? (
                  <a
                    className="mini-cta"
                    href={option.hotel.bookingUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    book
                  </a>
                ) : (
                  <button
                    className="mini-cta disabled"
                    type="button"
                    disabled
                    title="Live hotel booking unavailable"
                  >
                    book
                  </button>
                )}
              </div>
            </div>

            <p className="total">
              Estimated total: {formatCurrency(option.totalCost, "USD")}
            </p>
          </article>
        ))}
      </div>

      <p className="subtle-note">
        Flight/hotel options are AI suggestions for prototyping and may not
        represent live inventory or final pricing.
      </p>

      <div className="form-actions">
        <button className="ghost-btn" onClick={onEdit}>
          Edit inputs
        </button>
        <button className="ghost-btn" onClick={onStartOver}>
          Start over
        </button>
      </div>
    </section>
  );
}

function renderBudgetConversionText(amount, currencyContext, conversion) {
  const budgetAmount = Number(amount);
  if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
    return "Enter a budget amount to see conversion.";
  }

  const fromCode = currencyContext.from.currencyCode;
  const toCode = currencyContext.to.currencyCode;

  if (fromCode === toCode) {
    return `Budget stays in ${fromCode} because both locations resolve to the same currency.`;
  }

  if (conversion.status === "loading") {
    return `Converting ${formatCurrency(
      budgetAmount,
      fromCode
    )} from ${fromCode} to ${toCode}...`;
  }

  if (conversion.status === "ok") {
    return `${formatCurrency(budgetAmount, fromCode)} ≈ ${formatCurrency(
      conversion.convertedAmount,
      toCode
    )} (${fromCode} to ${toCode} live rate)`;
  }

  if (conversion.status === "error") {
    return conversion.errorMessage;
  }

  return `Budget input is in ${fromCode}. Destination conversion will be shown as ${toCode}.`;
}

function renderWeather(weather) {
  if (!weather || weather.status !== "ok") {
    return weather?.message || "Weather unavailable right now.";
  }

  if (!Number.isFinite(weather.tempC) || !Number.isFinite(weather.feelsLikeC)) {
    return "Weather available, but temperature details are incomplete.";
  }

  return `${weather.description}, ${Math.round(
    weather.tempC
  )}°C (feels like ${Math.round(weather.feelsLikeC)}°C)`;
}

function getTripDuration(startDate, endDate) {
  if (!startDate || !endDate) {
    return 0;
  }

  const start = new Date(startDate);
  const end = new Date(endDate);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end
  ) {
    return 0;
  }

  const diffMs = end.getTime() - start.getTime();
  return Math.ceil(diffMs / 86400000) + 1;
}

function formatDate(dateString) {
  if (!dateString) {
    return "";
  }

  return new Date(dateString).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatCurrency(amount, currencyCode) {
  const numberAmount = Number(amount);
  if (!Number.isFinite(numberAmount)) {
    return `${currencyCode} --`;
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 0,
    }).format(numberAmount);
  } catch (error) {
    return `${currencyCode} ${Math.round(numberAmount)}`;
  }
}

function getPlanningBudgetUsd(form) {
  return safeNumber(form.budgetUsd, safeNumber(form.budget, 0));
}

function sanitizeTripOptions(options, form) {
  const nights = Math.max(getTripDuration(form.startDate, form.endDate) - 1, 1);
  const budgetUsd = getPlanningBudgetUsd(form);
  const destinationLabel = formatDestinationLabel(form.to);
  const destinationDetails = getLocationDetails(form.to);
  const destinationCountry =
    destinationDetails.countryName &&
    destinationDetails.countryName !== "Unknown"
      ? destinationDetails.countryName
      : "Destination";
  const weatherQuery = buildWeatherQuery(form.to);

  return options.slice(0, 4).map((item) => {
    const flightPrice = safeNumber(
      item.flight?.priceUsd,
      250 + Math.floor(budgetUsd / 6)
    );
    const hotelNightly = safeNumber(item.hotel?.nightlyRateUsd, 120);
    const hotelTotal = safeNumber(
      item.hotel?.totalEstimateUsd,
      hotelNightly * nights
    );

    const fallbackFlightUrl = `https://www.google.com/travel/flights?q=${encodeURIComponent(
      `${form.from} to ${destinationLabel}`
    )}`;
    const fallbackHotelUrl = `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(
      destinationLabel
    )}`;

    const totalCost = Math.round(hotelTotal + flightPrice * form.travellers);

    return {
      city: destinationLabel,
      country: destinationCountry,
      weatherQuery,
      whyVisit:
        item.whyVisit ||
        "A balanced option with sightseeing, food, and good overall value.",
      flight: {
        airline: item.flight?.airline || "Major carrier",
        departureAirport: item.flight?.departureAirport || form.from,
        arrivalAirport: destinationLabel,
        stops: item.flight?.stops || "1 stop",
        priceUsd: Math.round(flightPrice),
        bookingUrl: normalizeUrl(item.flight?.bookingUrl) || fallbackFlightUrl,
      },
      hotel: {
        name: item.hotel?.name || `${destinationLabel} Central Stay`,
        stars: clamp(safeNumber(item.hotel?.stars, 4), 0, 5),
        nightlyRateUsd: Math.round(hotelNightly),
        totalEstimateUsd: Math.round(hotelTotal),
        bookingUrl: normalizeUrl(item.hotel?.bookingUrl) || fallbackHotelUrl,
        isBookable:
          typeof item.hotel?.isBookable === "boolean"
            ? item.hotel.isBookable
            : Math.round(hotelTotal) > 0 &&
              !String(item.hotel?.name || "")
                .toLowerCase()
                .includes("unavailable"),
      },
      totalCost,
    };
  });
}

function normalizeUrl(url) {
  if (!url || typeof url !== "string") {
    return "";
  }

  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  return "";
}

function safeNumber(value, fallback) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : fallback;
}

function clamp(numberValue, min, max) {
  return Math.max(min, Math.min(max, numberValue));
}

function formatDestinationLabel(destinationInput) {
  const value = (destinationInput || "").trim();
  return value || "Destination";
}

function buildWeatherQuery(destinationInput) {
  const value = (destinationInput || "").trim();
  if (!value) {
    return "";
  }

  const slashParts = value
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);
  if (slashParts.length >= 2) {
    return `${slashParts[slashParts.length - 1]}, ${slashParts[0]}`;
  }

  const commaParts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (commaParts.length >= 2) {
    return `${commaParts[0]}, ${commaParts[1]}`;
  }

  return value;
}

function getCurrencyContext(fromLocation, toLocation) {
  const fromDetails = getLocationDetails(fromLocation);
  const toDetails = getLocationDetails(toLocation);

  return {
    from: fromDetails,
    to: toDetails,
  };
}

function getLocationDetails(locationInput) {
  const normalized = normalizeLocation(locationInput);
  if (!normalized) {
    return {
      countryName: "Unknown",
      currencyCode: DEFAULT_CURRENCY.currencyCode,
      currencySymbol: DEFAULT_CURRENCY.currencySymbol,
    };
  }

  for (const countryKey of Object.keys(COUNTRY_CURRENCY_MAP)) {
    if (containsPhrase(normalized, countryKey)) {
      return COUNTRY_CURRENCY_MAP[countryKey];
    }
  }

  for (const alias of Object.keys(CITY_TO_COUNTRY_ALIASES)) {
    if (containsPhrase(normalized, alias)) {
      const countryKey = CITY_TO_COUNTRY_ALIASES[alias];
      return COUNTRY_CURRENCY_MAP[countryKey] || DEFAULT_CURRENCY;
    }
  }

  return {
    countryName: "Unknown",
    currencyCode: DEFAULT_CURRENCY.currencyCode,
    currencySymbol: DEFAULT_CURRENCY.currencySymbol,
  };
}

function normalizeLocation(locationInput) {
  return String(locationInput || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[.,]/g, "")
    .replace(/[\/|-]/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function containsPhrase(normalizedText, phrase) {
  const escaped = escapeRegex(phrase.toLowerCase());
  const regex = new RegExp(`\\b${escaped}\\b`, "i");
  return regex.test(normalizedText);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function convertCurrency(amount, fromCurrency, toCurrency) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Amount must be a positive number.");
  }

  if (fromCurrency === toCurrency) {
    return { convertedAmount: numericAmount, rate: 1 };
  }

  const endpoint = `/api/fx?amount=${encodeURIComponent(
    numericAmount
  )}&from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(
    toCurrency
  )}`;

  try {
    const data = await fetchJson(endpoint);
    const convertedAmount = Number(data?.convertedAmount);
    if (!Number.isFinite(convertedAmount)) {
      throw new Error("FX proxy did not return a valid conversion.");
    }

    return {
      convertedAmount,
      rate: Number(data?.rate) || convertedAmount / numericAmount,
    };
  } catch (proxyError) {
    try {
      const frankfurterData = await fetchJson(
        `https://api.frankfurter.app/latest?amount=${encodeURIComponent(
          numericAmount
        )}&from=${encodeURIComponent(fromCurrency)}&to=${encodeURIComponent(
          toCurrency
        )}`
      );
      const frankfurterAmount = Number(frankfurterData?.rates?.[toCurrency]);
      if (Number.isFinite(frankfurterAmount)) {
        return {
          convertedAmount: frankfurterAmount,
          rate: frankfurterAmount / numericAmount,
        };
      }
    } catch (frankfurterError) {
      // Continue to next fallback.
    }

    try {
      const openErData = await fetchJson(
        `https://open.er-api.com/v6/latest/${encodeURIComponent(fromCurrency)}`
      );
      const openErRate = Number(openErData?.rates?.[toCurrency]);
      if (Number.isFinite(openErRate)) {
        return {
          convertedAmount: numericAmount * openErRate,
          rate: openErRate,
        };
      }
    } catch (openErError) {
      // Continue to static fallback.
    }

    const staticFallback = fallbackCurrencyConversion(
      numericAmount,
      fromCurrency,
      toCurrency
    );
    if (!staticFallback) {
      throw proxyError;
    }

    return staticFallback;
  }
}

async function getTripOptions(form) {
  const data = await fetchJson("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ form }),
  });
  if (!Array.isArray(data?.options) || data.options.length === 0) {
    throw new Error("Live planner returned no options.");
  }

  return sanitizeTripOptions(data.options, form);
}

async function getWeatherForCity(city) {
  if (!city) {
    return {
      status: "missing_city",
      message: "No destination found for weather lookup.",
    };
  }

  try {
    const endpoint = `/api/weather?city=${encodeURIComponent(city)}`;
    const data = await fetchJson(endpoint);
    return {
      status: "ok",
      tempC: Number(data?.tempC),
      feelsLikeC: Number(data?.feelsLikeC),
      description: data?.description || "Conditions unavailable",
    };
  } catch (error) {
    return {
      status: "error",
      message: "Weather unavailable right now.",
    };
  }
}

async function fetchJson(url, init) {
  const response = await fetch(url, init);
  const text = await response.text();
  const data = safeJsonParse(text);

  if (!response.ok) {
    const serverError = data?.error || "";
    const rawDetail = data?.detail;
    const serverDetail =
      typeof rawDetail === "string"
        ? rawDetail
        : rawDetail && typeof rawDetail === "object"
        ? JSON.stringify(rawDetail)
        : "";
    const message = [serverError, serverDetail].filter(Boolean).join(" - ");
    throw new Error(message || `HTTP ${response.status} for ${url}`);
  }
  return data ?? {};
}

function safeJsonParse(textValue) {
  try {
    return JSON.parse(textValue);
  } catch (error) {
    return null;
  }
}

function fallbackCurrencyConversion(amount, fromCurrency, toCurrency) {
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

  const fromRate = usdBasedRates[fromCurrency];
  const toRate = usdBasedRates[toCurrency];
  if (!fromRate || !toRate) {
    return null;
  }

  const amountInUsd = amount / fromRate;
  const convertedAmount = amountInUsd * toRate;
  return { convertedAmount, rate: convertedAmount / amount };
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
