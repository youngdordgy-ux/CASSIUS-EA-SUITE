import { describe, expect, it, vi, afterEach } from "vitest";
import { validateCandle } from "./market-data";

afterEach(() => vi.restoreAllMocks());

describe("Market data", () => {
  it("accepts a valid candle", () => {
    expect(validateCandle({ instrument: "EURUSD", timeframe: "M5", open_price: 1.1, high_price: 1.12, low_price: 1.09, close_price: 1.11 }).valid).toBe(true);
  });

  it("rejects missing candles", () => {
    expect(validateCandle(null).valid).toBe(false);
  });

  it("rejects missing instrument", () => {
    expect(validateCandle({ timeframe: "M5", open_price: 1, high_price: 1.1, low_price: 0.9, close_price: 1 }).valid).toBe(false);
  });

  it("rejects invalid prices", () => {
    expect(validateCandle({ instrument: "EURUSD", timeframe: "M5", open_price: 0, high_price: 1, low_price: 0.5, close_price: 0.9 }).valid).toBe(false);
  });
});
