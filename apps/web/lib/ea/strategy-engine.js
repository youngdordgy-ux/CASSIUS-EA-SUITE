
function calculateSMA(values, period) {
  if (!Array.isArray(values) || values.length < period) {
    return null;
  }

  const recentValues = values.slice(-period);

  const total = recentValues.reduce(
    (sum, value) => sum + value,
    0
  );

  return total / period;
}

export function evaluateStrategy(candles, settings = {}) {
  const fastPeriod = settings.fastPeriod ?? 10;
  const slowPeriod = settings.slowPeriod ?? 30;

  if (
    !Number.isInteger(fastPeriod) ||
    !Number.isInteger(slowPeriod) ||
    fastPeriod < 2 ||
    slowPeriod <= fastPeriod
  ) {
    throw new Error("Invalid moving average settings.");
  }

  if (!Array.isArray(candles)) {
    throw new Error("Candles must be an array.");
  }

  const prices = candles.map((candle) =>
    Number(candle?.close_price)
  );

  if (prices.some((price) => !Number.isFinite(price))) {
    throw new Error("Invalid candle closing prices.");
  }

  if (prices.length < slowPeriod + 1) {
    return {
      signal: "HOLD",
      reason: "Not enough historical candles.",
      fastAverage: null,
      slowAverage: null,
      strategy: "SMA_CROSSOVER",
      evaluatedCandles: prices.length,
    };
  }

  const previousPrices = prices.slice(0, -1);

  const previousFast = calculateSMA(
    previousPrices,
    fastPeriod
  );

  const previousSlow = calculateSMA(
    previousPrices,
    slowPeriod
  );

  const currentFast = calculateSMA(
    prices,
    fastPeriod
  );

  const currentSlow = calculateSMA(
    prices,
    slowPeriod
  );

  let signal = "HOLD";
  let reason = "No moving average crossover detected.";

  if (
    previousFast <= previousSlow &&
    currentFast > currentSlow
  ) {
    signal = "BUY";
    reason = "Fast average crossed above slow average.";
  } else if (
    previousFast >= previousSlow &&
    currentFast < currentSlow
  ) {
    signal = "SELL";
    reason = "Fast average crossed below slow average.";
  }

  return {
    signal,
    reason,
    fastAverage: currentFast,
    slowAverage: currentSlow,
    strategy: "SMA_CROSSOVER",
    evaluatedCandles: prices.length,
  };
}
