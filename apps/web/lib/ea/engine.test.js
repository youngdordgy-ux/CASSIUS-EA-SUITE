
import { describe, it, expect } from "vitest";
import { evaluateEA } from "./engine";

function makeCandles(prices) {
  return prices.map((price, index) => ({
    instrument: "EURUSD",
    timeframe: "M5",
    open_time: new Date(
      Date.UTC(2026, 0, 1, 0, index * 5)
    ).toISOString(),
    open_price: price,
    high_price: price + 0.0005,
    low_price: price - 0.0005,
    close_price: price,
    volume: 100,
  }));
}

const account = {
  startingBalance: 10000,
  currentBalance: 10000,
  dailyStartingBalance: 10000,
  currentExposure: 500,
  openPositions: 1,
};

const strategySettings = {
  fastPeriod: 2,
  slowPeriod: 3,
};

describe("Main EA engine", () => {
  it("evaluates and approves a valid BUY signal", () => {
    const result = evaluateEA({
      candles: makeCandles([
        1.003,
        1.002,
        1.001,
        1.002,
        1.003,
      ]),
      strategySettings,
      account,
    });

    expect(result.signal).toBe("BUY");
    expect(result.approved).toBe(true);
    expect(result.executionMode).toBe("SIMULATION_ONLY");
    expect(result.orderSubmitted).toBe(false);
  });

  it("returns HOLD when historical data is insufficient", () => {
    const result = evaluateEA({
      candles: makeCandles([1.001, 1.002, 1.003]),
      strategySettings,
      account,
    });

    expect(result.signal).toBe("HOLD");
    expect(result.approved).toBe(false);
    expect(result.executionMode).toBe("SIMULATION_ONLY");
  });

  it("blocks a signal when simulation risk limits are reached", () => {
    const result = evaluateEA({
      candles: makeCandles([
        1.003,
        1.002,
        1.001,
        1.002,
        1.003,
      ]),
      strategySettings,
      account: {
        ...account,
        currentBalance: 9700,
        dailyStartingBalance: 10000,
      },
    });

    expect(result.signal).toBe("HOLD");
    expect(result.originalSignal).toBe("BUY");
    expect(result.approved).toBe(false);
    expect(result.riskReasons).toContain(
      "Daily simulation loss limit reached."
    );
  });

  it("rejects invalid market data", () => {
    const candles = makeCandles([
      1.003,
      1.002,
      1.001,
      1.002,
      1.003,
    ]);

    candles[0].instrument = "BTCUSD";

    expect(() =>
      evaluateEA({
        candles,
        strategySettings,
        account,
      })
    ).toThrow("Unsupported instrument.");
  });

  it("rejects mixed instruments", () => {
    const candles = makeCandles([
      1.003,
      1.002,
      1.001,
      1.002,
      1.003,
    ]);

    candles[4].instrument = "GBPUSD";

    expect(() =>
      evaluateEA({
        candles,
        strategySettings,
        account,
      })
    ).toThrow(
      "All candles must have the same instrument and timeframe."
    );
  });

  it("rejects missing market data", () => {
    expect(() =>
      evaluateEA({
        candles: [],
        strategySettings,
        account,
      })
    ).toThrow("Market data is required.");
  });

  it("keeps execution in simulation-only mode", () => {
    const result = evaluateEA({
      candles: makeCandles([
        1.003,
        1.002,
        1.001,
        1.002,
        1.003,
      ]),
      strategySettings,
      account,
    });

    expect(result.executionMode).toBe("SIMULATION_ONLY");
    expect(result.orderSubmitted).toBe(false);
  });
});
