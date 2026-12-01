import { getInstrument, isSupportedTimeframe } from "./config";
import { normalizeCandle } from "./market-data";

/** Creates an adapter boundary; it does not connect to or certify any live provider. */
export function createMarketDataProvider({ name, fetchCandles, symbolMap = {} } = {}) {
  if (typeof name !== "string" || name.trim() === "") throw new Error("A provider name is required.");
  if (typeof fetchCandles !== "function") throw new Error("A provider fetchCandles function is required.");
  if (!symbolMap || typeof symbolMap !== "object" || Array.isArray(symbolMap)) {
    throw new Error("Provider symbolMap must be an object.");
  }
  return Object.freeze({ name, fetchCandles, symbolMap: Object.freeze({ ...symbolMap }) });
}

export async function fetchMarketCandles(provider, request) {
  if (!provider || typeof provider.fetchCandles !== "function") {
    throw new Error("A configured market data provider is required.");
  }
  const { instrument, timeframe } = request ?? {};
  if (!getInstrument(instrument)) throw new Error(`Unsupported instrument symbol: ${String(instrument)}.`);
  if (!isSupportedTimeframe(timeframe)) throw new Error(`Unsupported timeframe: ${String(timeframe)}.`);

  const rawCandles = await provider.fetchCandles({ ...request });
  if (!Array.isArray(rawCandles)) throw new Error("Market data provider must return an array of candles.");

  return rawCandles.map((raw, index) => {
    const result = normalizeCandle(raw, {
      symbolMap: provider.symbolMap,
      instrument,
      timeframe,
    });
    if (!result.valid) throw new Error(`Invalid provider candle at index ${index}: ${result.error}`);
    return result.candle;
  });
}
