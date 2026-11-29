
const SUPPORTED_INSTRUMENTS = [
  "EURUSD",
  "GBPUSD",
  "USDJPY",
  "AUDUSD",
  "USDCAD",
];

const SUPPORTED_TIMEFRAMES = [
  "M1",
  "M5",
  "M15",
  "M30",
  "H1",
  "H4",
  "D1",
];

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
    candle.instrument || ""
  ).toUpperCase();

  const timeframe = String(
    candle.timeframe || ""
  ).toUpperCase();

  if (!SUPPORTED_INSTRUMENTS.includes(instrument)) {
    errors.push("Unsupported instrument.");
  }

  if (!SUPPORTED_TIMEFRAMES.includes(timeframe)) {
    errors.push("Unsupported timeframe.");
  }

  const openTime = new Date(candle.open_time);

  if (
    !candle.open_time ||
    Number.isNaN(openTime.getTime())
  ) {
    errors.push("Invalid candle timestamp.");
  }

  const priceFields = [
    "open_price",
    "high_price",
    "low_price",
    "close_price",
  ];

  const prices = {};

  for (const field of priceFields) {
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

  const volume = Number(candle.volume ?? 0);

  if (!Number.isFinite(volume) || volume < 0) {
    errors.push("Invalid volume.");
  }

  if (
    priceFields.every((field) =>
      Number.isFinite(prices[field])
    )
  ) {
    if (prices.high_price < prices.low_price) {
      errors.push(
        "High price cannot be below low price."
      );
    }

    if (
      prices.high_price <
      Math.max(
        prices.open_price,
        prices.close_price
      )
    ) {
      errors.push("High price is inconsistent.");
    }

    if (
      prices.low_price >
      Math.min(
        prices.open_price,
        prices.close_price
      )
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
      open_time: openTime.toISOString(),
      ...prices,
      volume,
      data_source: String(
        candle.data_source || "historical"
      ),
    },
  };
}
