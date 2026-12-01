export function evaluateStrategy(candles) {
  if (!Array.isArray(candles) || candles.length < 2) {
    return { signal: "HOLD", reason: "Insufficient candle data." };
  }

  const previous = candles[candles.length - 2].close_price;
  const latest = candles[candles.length - 1].close_price;

  if (!Number.isFinite(previous) || !Number.isFinite(latest)) {
    return { signal: "HOLD", reason: "Invalid candle prices." };
  }

  if (latest > previous) return { signal: "BUY", reason: "Latest close is above the previous close." };
  if (latest < previous) return { signal: "SELL", reason: "Latest close is below the previous close." };
  return { signal: "HOLD", reason: "Latest close is unchanged." };
}
