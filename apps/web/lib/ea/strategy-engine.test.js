import { describe, expect, it } from "vitest";
import { evaluateStrategy } from "./strategy-engine";

const candle = (close_price, instrument = "EURUSD", timeframe = "M5") => ({ instrument, timeframe, open_price: close_price, high_price: close_price, low_price: close_price, close_price });

describe("Strategy research", () => {
  it("returns HOLD for insufficient or invalid input", () => {
    expect(evaluateStrategy([]).signal).toBe("HOLD");
    expect(evaluateStrategy([{} , {}]).signal).toBe("HOLD");
  });
  it("evaluates instrument-aware long and short research signals", () => {
    expect(evaluateStrategy([candle(1), candle(1.1)] )).toMatchObject({ signal: "BUY", researchSignal: "LONG", instrument: "EURUSD", timeframe: "M5" });
    expect(evaluateStrategy([candle(61000, "BTCUSD"), candle(60000, "BTCUSD")])).toMatchObject({ signal: "SELL", researchSignal: "SHORT", instrument: "BTCUSD" });
  });
  it("rejects mixed instrument and timeframe inputs safely", () => {
    expect(evaluateStrategy([candle(1), candle(1.1, "BTCUSD")]).signal).toBe("HOLD");
    expect(evaluateStrategy([candle(1), candle(1.1, "EURUSD", "H1")]).signal).toBe("HOLD");
  });
});
