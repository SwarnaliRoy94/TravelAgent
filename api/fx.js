module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const amount = Number(req.query.amount);
  const from = String(req.query.from || "").toUpperCase();
  const to = String(req.query.to || "").toUpperCase();

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Invalid amount" });
  }
  if (!from || !to) {
    return res.status(400).json({ error: "Missing currency codes" });
  }

  if (from === to) {
    return res.status(200).json({ convertedAmount: amount, rate: 1, provider: "identity" });
  }

  try {
    const primary = await tryFrankfurter(amount, from, to);
    return res.status(200).json(primary);
  } catch (firstError) {
    try {
      const secondary = await tryOpenErApi(amount, from, to);
      return res.status(200).json(secondary);
    } catch (secondError) {
      try {
        const fallback = fallbackConversion(amount, from, to);
        return res.status(200).json({ ...fallback, provider: "static-fallback", fallback: true });
      } catch (fallbackError) {
        return res.status(502).json({
          error: "FX conversion failed",
          detail: firstError.message || secondError.message || fallbackError.message,
        });
      }
    }
  }
};

async function tryFrankfurter(amount, from, to) {
  const url = `https://api.frankfurter.app/latest?amount=${encodeURIComponent(amount)}&from=${encodeURIComponent(
    from
  )}&to=${encodeURIComponent(to)}`;
  const data = await fetchJson(url, 7000);
  const convertedAmount = Number(data?.rates?.[to]);
  if (!Number.isFinite(convertedAmount)) {
    throw new Error("Frankfurter returned invalid rate");
  }

  return {
    convertedAmount,
    rate: convertedAmount / amount,
    provider: "frankfurter",
  };
}

async function tryOpenErApi(amount, from, to) {
  const url = `https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`;
  const data = await fetchJson(url, 7000);
  const rate = Number(data?.rates?.[to]);
  if (!Number.isFinite(rate)) {
    throw new Error("OpenER API returned invalid rate");
  }

  return {
    convertedAmount: amount * rate,
    rate,
    provider: "open.er-api",
  };
}

const USD_BASED_RATES = {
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

function fallbackConversion(amount, from, to) {
  const fromRate = USD_BASED_RATES[from];
  const toRate = USD_BASED_RATES[to];

  if (!fromRate || !toRate) {
    throw new Error("Unsupported currency for static fallback");
  }

  const amountInUsd = amount / fromRate;
  const convertedAmount = amountInUsd * toRate;

  return {
    convertedAmount,
    rate: convertedAmount / amount,
  };
}

async function fetchJson(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json();
  } finally {
    clearTimeout(timeout);
  }
}
