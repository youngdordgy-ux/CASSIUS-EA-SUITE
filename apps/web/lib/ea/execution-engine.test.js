
import {
  describe,
  it,
  expect,
  vi,
  afterEach,
} from "vitest";

import {
  openSimulatedPosition,
  closeSimulatedPosition,
} from "./execution-engine";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Simulation execution engine", () => {
  it("opens a simulated BUY position", () => {
    vi.stubGlobal("crypto", {
      randomUUID: () => "test-position-id",
    });

    const position = openSimulatedPosition({
      instrument: "EURUSD",
      direction: "BUY",
      entryPrice: 1.1,
      quantity: 2,
    });

    expect(position.id).toBe("test-position-id");
    expect(position.direction).toBe("BUY");
    expect(position.status).toBe("OPEN");
    expect(position.executionMode).toBe("SIMULATION_ONLY");
  });

  it("rejects an invalid instrument", () => {
    expect(() =>
      openSimulatedPosition({
        instrument: "",
        direction: "BUY",
        entryPrice: 1.1,
        quantity: 1,
      })
    ).toThrow("A valid instrument is required.");
  });

  it("rejects an invalid direction", () => {
    expect(() =>
      openSimulatedPosition({
        instrument: "EURUSD",
        direction: "HOLD",
        entryPrice: 1.1,
        quantity: 1,
      })
    ).toThrow("Direction must be BUY or SELL.");
  });

  it("rejects an invalid entry price", () => {
    expect(() =>
      openSimulatedPosition({
        instrument: "EURUSD",
        direction: "BUY",
        entryPrice: 0,
        quantity: 1,
      })
    ).toThrow("Invalid entry price.");
  });

  it("rejects an invalid quantity", () => {
    expect(() =>
      openSimulatedPosition({
        instrument: "EURUSD",
        direction: "BUY",
        entryPrice: 1.1,
        quantity: 0,
      })
    ).toThrow("Invalid position quantity.");
  });

  it("closes a simulated BUY position and calculates P&L", () => {
    const result = closeSimulatedPosition({
      position: {
        instrument: "EURUSD",
        direction: "BUY",
        entryPrice: 1.1,
        quantity: 2,
        status: "OPEN",
      },
      exitPrice: 1.2,
    });

    expect(result.status).toBe("CLOSED");
    expect(result.simulatedPnl).toBeCloseTo(0.2);
    expect(result.executionMode).toBe("SIMULATION_ONLY");
  });

  it("calculates P&L correctly for a simulated SELL position", () => {
    const result = closeSimulatedPosition({
      position: {
        instrument: "EURUSD",
        direction: "SELL",
        entryPrice: 1.2,
        quantity: 2,
        status: "OPEN",
      },
      exitPrice: 1.1,
    });

    expect(result.simulatedPnl).toBeCloseTo(0.2);
    expect(result.status).toBe("CLOSED");
  });

  it("rejects closing a position that is not open", () => {
    expect(() =>
      closeSimulatedPosition({
        position: {
          direction: "BUY",
          entryPrice: 1.1,
          status: "CLOSED",
        },
        exitPrice: 1.2,
      })
    ).toThrow("An open simulated position is required.");
  });

  it("rejects an invalid exit price", () => {
    expect(() =>
      closeSimulatedPosition({
        position: {
          direction: "BUY",
          entryPrice: 1.1,
          quantity: 1,
          status: "OPEN",
        },
        exitPrice: 0,
      })
    ).toThrow("Invalid exit price.");
  });
});
