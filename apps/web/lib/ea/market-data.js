
const SUPPORTED_INSTRUMENTS = Object.freeze([
  "EURUSD",
  "GBPUSD",
  "USDJPY",
  "AUDUSD",
  "USDCAD",
]);

const SUPPORTED_TIMEFRAMES = Object.freeze([
  "M1",
  "M5",
  "M15",
  "M30",
  "H1",
  "H4",
  "D1",
]);

const PRICE_FIELDS = Object.freeze([
  "open_price",
  "high_price",
  "low_price",
  "close_price",
]);

export function validateCandle(candle) {
  const errors = [];

  if (
    !candle ||
    typeof candle !== "object" ||
    Array.isArray(candle)
  ) {
    return {
      valid: false,
      errors: ["Invalid candle record."],
    };
  }

  const instrument = String(
    candle.instrument ?? ""
  ).trim().toUpperCase();

  const timeframe = String(
    candle.timeframe ?? ""
  ).trim().toUpperCase();

  if (!SUPPORTED_INSTRUMENTS.includes(instrument)) {
    errors.push("Unsupported instrument.");
  }

  if (!SUPPORTED_TIMEFRAMES.includes(timeframe)) {
    errors.push("Unsupported timeframe.");
  }

  let openTime = null;

  if (
    typeof candle.open_time !== "string" &&
    typeof candle.open_time !== "number" &&
    !(candle.open_time instanceof Date)
  ) {
    errors.push("Invalid candle timestamp.");
  } else {
    const parsedTime = new Date(candle.open_time);

    if (Number.isNaN(parsedTime.getTime())) {
      errors.push("Invalid candle timestamp.");
    } else {
      openTime = parsedTime.toISOString();
    }
  }

  const prices = {};

  for (const field of PRICE_FIELDS) {
    const rawValue = candle[field];

    if (
      rawValue === undefined ||
      rawValue === null ||
      rawValue === ""
    ) {
      errors.push(`Missing ${field}.`);
      continue;
    }

    const value = Number(rawValue);

    if (!Number.isFinite(value) || value <= 0) {
      errors.push(`Invalid ${field}.`);
      continue;
    }

    prices[field] = value;
  }

  const rawVolume = candle.volume ?? 0;
  const volume = Number(rawVolume);

  if (!Number.isFinite(volume)) {
    errors.push("Invalid volume.");
  } else if (volume < 0) {
    errors.push("Volume cannot be negative.");
  }

  const allPricesValid = PRICE_FIELDS.every(
    (field) => Number.isFinite(prices[field])
  );

  if (allPricesValid) {
    const {
      open_price,
      high_price,
      low_price,
      close_price,
    } = prices;

    if (high_price < low_price) {
      errors.push(
        "High price cannot be below low price."
      );
    }

    if (
      high_price <
      Math.max(open_price, close_price)
    ) {
      errors.push("High price is inconsistent.");
    }

    if (
      low_price >
      Math.min(open_price, close_price)
    ) {
      errors.push("Low price is inconsistent.");
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
    };
  }

  return {
    valid: true,
    candle: {
      instrument,
      timeframe,
      open_time: openTime,
      ...prices,
      volume,
      data_source: String(
        candle.data_source ?? "historical"
      ).trim() || "historical",
    },
  };
}

export function validateCandles(candles) {
  if (!Array.isArray(candles)) {
    return {
      valid: false,
      errors: ["Candle data must be an array."],
      candles: [],
    };
  }

  const validatedCandles = [];
  const errors = [];

  candles.forEach((candle, index) => {
    const result = validateCandle(candle);

    if (!result.valid) {
      errors.push({
        index,
        errors: result.errors,
      });
    } else {
      validatedCandles.push(result.candle);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    candles: validatedCandles,
    total: candles.length,
    accepted: validatedCandles.length,
    rejected: errors.length,
  };
}

export function getSupportedInstruments() {
  return [...SUPPORTED_INSTRUMENTS];
}

export function getSupportedTimeframes() {
  return [...SUPPORTED_TIMEFRAMES];
}
