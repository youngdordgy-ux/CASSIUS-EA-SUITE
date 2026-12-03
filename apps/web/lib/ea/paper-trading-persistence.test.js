import { describe, expect, it, vi } from "vitest";
import { createPersistentPaperTradingStore } from "./paper-trading-persistence";

const account = { id: "account-1", executionMode: "SIMULATION_ONLY", currentBalance: 10000, availableBalance: 10000, currentExposure: 0, positions: [], tradeHistory: [] };
const createClient = (data = account, error = null) => ({ rpc: vi.fn().mockResolvedValue({ data, error }) });

describe("Persistent paper-trading store", () => {
  it("creates, retrieves, opens and closes via atomic database RPCs", async () => {
    const client = createClient(account);
    const store = createPersistentPaperTradingStore(client);
    await expect(store.createAccount({ initialBalance: 10000 })).resolves.toEqual(account);
    await expect(store.getAccount({ accountId: "account-1", markPrices: { EURUSD: 1.1 } })).resolves.toEqual(account);
    await expect(store.openPosition({
      accountId: "account-1",
      order: { clientOrderId: "signal-1", instrument: "EURUSD", direction: "BUY", entryPrice: 1.1, quantity: 2 },
      maximumSimulatedExposure: 5000,
      maximumOpenPositions: 3,
    })).resolves.toEqual(account);
    await expect(store.closePosition({ accountId: "account-1", positionId: "position-1", exitPrice: 1.2 })).resolves.toEqual(account);

    expect(client.rpc.mock.calls.map(([name]) => name)).toEqual([
      "create_paper_trading_account",
      "get_paper_trading_account",
      "open_paper_trading_position",
      "close_paper_trading_position",
    ]);
    expect(client.rpc.mock.calls[2][1]).toMatchObject({ p_client_order_id: "signal-1", p_direction: "BUY" });
  });

  it("fails closed on database errors or empty responses without local fallback", async () => {
    const store = createPersistentPaperTradingStore(createClient(null, { message: "database unavailable" }));
    await expect(store.getAccount({ accountId: "account-1" })).rejects.toThrow("Loading paper-trading account failed: database unavailable");
    await expect(store.createAccount()).rejects.toThrow("Creating paper-trading account failed: database unavailable");
  });

  it("validates account identifiers, marks, orders and execution limits before RPC", async () => {
    const client = createClient();
    const store = createPersistentPaperTradingStore(client);
    await expect(store.getAccount({ accountId: "", markPrices: {} })).rejects.toThrow("account ID is required");
    await expect(store.getAccount({ accountId: "a", markPrices: { EURUSD: NaN } })).rejects.toThrow("Mark prices");
    await expect(store.openPosition({ accountId: "a", order: {}, maximumSimulatedExposure: 0, maximumOpenPositions: 1 })).rejects.toThrow("execution limits");
    await expect(store.closePosition({ accountId: "a", positionId: "p", exitPrice: Infinity })).rejects.toThrow("Exit price");
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("requires an authenticated Supabase-compatible client", () => {
    expect(() => createPersistentPaperTradingStore(null)).toThrow("authenticated Supabase client");
  });
});
