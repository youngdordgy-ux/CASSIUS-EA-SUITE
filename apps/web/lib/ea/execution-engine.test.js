import { afterEach, describe, expect, it, vi } from "vitest";
import { openSimulatedPosition, closeSimulatedPosition } from "./execution-engine";

afterEach(() => vi.unstubAllGlobals());

describe("Execution engine", () => {
  it("opens a BUY position", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "test-id" });
    const position = openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2 });
    expect(position.id).toBe("test-id");
    expect(position.status).toBe("OPEN");
  });

  it("rejects invalid instrument", () => {
    expect(() => openSimulatedPosition({ instrument: "", direction: "BUY", entryPrice: 1.1, quantity: 1 })).toThrow("A valid instrument is required.");
  });

  it("rejects invalid direction", () => {
    expect(() => openSimulatedPosition({ instrument: "EURUSD", direction: "HOLD", entryPrice: 1.1, quantity: 1 })).toThrow("Direction must be BUY or SELL.");
  });

  it("calculates BUY profit", () => {
    const position = openSimulatedPosition({ instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2 });
    expect(closeSimulatedPosition({ position, exitPrice: 1.2 }).simulatedPnl).toBeCloseTo(0.2);
  });

  it("calculates SELL profit", () => {
    const position = openSimulatedPosition({ instrument: "EURUSD", direction: "SELL", entryPrice: 1.2, quantity: 2 });
    expect(closeSimulatedPosition({ position, exitPrice: 1.1 }).simulatedPnl).toBeCloseTo(0.2);
  });

  it("rejects closing closed positions", () => {
    expect(() => closeSimulatedPosition({ position: { status: "CLOSED" }, exitPrice: 1.2 })).toThrow("An open simulated position is required.");
  });
});
