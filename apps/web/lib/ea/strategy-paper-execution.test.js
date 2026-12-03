import { afterEach, describe, expect, it, vi } from "vitest";
import { createPaperTradingAccount } from "./paper-trading";
import { executeStrategySignal } from "./strategy-paper-execution";

const settings = (overrides = {}) => ({
  automaticPaperExecutionEnabled: true,
  supportedInstruments: ["EURUSD", "BTCUSD"],
  maximumSimulatedExposure: 5000,
  maximumOpenPositions: 2,
  ...overrides,
});
const signal = (overrides = {}) => ({ signalId: "signal-1", signal: "BUY", researchSignal: "LONG", instrument: "EURUSD", timeframe: "M5", ...overrides });

afterEach(() => vi.unstubAllGlobals());

describe("Strategy-to-paper execution integration", () => {
  it("routes an eligible BUY research signal through risk-managed paper execution", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "position-1" });
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const result = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 2, settings: settings() });
    expect(result).toMatchObject({ executionStatus: "EXECUTED", signalId: "signal-1", position: { id: "position-1", direction: "BUY", status: "OPEN", executionMode: "SIMULATION_ONLY" } });
    expect(result.account).toMatchObject({ currentBalance: 1000, currentExposure: 2.2, openPositions: 1 });
    expect(account.positions).toEqual([]);
  });

  it("routes SELL signals and supports risk-based quantity sizing", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "sell-position" });
    const result = executeStrategySignal({
      account: createPaperTradingAccount({ initialBalance: 1000 }),
      signal: signal({ signalId: "signal-sell", signal: "SELL", researchSignal: "SHORT", instrument: "BTCUSD" }),
      entryPrice: 100,
      stopPrice: 110,
      riskPercent: 1,
      settings: settings(),
    });
    expect(result.executionStatus).toBe("EXECUTED");
    expect(result.position).toMatchObject({ instrument: "BTCUSD", direction: "SELL", quantity: 1, entryPrice: 100 });
    expect(result.account.currentExposure).toBe(100);
  });

  it.each([
    ["missing signal ID", signal({ signalId: "" })],
    ["invalid direction", signal({ signal: "HOLD" })],
    ["direction/research mismatch", signal({ signal: "SELL" })],
    ["unsupported instrument", signal({ instrument: "NOPE" })],
  ])("rejects %s without changing the account", (_label, invalidSignal) => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const response = executeStrategySignal({ account, signal: invalidSignal, entryPrice: 1.1, quantity: 1, settings: settings() });
    expect(response.executionStatus).toBe("REJECTED");
    expect(response.account).toBe(account);
    expect(account.positions).toEqual([]);
  });

  it("rejects invalid entry, quantity and sizing inputs", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 0, quantity: 1, settings: settings() }).executionStatus).toBe("REJECTED");
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 1, quantity: 0, settings: settings() }).executionStatus).toBe("REJECTED");
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 1, stopPrice: 2, riskPercent: 1, settings: settings() }).executionStatus).toBe("REJECTED");
  });

  it("protects against repeated signal IDs", () => {
    vi.stubGlobal("crypto", vi.fn().mockReturnValueOnce("position-1").mockReturnValueOnce("position-2"));
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const first = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings() });
    const repeated = executeStrategySignal({ account: first.account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings() });
    expect(first.executionStatus).toBe("EXECUTED");
    expect(repeated).toMatchObject({ executionStatus: "REJECTED", reason: "Duplicate strategy signal." });
    expect(repeated.account.positions).toHaveLength(1);
  });

  it("tracks disabled automatic execution without creating an order", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const response = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings({ automaticPaperExecutionEnabled: false }) });
    expect(response).toMatchObject({ executionStatus: "DISABLED", account, position: null });
    expect(account.positions).toEqual([]);
  });

  it("enforces supported symbols, exposure and open-position settings", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(executeStrategySignal({ account, signal: signal({ instrument: "BTCUSD" }), entryPrice: 1, quantity: 1, settings: settings({ supportedInstruments: ["EURUSD"] }) }).executionStatus).toBe("REJECTED");
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 10, quantity: 2, settings: settings({ maximumSimulatedExposure: 10 }) }).executionStatus).toBe("REJECTED");
    const onePositionSettings = settings({ maximumOpenPositions: 1 });
    vi.stubGlobal("crypto", vi.fn().mockReturnValueOnce("position-1").mockReturnValueOnce("position-2"));
    const first = executeStrategySignal({ account, signal: signal(), entryPrice: 1, quantity: 1, settings: onePositionSettings });
    const second = executeStrategySignal({ account: first.account, signal: signal({ signalId: "signal-2" }), entryPrice: 1, quantity: 1, settings: onePositionSettings });
    expect(second.executionStatus).toBe("REJECTED");
    expect(second.reason).toMatch(/maximum simulated open positions/i);
  });

  it("reports safe execution failures and leaves account unchanged", () => {
    vi.stubGlobal("crypto", { randomUUID: () => { throw new Error("simulated ID provider failure"); } });
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const response = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings() });
    expect(response.executionStatus).toBe("FAILED");
    expect(response.account).toBe(account);
    expect(account.positions).toEqual([]);
  });

  it("validates execution settings and preserves balance, position and exposure consistency", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 1, quantity: 1, settings: settings({ maximumOpenPositions: 0 }) })).toMatchObject({ executionStatus: "REJECTED", reason: "Invalid strategy execution settings." });
    vi.stubGlobal("crypto", { randomUUID: () => "position-1" });
    const opened = executeStrategySignal({ account, signal: signal(), entryPrice: 1, quantity: 2, settings: settings() }).account;
    expect(opened).toMatchObject({ currentBalance: 1000, currentExposure: 2, openPositions: 1, positions: [{ status: "OPEN" }] });
  });
});
