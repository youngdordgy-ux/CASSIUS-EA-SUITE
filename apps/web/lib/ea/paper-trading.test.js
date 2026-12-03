import { describe, expect, it, vi } from "vitest";
import {
  closePaperPosition,
  createPaperTradingAccount,
  openPaperPosition,
} from "./paper-trading";

const buyOrder = (overrides = {}) => ({
  clientOrderId: "order-1",
  instrument: "EURUSD",
  direction: "BUY",
  entryPrice: 1.1,
  quantity: 2,
  ...overrides,
});

describe("Simulation-only paper trading", () => {
  it("opens a simulated order after risk checks and leaves the source account unchanged", () => {
    vi.stubGlobal("crypto", { randomUUID: () => "position-1" });
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const opened = openPaperPosition({ account, order: buyOrder() });

    expect(opened).toMatchObject({
      executionMode: "SIMULATION_ONLY",
      currentBalance: 1000,
      currentExposure: 2.2,
      openPositions: 1,
      positions: [{ id: "position-1", clientOrderId: "order-1", direction: "BUY", status: "OPEN" }],
    });
    expect(account).toMatchObject({ currentBalance: 1000, currentExposure: 0, openPositions: 0, positions: [] });
  });

  it("realizes buy and sell P&L into balance and consistently closes records", () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValueOnce("buy-position").mockReturnValueOnce("sell-position") });
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const withBuy = openPaperPosition({ account, order: buyOrder() });
    const withClosedBuy = closePaperPosition({ account: withBuy, positionId: "buy-position", exitPrice: 1.2 });
    expect(withClosedBuy).toMatchObject({ currentBalance: 1000.2, currentExposure: 0, openPositions: 0 });
    expect(withClosedBuy.positions[0]).toMatchObject({ status: "CLOSED", simulatedPnl: expect.closeTo(0.2) });

    const withSell = openPaperPosition({ account: withClosedBuy, order: buyOrder({ clientOrderId: "order-2", direction: "SELL", entryPrice: 1.2, quantity: 2 }) });
    const withClosedSell = closePaperPosition({ account: withSell, positionId: "sell-position", exitPrice: 1.1 });
    expect(withClosedSell.currentBalance).toBeCloseTo(1000.4);
    expect(withClosedSell.positions[1].simulatedPnl).toBeCloseTo(0.2);
    expect(withClosedSell.positions.every(({ status }) => status === "CLOSED")).toBe(true);
  });

  it("rejects malformed, unsupported, or repeated simulated orders without mutating account", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    expect(() => openPaperPosition({ account, order: buyOrder({ direction: "HOLD" }) })).toThrow("Direction must be BUY or SELL.");
    expect(() => openPaperPosition({ account, order: buyOrder({ instrument: "UNKNOWN" }) })).toThrow("A supported instrument is required.");
    expect(() => openPaperPosition({ account, order: buyOrder({ clientOrderId: " " }) })).toThrow("client order ID");

    const opened = openPaperPosition({ account, order: buyOrder() });
    expect(() => openPaperPosition({ account: opened, order: buyOrder() })).toThrow("Duplicate simulated order.");
    expect(account.positions).toEqual([]);
  });

  it("blocks orders when risk limits are reached and validates risk settings", () => {
    const account = createPaperTradingAccount({ initialBalance: 10, settings: { maxOpenPositions: 1, maxDailyLossPercent: 2, maxDrawdownPercent: 5, maxExposurePercent: 20 } });
    expect(() => openPaperPosition({ account, order: buyOrder({ entryPrice: 10, quantity: 1 }) })).toThrow("risk management");
    expect(() => createPaperTradingAccount({ initialBalance: 100, settings: { maxOpenPositions: 0 } })).toThrow("risk settings");
  });

  it("rejects invalid closes and inconsistent account records", () => {
    const account = createPaperTradingAccount({ initialBalance: 1000 });
    const opened = openPaperPosition({ account, order: buyOrder() });
    expect(() => closePaperPosition({ account: opened, positionId: "missing", exitPrice: 1.2 })).toThrow("open paper-trading position");
    expect(() => closePaperPosition({ account: opened, positionId: opened.positions[0].id, exitPrice: 0 })).toThrow("Invalid exit price.");
    expect(() => openPaperPosition({ account: { ...opened, currentExposure: 0 }, order: buyOrder({ clientOrderId: "next" }) })).toThrow("inconsistent");
  });
});
