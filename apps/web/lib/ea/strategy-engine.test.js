import { describe, expect, it } from "vitest";
import { evaluateStrategy } from "./strategy-engine";

const candle = (close_price, instrument = "EURUSD", timeframe = "M5", overrides = {}) => ({
  instrument,
  timeframe,
  open_price: close_price,
  high_price: close_price,
  low_price: close_price,
  close_price,
  ...overrides,
});

const expectResearchSignal = (result, signal, researchSignal) => {
  expect(result).toMatchObject({
    signal,
    researchSignal,
    reason: expect.any(String),
    instrument: "EURUSD",
    timeframe: "M5",
  });
  expect(Object.keys(result).sort()).toEqual([
    "instrument",
    "reason",
    "researchSignal",
    "signal",
    "timeframe",
  ]);
};

describe("Strategy research", () => {
  it("returns HOLD for missing, insufficient, or non-array input", () => {
    for (const candles of [undefined, null, {}, "candles", [], [candle(1)]]) {
      expect(evaluateStrategy(candles)).toMatchObject({
        signal: "HOLD",
        researchSignal: "NEUTRAL",
        reason: expect.any(String),
        instrument: null,
        timeframe: null,
      });
    }
  });

  it("returns a well-formed BUY research signal when the latest close rises", () => {
    expectResearchSignal(evaluateStrategy([candle(1), candle(1.1)]), "BUY", "LONG");
  });

  it("returns a well-formed SELL research signal when the latest close falls", () => {
    expectResearchSignal(evaluateStrategy([candle(1.1), candle(1)]), "SELL", "SHORT");
  });

  it("returns HOLD when the latest close is unchanged", () => {
    expectResearchSignal(evaluateStrategy([candle(1), candle(1)]), "HOLD", "NEUTRAL");
  });

  it("handles the smallest valid positive price boundary", () => {
    expect(evaluateStrategy([candle(Number.MIN_VALUE), candle(Number.MIN_VALUE * 2)]))
      .toMatchObject({ signal: "BUY", researchSignal: "LONG" });
  });

  it.each([
    ["null candle", null],
    ["missing candle", undefined],
    ["array candle", []],
    ["missing price", { instrument: "EURUSD", timeframe: "M5", open_price: 1, high_price: 1, low_price: 1 }],
    ["zero price", candle(0)],
    ["negative price", candle(-1)],
    ["NaN price", candle(Number.NaN)],
    ["infinite price", candle(Number.POSITIVE_INFINITY)],
    ["invalid price range", candle(1, "EURUSD", "M5", { high_price: 0.9 })],
    ["unsupported instrument", candle(1, "UNKNOWN")],
    ["unsupported timeframe", candle(1, "EURUSD", "UNKNOWN")],
    ["invalid supplied timestamp", candle(1, "EURUSD", "M5", { timestamp: "not-a-date" })],
    ["negative volume", candle(1, "EURUSD", "M5", { volume: -1 })],
  ])("returns HOLD for %s instead of a misleading directional signal", (_description, badCandle) => {
    const result = evaluateStrategy([candle(1), badCandle]);
    expect(result).toMatchObject({ signal: "HOLD", researchSignal: "NEUTRAL" });
    expect(result.reason).toMatch(/^Invalid candle:/);
  });

  it("rejects mixed instruments and timeframes safely", () => {
    expect(evaluateStrategy([candle(1), candle(1.1, "BTCUSD")]).signal).toBe("HOLD");
    expect(evaluateStrategy([candle(1), candle(1.1, "EURUSD", "H1")]).signal).toBe("HOLD");
  });

  it("rejects candles that do not match the requested instrument or timeframe", () => {
    expect(evaluateStrategy([candle(1), candle(1.1)], { instrument: "BTCUSD" }))
      .toMatchObject({ signal: "HOLD", researchSignal: "NEUTRAL" });
    expect(evaluateStrategy([candle(1), candle(1.1)], { timeframe: "H1" }))
      .toMatchObject({ signal: "HOLD", researchSignal: "NEUTRAL" });
  });

  it("rejects sparse candle arrays safely", () => {
    const candles = [candle(1), , candle(1.1)];
    expect(evaluateStrategy(candles)).toMatchObject({ signal: "HOLD", researchSignal: "NEUTRAL" });
  });
});
