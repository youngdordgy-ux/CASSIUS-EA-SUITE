
import { describe, it, expect } from "vitest";
import { evaluateStrategy } from "./strategy-engine";

function makeCandles(prices) {
  return prices.map((price) => ({
    close_price: price,
  }));
}

describe("CASSIUS EA strategy engine", () => {
  it("detects a BUY crossover", () => {
    const candles = makeCandles([3, 2, 1, 2, 3]);

    const result = evaluateStrategy(candles, {
      fastPeriod: 2,
      slowPeriod: 3,
    });

    expect(result.signal).toBe("BUY");
    expect(result.reason).toContain("crossed above");
  });

  it("detects a SELL crossover", () => {
    const candles = makeCandles([1, 2, 3, 2, 1]);

    const result = evaluateStrategy(candles, {
      fastPeriod: 2,
      slowPeriod: 3,
    });

    expect(result.signal).toBe("SELL");
    expect(result.reason).toContain("crossed below");
  });

  it("returns HOLD when there is insufficient data", () => {
    const result = evaluateStrategy(
      makeCandles([1, 2, 3]),
      {
        fastPeriod: 2,
        slowPeriod: 3,
      }
    );

    expect(result.signal).toBe("HOLD");
    expect(result.fastAverage).toBeNull();
    expect(result.slowAverage).toBeNull();
  });

  it("rejects invalid moving average settings", () => {
    expect(() =>
      evaluateStrategy(makeCandles([1, 2, 3, 4]), {
        fastPeriod: 3,
        slowPeriod: 2,
      })
    ).toThrow("Invalid moving average settings.");
  });

  it("rejects non-array candle data", () => {
    expect(() => evaluateStrategy(null)).toThrow(
      "Candles must be an array."
    );
  });

  it("rejects invalid closing prices", () => {
    expect(() =>
      evaluateStrategy(
        makeCandles([1, 2, "invalid", 4]),
        {
          fastPeriod: 2,
          slowPeriod: 3,
        }
      )
    ).toThrow("Invalid candle closing prices.");
  });

  it("reports the strategy name and candle count", () => {
    const result = evaluateStrategy(
      makeCandles([3, 2, 1, 2, 3]),
      {
        fastPeriod: 2,
        slowPeriod: 3,
      }
    );

    expect(result.strategy).toBe("SMA_CROSSOVER");
    expect(result.evaluatedCandles).toBe(5);
  });

  it("does not modify the original candle data", () => {
    const candles = makeCandles([3, 2, 1, 2, 3]);
    const original = structuredClone(candles);

    evaluateStrategy(candles, {
      fastPeriod: 2,
      slowPeriod: 3,
    });

    expect(candles).toEqual(original);
  });
});
