export function validateCandle(candle) {
  if (!candle || typeof candle !== "object") {
    return { valid: false, error: "A candle object is required." };
  }

  if (!candle.instrument || !candle.timeframe) {
    return { valid: false, error: "Instrument and timeframe are required." };
  }

  const prices = ["open_price", "high_price", "low_price", "close_price"];
  if (prices.some((key) => !Number.isFinite(candle[key]) || candle[key] <= 0)) {
    return { valid: false, error: "Candle prices must be positive numbers." };
  }

  if (candle.high_price < candle.low_price) {
    return { valid: false, error: "High price cannot be below low price." };
  }

  if (
    candle.high_price < candle.open_price ||
    candle.high_price < candle.close_price ||
    candle.low_price > candle.open_price ||
    candle.low_price > candle.close_price
  ) {
    return { valid: false, error: "Candle price range is invalid." };
  }

  return { valid: true, error: null };
}
