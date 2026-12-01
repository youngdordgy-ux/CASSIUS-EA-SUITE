
import { describe, it, expect } from "vitest";
import { runBacktest } from "./backtest-engine";

function makeCandles(prices) {
  return prices.map((price, index) => ({
    instrument: "EURUSD",
    timeframe: "M5",
    open_time: new Date(
      Date.UTC(2026, 0, 1, 0, index * 5)
    ).toISOString(),
    open_price: price,
    high_price: price + 0.01,
    low_price: price - 0.01,
    close_price: price,
    volume: 100,
  }));
}

describe("Backtesting engine", () => {
  it("rejects insufficient historical data", () => {
    expect(() =>
      runBacktest(makeCandles(Array(10).fill(1)))
    ).toThrow("Insufficient historical candle data.");
  });

  it("rejects mixed instruments", () => {
    const candles = makeCandles(
      Array.from({ length: 35 }, (_, i) => 1 + i * 0.001)
    );

    candles[5].instrument = "GBPUSD";

    expect(() => runBacktest(candles)).toThrow(
      "All candles must use the same instrument and timeframe."
    );
  });

  it("rejects mixed timeframes", () => {
    const candles = makeCandles(
      Array.from({ length: 35 }, (_, i) => 1 + i * 0.001)
    );

    candles[5].timeframe = "H1";

    expect(() => runBacktest(candles)).toThrow(
      "All candles must use the same instrument and timeframe."
    );
  });

  it("rejects invalid historical candle prices", () => {
    const candles = makeCandles(
      Array.from({ length: 35 }, (_, i) => 1 + i * 0.001)
    );

    candles[10].high_price = 0.5;

    expect(() => runBacktest(candles)).toThrow(
      "Invalid historical candle data."
    );
  });

  it("returns a valid simulation report", () => {
    const prices = Array.from(
      { length: 40 },
      (_, i) => 1.1 + i * 0.001
    );

    const result = runBacktest(makeCandles(prices));

    expect(result.instrument).toBe("EURUSD");
    expect(result.timeframe).toBe("M5");
    expect(result.strategy).toBe("SMA_CROSSOVER");
    expect(result.executionMode).toBe("SIMULATION");
    expect(result.totalTrades).toBeGreaterThanOrEqual(0);
    expect(result.trades).toBeInstanceOf(Array);
  });

  it("returns consistent trade statistics", () => {
    const prices = Array.from(
      { length: 40 },
      (_, i) => 1.1 + i * 0.001
    );

    const result = runBacktest(makeCandles(prices));

    expect(result.totalTrades).toBe(result.trades.length);
    expect(result.winningTrades + result.losingTrades)
      .toBeLessThanOrEqual(result.totalTrades);

    expect(Number.isFinite(result.winRate)).toBe(true);
    expect(Number.isFinite(result.totalPriceDifference)).toBe(true);
  });

  it("does not modify the original candle array", () => {
    const candles = makeCandles(
      Array.from({ length: 40 }, (_, i) => 1.1 + i * 0.001)
    );

    const originalFirstCandle = { ...candles[0] };

    runBacktest(candles);

    expect(candles[0]).toEqual(originalFirstCandle);
  });
});
