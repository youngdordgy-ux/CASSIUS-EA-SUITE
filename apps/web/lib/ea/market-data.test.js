
import { describe, it, expect } from "vitest";

import {
  validateCandle,
  validateCandles,
  getSupportedInstruments,
  getSupportedTimeframes,
} from "./market-data";

const validCandle = {
  instrument: "EURUSD",
  timeframe: "M5",
  open_time: "2026-11-28T10:00:00.000Z",
  open_price: 1.1000,
  high_price: 1.1050,
  low_price: 1.0950,
  close_price: 1.1020,
  volume: 100,
  data_source: "test",
};

describe("CASSIUS EA market data validation", () => {
  it("accepts a valid market candle", () => {
    const result = validateCandle(validCandle);

    expect(result.valid).toBe(true);
    expect(result.candle.instrument).toBe("EURUSD");
    expect(result.candle.timeframe).toBe("M5");
  });

  it("normalizes instrument names", () => {
    const result = validateCandle({
      ...validCandle,
      instrument: "eurusd",
    });

    expect(result.valid).toBe(true);
    expect(result.candle.instrument).toBe("EURUSD");
  });

  it("normalizes timeframe names", () => {
    const result = validateCandle({
      ...validCandle,
      timeframe: "m5",
    });

    expect(result.valid).toBe(true);
    expect(result.candle.timeframe).toBe("M5");
  });

  it("rejects unsupported instruments", () => {
    const result = validateCandle({
      ...validCandle,
      instrument: "BTCUSD",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Unsupported instrument."
    );
  });

  it("rejects unsupported timeframes", () => {
    const result = validateCandle({
      ...validCandle,
      timeframe: "W1",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Unsupported timeframe."
    );
  });

  it("rejects invalid timestamps", () => {
    const result = validateCandle({
      ...validCandle,
      open_time: "not-a-date",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid candle timestamp."
    );
  });

  it("rejects missing timestamps", () => {
    const candle = { ...validCandle };
    delete candle.open_time;

    const result = validateCandle(candle);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid candle timestamp."
    );
  });

  it("rejects missing price fields", () => {
    const candle = { ...validCandle };
    delete candle.close_price;

    const result = validateCandle(candle);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Missing close_price."
    );
  });

  it("rejects non-positive prices", () => {
    const result = validateCandle({
      ...validCandle,
      close_price: 0,
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid close_price."
    );
  });

  it("rejects invalid high and low relationships", () => {
    const result = validateCandle({
      ...validCandle,
      high_price: 1.0900,
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "High price is inconsistent."
    );
  });

  it("rejects negative volume", () => {
    const result = validateCandle({
      ...validCandle,
      volume: -10,
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Volume cannot be negative."
    );
  });

  it("rejects non-numeric volume", () => {
    const result = validateCandle({
      ...validCandle,
      volume: "invalid",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid volume."
    );
  });

  it("uses historical as the default data source", () => {
    const candle = { ...validCandle };
    delete candle.data_source;

    const result = validateCandle(candle);

    expect(result.valid).toBe(true);
    expect(result.candle.data_source).toBe("historical");
  });

  it("rejects a missing candle", () => {
    const result = validateCandle(null);

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid candle record."
    );
  });

  it("rejects non-array candle collections", () => {
    const result = validateCandles(null);

    expect(result.valid).toBe(false);
    expect(result.candles).toEqual([]);
  });

  it("validates a collection of candles", () => {
    const result = validateCandles([
      validCandle,
      {
        ...validCandle,
        instrument: "INVALID",
      },
    ]);

    expect(result.valid).toBe(false);
    expect(result.total).toBe(2);
    expect(result.accepted).toBe(1);
    expect(result.rejected).toBe(1);
  });

  it("returns supported instruments", () => {
    expect(getSupportedInstruments()).toEqual([
      "EURUSD",
      "GBPUSD",
      "USDJPY",
      "AUDUSD",
      "USDCAD",
    ]);
  });

  it("returns supported timeframes", () => {
    expect(getSupportedTimeframes()).toContain("M5");
    expect(getSupportedTimeframes()).toContain("H1");
  });
});
