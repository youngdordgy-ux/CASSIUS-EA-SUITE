import { describe, expect, it } from "vitest";
import { normalizeCandle, validateCandle } from "./market-data";

const validCandle = {
  instrument: "EURUSD", timeframe: "M5", open_price: 1.1, high_price: 1.12,
  low_price: 1.09, close_price: 1.11, open_time: "2026-01-01T00:00:00Z", volume: 100,
};

describe("Market data validation and normalization", () => {
  it("accepts Forex and cryptocurrency candles", () => {
    expect(validateCandle(validCandle).valid).toBe(true);
    expect(validateCandle({ ...validCandle, instrument: "BTCUSD", assetClass: "cryptocurrency", open_price: 60000, high_price: 61000, low_price: 59000, close_price: 60500 }).valid).toBe(true);
  });
  it("rejects non-object candles and missing required identity", () => {
    for (const candle of [null, undefined, "EURUSD", 42, true, []]) expect(validateCandle(candle).valid).toBe(false);
    expect(validateCandle({ ...validCandle, instrument: "" }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, timeframe: undefined }).valid).toBe(false);
  });
  it("rejects unsupported instruments, mismatched asset classes, and timeframes", () => {
    expect(validateCandle({ ...validCandle, instrument: "UNKNOWN" }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, assetClass: "cryptocurrency" }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, timeframe: "W1" }).valid).toBe(false);
  });
  it("rejects non-positive, non-finite, and malformed OHLC prices", () => {
    for (const value of [0, -1, NaN, Infinity, -Infinity]) {
      expect(validateCandle({ ...validCandle, close_price: value }).valid).toBe(false);
    }
    expect(validateCandle({ ...validCandle, high_price: 1.08 }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, open_price: 1.13 }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, close_price: 1.08 }).valid).toBe(false);
  });
  it("validates optional timestamps and volume", () => {
    expect(validateCandle({ ...validCandle, open_time: "not a date" }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, volume: -1 }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, volume: Infinity }).valid).toBe(false);
    const withoutOptionalFields = { ...validCandle };
    delete withoutOptionalFields.open_time;
    delete withoutOptionalFields.volume;
    expect(validateCandle(withoutOptionalFields).valid).toBe(true);
  });
  it("does not mutate candles and normalizes provider field names with explicit symbol maps", () => {
    const raw = { symbol: "BTC-USD", timeframe: "M5", open: 60000, high: 61000, low: 59000, close: 60500, timestamp: "2026-01-01T00:00:00Z" };
    const snapshot = { ...raw };
    const normalized = normalizeCandle(raw, { symbolMap: { "BTC-USD": "BTCUSD" } });
    expect(normalized.valid).toBe(true);
    expect(normalized.candle.instrument).toBe("BTCUSD");
    expect(raw).toEqual(snapshot);
    expect(normalizeCandle(raw).valid).toBe(false);
  });
});
