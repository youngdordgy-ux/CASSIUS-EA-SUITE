import { describe, expect, it } from "vitest";
import { runBacktest, runMultiInstrumentBacktest } from "./backtest-engine";

function makeCandles(prices, instrument = "EURUSD", timeframe = "M5") {
  return prices.map((price, index) => ({
    instrument, timeframe,
    open_time: new Date(Date.UTC(2026, 0, 1, 0, index * 5)).toISOString(),
    open_price: price, high_price: price + Math.max(price * 0.001, 0.01),
    low_price: price - Math.max(price * 0.001, 0.01), close_price: price, volume: 100,
  }));
}

describe("Backtesting engine", () => {
  it("rejects insufficient, mixed, and invalid historical data", () => {
    expect(() => runBacktest(makeCandles(Array(10).fill(1)))).toThrow("Insufficient historical candle data.");
    const mixed = makeCandles(Array.from({ length: 35 }, (_, i) => 1 + i * 0.001));
    mixed[5].instrument = "BTCUSD";
    expect(() => runBacktest(mixed)).toThrow("All candles must use the same instrument and timeframe.");
    const invalid = makeCandles(Array.from({ length: 35 }, (_, i) => 1 + i * 0.001));
    invalid[5].close_price = NaN;
    expect(() => runBacktest(invalid)).toThrow("Invalid historical candle data");
  });
  it("backtests Forex and crypto with configurable costs and metrics", () => {
    const forex = runBacktest(makeCandles(Array.from({ length: 40 }, (_, i) => 1.1 + i * 0.001)), { transactionCostPerUnit: 0.0001 });
    const crypto = runBacktest(makeCandles(Array.from({ length: 40 }, (_, i) => 60000 + i * 100), "BTCUSD", "H1"));
    expect(forex).toMatchObject({ instrument: "EURUSD", timeframe: "M5", executionMode: "SIMULATION" });
    expect(forex.totalTransactionCosts).toBeGreaterThan(0);
    expect(Number.isFinite(forex.netPnl)).toBe(true);
    expect(crypto).toMatchObject({ instrument: "BTCUSD", timeframe: "H1" });
  });
  it("supports multiple isolated instrument series and preserves source data", () => {
    const forex = makeCandles(Array.from({ length: 40 }, (_, i) => 1.1 + i * 0.001));
    const crypto = makeCandles(Array.from({ length: 40 }, (_, i) => 60000 + i * 100), "BTCUSD", "H1");
    const original = forex.map((candle) => ({ ...candle }));
    const report = runMultiInstrumentBacktest([{ candles: forex }, { candles: crypto }]);
    expect(report.seriesCount).toBe(2);
    expect(report.results.map(({ instrument }) => instrument)).toEqual(["EURUSD", "BTCUSD"]);
    expect(forex).toEqual(original);
  });
});
