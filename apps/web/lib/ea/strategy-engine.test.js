import { describe, expect, it } from "vitest";
import { evaluateStrategy } from "./strategy-engine";

function candle(price) {
  return { close_price: price };
}

describe("Strategy engine", () => {
  it("holds with insufficient data", () => {
    expect(evaluateStrategy([]).signal).toBe("HOLD");
  });

  it("returns BUY for a rising close", () => {
    expect(evaluateStrategy([candle(1), candle(1.1)]).signal).toBe("BUY");
  });

  it("returns SELL for a falling close", () => {
    expect(evaluateStrategy([candle(1.1), candle(1)]).signal).toBe("SELL");
  });

  it("returns HOLD for an unchanged close", () => {
    expect(evaluateStrategy([candle(1), candle(1)]).signal).toBe("HOLD");
  });

  it("holds for invalid prices", () => {
    expect(evaluateStrategy([candle("bad"), candle(NaN)]).signal).toBe("HOLD");
  });
});
