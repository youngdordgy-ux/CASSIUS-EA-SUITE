import { getInstrument, isSupportedTimeframe } from "./config";

const invalid = (error) => ({ valid: false, error });

export function validateCandle(candle) {
  if (!candle || typeof candle !== "object" || Array.isArray(candle)) {
    return invalid("A candle object is required.");
  }

  const instrument = getInstrument(candle.instrument);
  if (!instrument || !instrument.supported) {
    return invalid(`Unsupported instrument symbol: ${String(candle.instrument)}.`);
  }
  if (candle.assetClass !== undefined && candle.assetClass !== instrument.assetClass) {
    return invalid(`Asset class does not match instrument ${instrument.symbol}.`);
  }
  if (!isSupportedTimeframe(candle.timeframe)) {
    return invalid(`Unsupported timeframe: ${String(candle.timeframe)}.`);
  }

  const priceFields = ["open_price", "high_price", "low_price", "close_price"];
  for (const field of priceFields) {
    if (!Number.isFinite(candle[field]) || candle[field] <= 0) {
      return invalid(`${field} must be a finite positive number.`);
    }
  }

  if (candle.high_price < candle.low_price) {
    return invalid("High price cannot be below low price.");
  }
  if (candle.high_price < candle.open_price || candle.high_price < candle.close_price ||
      candle.low_price > candle.open_price || candle.low_price > candle.close_price) {
    return invalid("Candle price range is invalid.");
  }

  for (const field of ["open_time", "timestamp", "time"]) {
    if (Object.hasOwn(candle, field)) {
      const value = candle[field];
      const validTimestamp = value instanceof Date
        ? Number.isFinite(value.getTime())
        : typeof value === "number"
          ? Number.isFinite(value)
          : typeof value === "string" && value.trim() !== "" && Number.isFinite(Date.parse(value));
      if (!validTimestamp) return invalid(`${field} must be a valid timestamp when supplied.`);
    }
  }

  if (Object.hasOwn(candle, "volume") && (!Number.isFinite(candle.volume) || candle.volume < 0)) {
    return invalid("Volume must be a finite non-negative number when supplied.");
  }

  return { valid: true, error: null };
}

/** Maps provider field names and explicitly mapped provider symbols to the internal candle shape. */
export function normalizeCandle(rawCandle, { symbolMap = {}, instrument, timeframe } = {}) {
  if (!rawCandle || typeof rawCandle !== "object" || Array.isArray(rawCandle)) {
    return invalid("Provider candle must be an object.");
  }

  const providerSymbol = rawCandle.instrument ?? rawCandle.symbol;
  const canonicalInstrument = instrument ?? symbolMap[providerSymbol] ?? providerSymbol;
  const candle = {
    instrument: canonicalInstrument,
    timeframe: timeframe ?? rawCandle.timeframe,
    open_price: rawCandle.open_price ?? rawCandle.open,
    high_price: rawCandle.high_price ?? rawCandle.high,
    low_price: rawCandle.low_price ?? rawCandle.low,
    close_price: rawCandle.close_price ?? rawCandle.close,
  };

  const timestamp = rawCandle.open_time ?? rawCandle.timestamp ?? rawCandle.time;
  if (timestamp !== undefined) candle.open_time = timestamp;
  if (Object.hasOwn(rawCandle, "volume")) candle.volume = rawCandle.volume;
  if (rawCandle.assetClass !== undefined) candle.assetClass = rawCandle.assetClass;

  const result = validateCandle(candle);
  return result.valid ? { valid: true, candle, error: null } : { ...result, candle: null };
}
