module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const city = String(req.query.city || "").trim();
  if (!city) {
    return res.status(400).json({ error: "Missing city" });
  }

  const weatherKey = process.env.OPENWEATHER_API_KEY;
  if (!weatherKey) {
    return res.status(500).json({ error: "Server missing OPENWEATHER_API_KEY" });
  }

  try {
    const endpoint = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(
      city
    )}&appid=${weatherKey}&units=metric`;

    const response = await fetch(endpoint);
    if (!response.ok) {
      const bodyText = await response.text();
      return res.status(response.status).json({ error: "Weather provider error", detail: bodyText.slice(0, 240) });
    }

    const data = await response.json();
    return res.status(200).json({
      tempC: data?.main?.temp,
      feelsLikeC: data?.main?.feels_like,
      description: data?.weather?.[0]?.description || "Conditions unavailable",
    });
  } catch (error) {
    return res.status(502).json({ error: "Weather proxy failed", detail: error.message });
  }
};
