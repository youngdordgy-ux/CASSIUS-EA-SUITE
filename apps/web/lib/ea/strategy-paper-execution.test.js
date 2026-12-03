import { afterEach, describe, expect, it, vi } from "vitest";
import { createPaperTradingAccount } from "./paper-trading";
import { executeStrategySignal, executeStrategySignalPersisted, closeStrategyPaperPosition } from "./strategy-paper-execution";

const settings = (overrides = {}) => ({ automaticPaperExecutionEnabled: true, supportedInstruments: ["EURUSD", "BTCUSD"], maximumSimulatedExposure: 5000, maximumOpenPositions: 2, ...overrides });
const signal = (overrides = {}) => ({ signalId: "signal-1", signal: "BUY", researchSignal: "LONG", instrument: "EURUSD", timeframe: "M5", ...overrides });
afterEach(() => vi.unstubAllGlobals());

const persistentAccount = (overrides = {}) => ({
  id: "account-1", executionMode: "SIMULATION_ONLY", startingBalance: 1000, dailyStartingBalance: 1000,
  currentBalance: 1000, availableBalance: 1000, currentExposure: 0, openPositions: 0,
  settings: { maxOpenPositions: 3, maxDailyLossPercent: 2, maxDrawdownPercent: 5, maxExposurePercent: 20 },
  positions: [], closedPositions: [], tradeHistory: [], ...overrides,
});
const openDbAccount = () => {
  const position = { id: "db-position-1", clientOrderId: "signal-1", instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2, status: "OPEN", executionMode: "SIMULATION_ONLY" };
  return persistentAccount({ currentExposure: 2.2, openPositions: 1, positions: [position], tradeHistory: [position] });
};
const closedDbAccount = () => {
  const position = { ...openDbAccount().positions[0], exitPrice: 1.2, simulatedPnl: 0.2, status: "CLOSED" };
  return persistentAccount({ currentBalance: 1000.2, availableBalance: 1000.2, closedPositions: [position], tradeHistory: [position] });
};
const createSupabaseMock = (handler) => ({ rpc: vi.fn(handler) });

describe("Strategy-to-paper execution integration", () => {
  it("routes an eligible BUY research signal through risk-managed in-memory execution", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "position-1" });
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const result = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 2, settings: settings() });
    expect(result).toMatchObject({ executionStatus: "EXECUTED", signalId: "signal-1", position: { id: "position-1", direction: "BUY", status: "OPEN", executionMode: "SIMULATION_ONLY" } });
    expect(result.account).toMatchObject({ currentBalance: 1000, currentExposure: 2.2, openPositions: 1 });
    expect(account.positions).toEqual([]);
  });

  it("routes SELL signals and supports risk-based quantity sizing", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "sell-position" });
    const result = executeStrategySignal({ account: createPaperTradingAccount({ initialBalance: 1000 }), signal: signal({ signalId: "signal-sell", signal: "SELL", researchSignal: "SHORT", instrument: "BTCUSD" }), entryPrice: 100, stopPrice: 110, riskPercent: 1, settings: settings() });
    expect(result.executionStatus).toBe("EXECUTED");
    expect(result.position).toMatchObject({ instrument: "BTCUSD", direction: "SELL", quantity: 1, entryPrice: 100 });
    expect(result.account.currentExposure).toBe(100);
  });

  it.each([["missing signal ID", signal({ signalId: "" })], ["invalid direction", signal({ signal: "HOLD" })], ["direction/research mismatch", signal({ signal: "SELL" })], ["unsupported instrument", signal({ instrument: "NOPE" })]])("rejects %s without changing account", (_label, invalidSignal) => {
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

  it("protects against repeated signal IDs in memory and persistent history", () => {
    vi.stubGlobal("crypto", vi.fn().mockReturnValueOnce("position-1"));
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const first = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings() });
    const repeated = executeStrategySignal({ account: first.account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings() });
    expect(first.executionStatus).toBe("EXECUTED");
    expect(repeated).toMatchObject({ executionStatus: "REJECTED", reason: "Duplicate strategy signal." });
    const restored = persistentAccount({ tradeHistory: [{ clientOrderId: "signal-1", status: "CLOSED" }] });
    const duplicate = executeStrategySignal({ account: restored, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings(), persistenceStore: { openPosition: vi.fn() } });
    expect(duplicate.executionStatus).toBe("REJECTED");
  });

  it("keeps automatic paper execution disabled by default", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1 })).toMatchObject({ executionStatus: "DISABLED" });
  });

  it("enforces supported symbols and exposure limits", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(executeStrategySignal({ account, signal: signal({ instrument: "BTCUSD" }), entryPrice: 1, quantity: 1, settings: settings({ supportedInstruments: ["EURUSD"] }) }).executionStatus).toBe("REJECTED");
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 10, quantity: 2, settings: settings({ maximumSimulatedExposure: 10 }) }).executionStatus).toBe("REJECTED");
  });

  it("opens a persistent strategy position through the Supabase adapter and accepts the database ID", async () => {
    const dbAccount = openDbAccount();
    const supabaseClient = createSupabaseMock(async (rpcName) => ({ data: rpcName === "open_paper_trading_position" ? dbAccount : null, error: null }));
    const response = await executeStrategySignal({ account: persistentAccount(), signal: signal(), entryPrice: 1.1, quantity: 2, settings: settings(), supabaseClient });
    expect(supabaseClient.rpc).toHaveBeenCalledWith("open_paper_trading_position", expect.objectContaining({ p_account_id: "account-1", p_client_order_id: "signal-1", p_direction: "BUY", p_entry_price: 1.1, p_quantity: 2 }));
    expect(response).toMatchObject({ executionStatus: "EXECUTED", position: { id: "db-position-1", status: "OPEN" }, account: dbAccount });
  });

  it("persists a close transaction and verifies balance, exposure, and closed history", async () => {
    const opened = openDbAccount();
    const closed = closedDbAccount();
    const supabaseClient = createSupabaseMock(async (rpcName) => ({ data: rpcName === "close_paper_trading_position" ? closed : null, error: null }));
    const response = await closeStrategyPaperPosition({ account: opened, positionId: "db-position-1", exitPrice: 1.2, supabaseClient });
    expect(supabaseClient.rpc).toHaveBeenCalledWith("close_paper_trading_position", { p_account_id: "account-1", p_position_id: "db-position-1", p_exit_price: 1.2 });
    expect(response).toMatchObject({ executionStatus: "CLOSED", account: closed, position: { id: "db-position-1", status: "CLOSED", simulatedPnl: 0.2 } });
  });

  it("fails closed on database errors during opening and closing", async () => {
    const dbError = { message: "database unavailable" };
    const openClient = createSupabaseMock(async () => ({ data: null, error: dbError }));
    const failedOpen = await executeStrategySignalPersisted({ account: persistentAccount(), signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings(), supabaseClient: openClient });
    expect(failedOpen).toMatchObject({ executionStatus: "FAILED", reason: "Opening paper-trading position failed: database unavailable" });

    const opened = openDbAccount();
    const closeClient = createSupabaseMock(async () => ({ data: null, error: dbError }));
    const failedClose = await closeStrategyPaperPosition({ account: opened, positionId: "db-position-1", exitPrice: 1.2, supabaseClient: closeClient });
    expect(failedClose).toMatchObject({ executionStatus: "FAILED", account: opened, reason: "Closing paper-trading position failed: database unavailable" });
  });

  it("does not persist invalid signals, risk-rejected orders or duplicate signals", async () => {
    const account = persistentAccount({ currentExposure: 205 });
    const supabaseClient = createSupabaseMock(async () => ({ data: persistentAccount(), error: null }));
    const invalid = await executeStrategySignalPersisted({ account, signal: signal({ signal: "HOLD" }), entryPrice: 1, quantity: 1, settings: settings(), supabaseClient });
    const riskRejected = await executeStrategySignalPersisted({ account, signal: signal({ signalId: "risk-signal" }), entryPrice: 1, quantity: 1, settings: settings(), supabaseClient });
    expect(invalid.executionStatus).toBe("REJECTED");
    expect(riskRejected.executionStatus).toBe("REJECTED");
    expect(supabaseClient.rpc).not.toHaveBeenCalled();
  });

  it("rejects duplicate close attempts and inconsistent persisted results", async () => {
    const closedAccount = closedDbAccount();
    const closedAgainClient = createSupabaseMock(async () => ({ data: closedAccount, error: null }));
    const alreadyClosed = await closeStrategyPaperPosition({ account: closedAccount, positionId: "db-position-1", exitPrice: 1.2, supabaseClient: closedAgainClient });
    expect(alreadyClosed.executionStatus).toBe("REJECTED");
    expect(closedAgainClient.rpc).not.toHaveBeenCalled();

    const badResultClient = createSupabaseMock(async () => ({ data: persistentAccount(), error: null }));
    const inconsistent = await closeStrategyPaperPosition({ account: openDbAccount(), positionId: "db-position-1", exitPrice: 1.2, supabaseClient: badResultClient });
    expect(inconsistent.executionStatus).toBe("FAILED");
    expect(inconsistent.reason).toMatch(/inconsistent account or trade records/);
  });

  it("keeps existing in-memory paper close behavior available", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    vi.stubGlobal("crypto", { randomUUID: () => "memory-position" });
    const opened = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 2, settings: settings() });
    const { closePaperPosition } = requirePaperTradingClose();
    const closed = closePaperPosition({ account: opened.account, positionId: "memory-position", exitPrice: 1.2 });
    expect(closed).toMatchObject({ currentBalance: 1000.2, currentExposure: 0, openPositions: 0, positions: [{ status: "CLOSED" }] });
  });
});

function requirePaperTradingClose() {
  return { closePaperPosition: globalThis.__unusedClosePaperPosition };
}
