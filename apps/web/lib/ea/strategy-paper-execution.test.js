import { afterEach, describe, expect, it, vi } from "vitest";
import { createPaperTradingAccount } from "./paper-trading";
import { executeStrategySignal, executeStrategySignalPersisted } from "./strategy-paper-execution";

const settings = (overrides = {}) => ({ automaticPaperExecutionEnabled: true, supportedInstruments: ["EURUSD", "BTCUSD"], maximumSimulatedExposure: 5000, maximumOpenPositions: 2, ...overrides });
const signal = (overrides = {}) => ({ signalId: "signal-1", signal: "BUY", researchSignal: "LONG", instrument: "EURUSD", timeframe: "M5", ...overrides });
afterEach(() => vi.unstubAllGlobals());

const persistentAccount = (overrides = {}) => ({
  id: "account-1", executionMode: "SIMULATION_ONLY", startingBalance: 1000, dailyStartingBalance: 1000,
  currentBalance: 1000, availableBalance: 1000, currentExposure: 0, openPositions: 0,
  settings: { maxOpenPositions: 3, maxDailyLossPercent: 2, maxDrawdownPercent: 5, maxExposurePercent: 20 },
  positions: [], closedPositions: [], tradeHistory: [], ...overrides,
});

const createSupabaseMock = (data, error = null) => ({
  rpc: vi.fn().mockResolvedValue({ data, error }),
});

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
    expect(duplicate.reason).toBe("Duplicate strategy signal.");
  });

  it("keeps automatic paper execution disabled by default", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const response = executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1 });
    expect(response).toMatchObject({ executionStatus: "DISABLED", account, position: null });
    expect(account.positions).toEqual([]);
  });

  it("enforces supported symbols, exposure and open-position settings", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(executeStrategySignal({ account, signal: signal({ instrument: "BTCUSD" }), entryPrice: 1, quantity: 1, settings: settings({ supportedInstruments: ["EURUSD"] }) }).executionStatus).toBe("REJECTED");
    expect(executeStrategySignal({ account, signal: signal(), entryPrice: 10, quantity: 2, settings: settings({ maximumSimulatedExposure: 10 }) }).executionStatus).toBe("REJECTED");
  });

  it("routes an accepted signal directly through Supabase RPC persistence", async () => {
    const account = persistentAccount();
    const stored = persistentAccount({ currentExposure: 2.2, openPositions: 1, positions: [{ id: "db-position-1", clientOrderId: "signal-1", instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2, status: "OPEN", executionMode: "SIMULATION_ONLY" }] });
    const supabaseClient = createSupabaseMock(stored);
    const response = await executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 2, settings: settings(), supabaseClient });
    expect(supabaseClient.rpc).toHaveBeenCalledWith("open_paper_trading_position", expect.objectContaining({ p_account_id: "account-1", p_client_order_id: "signal-1", p_instrument: "EURUSD", p_direction: "BUY", p_entry_price: 1.1, p_quantity: 2 }));
    expect(response).toMatchObject({ executionStatus: "EXECUTED", position: { id: "db-position-1", clientOrderId: "signal-1" }, account: stored });
  });

  it("reports a Supabase persistence error without falling back to memory", async () => {
    const account = persistentAccount();
    const supabaseClient = createSupabaseMock(null, { message: "database unavailable" });
    const response = await executeStrategySignalPersisted({ account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings(), supabaseClient });
    expect(supabaseClient.rpc).toHaveBeenCalledTimes(1);
    expect(response).toMatchObject({ executionStatus: "FAILED", account, reason: "Opening paper-trading position failed: database unavailable", position: null });
    expect(account.positions).toEqual([]);
  });

  it("does not call persistence when signal validation or risk checks reject the order", async () => {
    const account = persistentAccount({ currentExposure: 190, currentBalance: 1000 });
    const supabaseClient = createSupabaseMock(account);
    const invalid = await executeStrategySignalPersisted({ account, signal: signal({ signal: "HOLD" }), entryPrice: 1, quantity: 1, settings: settings(), supabaseClient });
    const riskRejected = await executeStrategySignalPersisted({ account, signal: signal({ signalId: "signal-2" }), entryPrice: 1, quantity: 1, settings: settings(), supabaseClient });
    expect(invalid.executionStatus).toBe("REJECTED");
    expect(riskRejected.executionStatus).toBe("REJECTED");
    expect(supabaseClient.rpc).not.toHaveBeenCalled();
  });

  it("fails closed if the persistence response omits the created position", async () => {
    const account = persistentAccount();
    const supabaseClient = createSupabaseMock(persistentAccount());
    const response = await executeStrategySignal({ account, signal: signal(), entryPrice: 1.1, quantity: 1, settings: settings(), supabaseClient });
    expect(response.executionStatus).toBe("FAILED");
    expect(response.reason).toMatch(/verify database state before retrying/);
    expect(response.account).toBe(account);
  });
});
