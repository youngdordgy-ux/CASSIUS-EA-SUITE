import { describe, expect, it } from "vitest";
import { validateCandle } from "./market-data";

const validCandle = {
  instrument: "EURUSD",
  timeframe: "M5",
  open_price: 1.1,
  high_price: 1.12,
  low_price: 1.09,
  close_price: 1.11,
};

describe("Market data", () => {
  it("accepts a valid candle", () => {
    expect(validateCandle(validCandle).valid).toBe(true);
  });

  it("rejects a missing candle", () => {
    expect(validateCandle(null).valid).toBe(false);
  });

  it("rejects non-object candle values", () => {
    for (const invalidCandle of [null, undefined, "EURUSD", 42, true]) {
      expect(validateCandle(invalidCandle).valid).toBe(false);
    }
  });

  it("rejects a missing instrument", () => {
    const { instrument, ...candle } = validCandle;
    expect(validateCandle(candle).valid).toBe(false);
  });

  it("rejects a missing timeframe", () => {
    const { timeframe, ...candle } = validCandle;
    expect(validateCandle(candle).valid).toBe(false);
  });

  it("rejects zero prices", () => {
    expect(validateCandle({ ...validCandle, open_price: 0 }).valid).toBe(false);
  });

  it("rejects negative prices", () => {
    for (const key of ["open_price", "high_price", "low_price", "close_price"]) {
      expect(validateCandle({ ...validCandle, [key]: -1 }).valid).toBe(false);
    }
  });

  it("rejects NaN and infinite prices", () => {
    for (const invalidPrice of [NaN, Infinity, -Infinity]) {
      expect(validateCandle({ ...validCandle, close_price: invalidPrice }).valid).toBe(false);
    }
  });

  it("rejects a high price below the low price", () => {
    expect(validateCandle({ ...validCandle, high_price: 1.08 }).valid).toBe(false);
  });

  it("rejects an invalid candle price range", () => {
    expect(validateCandle({ ...validCandle, open_price: 1.13 }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, close_price: 1.13 }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, open_price: 1.08 }).valid).toBe(false);
    expect(validateCandle({ ...validCandle, close_price: 1.08 }).valid).toBe(false);
  });
});
