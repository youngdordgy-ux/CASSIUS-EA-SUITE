import { describe, expect, it, vi } from "vitest";
import { createPersistentPaperTradingStore } from "./paper-trading-persistence";

const account = {
  id: "account-1", executionMode: "SIMULATION_ONLY", startingBalance: 10000,
  currentBalance: 10000, currentExposure: 0, openPositions: 0, positions: [], tradeHistory: [],
};

describe("Persistent paper account initialization", () => {
  it("initializes or retrieves the authenticated account through the atomic RPC", async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: account, error: null }) };
    const store = createPersistentPaperTradingStore(client);

    await expect(store.getOrCreateAccount()).resolves.toEqual(account);
    expect(client.rpc).toHaveBeenCalledWith("get_or_create_paper_trading_account", {
      p_initial_balance: 10000,
      p_settings: expect.objectContaining({ maxOpenPositions: 3 }),
    });
  });

  it("fails closed when the account initialization RPC fails", async () => {
    const client = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "permission denied" } }) };
    const store = createPersistentPaperTradingStore(client);

    await expect(store.getOrCreateAccount()).rejects.toThrow(
      "Loading or initializing paper-trading account failed: permission denied",
    );
    expect(client.rpc).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid initial balances without issuing an RPC", async () => {
    const client = { rpc: vi.fn() };
    const store = createPersistentPaperTradingStore(client);

    await expect(store.getOrCreateAccount({ initialBalance: Infinity })).rejects.toThrow("finite and positive");
    expect(client.rpc).not.toHaveBeenCalled();
  });
});
