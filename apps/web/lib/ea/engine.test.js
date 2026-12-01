import { describe, expect, it } from "vitest";
import { EA_CONFIG } from "./config";
import { evaluateEA } from "./engine";

const candle = (close_price) => ({ instrument: "EURUSD", timeframe: "M5", open_price: close_price, high_price: close_price, low_price: close_price, close_price });

describe("EA research engine", () => {
  it("returns a validated research signal and holds with insufficient history", () => {
    expect(evaluateEA([candle(1), candle(1.1)]).signal).toBe("BUY");
    expect(evaluateEA(candle(1)).signal).toBe("HOLD");
    expect(evaluateEA([{ ...candle(1), close_price: NaN }]).allowed).toBe(false);
    expect(EA_CONFIG.modules.liveExecution).toBe(false);
  });
});
