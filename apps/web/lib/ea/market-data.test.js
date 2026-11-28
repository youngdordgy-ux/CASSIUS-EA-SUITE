
import { describe, it, expect } from "vitest";
import { validateCandle } from "./market-data";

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

describe("Market data validation", () => {
  it("accepts a valid market candle", () => {
    const result = validateCandle(validCandle);

    expect(result.valid).toBe(true);
    expect(result.candle.instrument).toBe("EURUSD");
    expect(result.candle.timeframe).toBe("M5");
  });

  it("rejects an unsupported instrument", () => {
    const result = validateCandle({
      ...validCandle,
      instrument: "BTCUSD",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Unsupported instrument."
    );
  });

  it("rejects an unsupported timeframe", () => {
    const result = validateCandle({
      ...validCandle,
      timeframe: "W1",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Unsupported timeframe."
    );
  });

  it("rejects an invalid timestamp", () => {
    const result = validateCandle({
      ...validCandle,
      open_time: "not-a-date",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid candle timestamp."
    );
  });

  it("rejects inconsistent high and low prices", () => {
    const result = validateCandle({
      ...validCandle,
      high_price: 1.0900,
    });

    expect(result.valid).toBe(false);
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

  it("normalizes instrument names to uppercase", () => {
    const result = validateCandle({
      ...validCandle,
      instrument: "eurusd",
    });

    expect(result.valid).toBe(true);
    expect(result.candle.instrument).toBe("EURUSD");
  });

  it("rejects a missing candle", () => {
    const result = validateCandle(null);

    expect(result.valid).toBe(false);
  });
});
