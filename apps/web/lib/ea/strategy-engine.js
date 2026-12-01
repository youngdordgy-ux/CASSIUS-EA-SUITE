import { validateCandle } from "./market-data";

const hold = (reason, instrument, timeframe) => ({
  signal: "HOLD",
  researchSignal: "NEUTRAL",
  reason,
  instrument: instrument ?? null,
  timeframe: timeframe ?? null,
});

/** Produces research signals only; it does not place or guarantee trades. */
export function evaluateStrategy(candles, { instrument, timeframe } = {}) {
  if (!Array.isArray(candles) || candles.length < 2) {
    return hold("Insufficient candle data.", instrument, timeframe);
  }

  const first = candles[0];
  const resolvedInstrument = instrument ?? first?.instrument;
  const resolvedTimeframe = timeframe ?? first?.timeframe;
  for (const candle of candles) {
    const validation = validateCandle(candle);
    if (!validation.valid) return hold(`Invalid candle: ${validation.error}`, resolvedInstrument, resolvedTimeframe);
    if (candle.instrument !== resolvedInstrument || candle.timeframe !== resolvedTimeframe) {
      return hold("Strategy candles must use one instrument and timeframe.", resolvedInstrument, resolvedTimeframe);
    }
  }

  const previous = candles[candles.length - 2].close_price;
  const latest = candles[candles.length - 1].close_price;
  if (latest > previous) {
    return { signal: "BUY", researchSignal: "LONG", reason: "Latest close is above the previous close.", instrument: resolvedInstrument, timeframe: resolvedTimeframe };
  }
  if (latest < previous) {
    return { signal: "SELL", researchSignal: "SHORT", reason: "Latest close is below the previous close.", instrument: resolvedInstrument, timeframe: resolvedTimeframe };
  }
  return hold("Latest close is unchanged.", resolvedInstrument, resolvedTimeframe);
}
