import { afterEach, describe, expect, it, vi } from "vitest";
import { closeSimulatedPosition, openSimulatedPosition } from "./execution-engine";

 afterEach(() => vi.unstubAllGlobals());

describe("Simulation-only execution", () => {
  it("opens Forex and crypto paper positions", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "test-id" });
    expect(openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2 })).toMatchObject({ id: "test-id", assetClass: "forex", status: "OPEN", executionMode: "SIMULATION_ONLY" });
    expect(openSimulatedPosition({ instrument: "BTCUSD", direction: "SELL", entryPrice: 60000, quantity: 0.1 })).toMatchObject({ assetClass: "cryptocurrency", status: "OPEN" });
  });

  it("rejects unsupported instruments, mismatched asset classes, and invalid inputs", () => {
    expect(() => openSimulatedPosition({ instrument: "NOPE", direction: "BUY", entryPrice: 1, quantity: 1 })).toThrow();
    expect(() => openSimulatedPosition({ instrument: "BTCUSD", assetClass: "forex", direction: "BUY", entryPrice: 1, quantity: 1 })).toThrow("Asset class does not match instrument.");
    expect(() => openSimulatedPosition({ instrument: "EURUSD", direction: "HOLD", entryPrice: 1, quantity: 1 })).toThrow("Direction must be BUY or SELL.");
    expect(() => openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: NaN, quantity: 1 })).toThrow("Invalid entry price.");
    expect(() => openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1, quantity: Infinity })).toThrow("Invalid position quantity.");
  });

  it("calculates buy and sell P&L and closes positions", () => {
    const buy = openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2 });
    const closedBuy = closeSimulatedPosition({ position: buy, exitPrice: 1.2 });
    expect(closedBuy).toMatchObject({ status: "CLOSED", executionMode: "SIMULATION_ONLY" });
    expect(closedBuy.simulatedPnl).toBeCloseTo(0.2);

    const sell = openSimulatedPosition({ instrument: "BTCUSD", direction: "SELL", entryPrice: 61000, quantity: 0.1 });
    expect(closeSimulatedPosition({ position: sell, exitPrice: 60000 }).simulatedPnl).toBeCloseTo(100);
    expect(() => closeSimulatedPosition({ position: { status: "CLOSED" }, exitPrice: 1 })).toThrow("An open simulated position is required.");
    expect(() => closeSimulatedPosition({ position: buy, exitPrice: Number.MAX_VALUE })).toThrow("Simulated P&L must be finite.");
  });

  it("generates distinct fallback IDs when crypto.randomUUID is unavailable", () => {
    vi.stubGlobal("crypto", undefined);
    const first = openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1, quantity: 1 });
    const second = openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1, quantity: 1 });
    expect(first.id).not.toBe(second.id);
  });
});
