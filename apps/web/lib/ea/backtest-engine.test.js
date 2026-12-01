import { describe, expect, it } from "vitest";
import { runBacktest } from "./backtest-engine";

function makeCandles(prices) {
  return prices.map((price, index) => ({
    instrument: "EURUSD",
    timeframe: "M5",
    open_time: new Date(Date.UTC(2026, 0, 1, 0, index * 5)).toISOString(),
    open_price: price,
    high_price: price + 0.01,
    low_price: price - 0.01,
    close_price: price,
    volume: 100,
  }));
}

describe("Backtesting engine", () => {
  it("rejects insufficient history", () => {
    expect(() => runBacktest(makeCandles(Array(10).fill(1)))).toThrow("Insufficient historical candle data.");
  });

  it("rejects mixed instruments", () => {
    const candles = makeCandles(Array.from({ length: 35 }, (_, i) => 1 + i * 0.001));
    candles[5].instrument = "GBPUSD";
    expect(() => runBacktest(candles)).toThrow("All candles must use the same instrument and timeframe.");
  });

  it("returns a simulation report", () => {
    const result = runBacktest(makeCandles(Array.from({ length: 40 }, (_, i) => 1.1 + i * 0.001)));
    expect(result.instrument).toBe("EURUSD");
    expect(result.executionMode).toBe("SIMULATION");
    expect(result.trades).toBeInstanceOf(Array);
  });

  it("does not modify the source array", () => {
    const candles = makeCandles(Array.from({ length: 40 }, (_, i) => 1.1 + i * 0.001));
    const copy = candles.map((candle) => ({ ...candle }));
    runBacktest(candles);
    expect(candles).toEqual(copy);
  });
});
