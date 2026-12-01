import { describe, expect, it } from "vitest";
import { calculatePositionSize, validateRiskSettings, checkSimulationRisk } from "./risk-manager";

const settings = { maxOpenPositions: 3, maxDailyLossPercent: 2, maxDrawdownPercent: 5, maxExposurePercent: 20 };
const account = { settings, startingBalance: 10000, currentBalance: 10000, dailyStartingBalance: 10000, currentExposure: 500, openPositions: 1 };

describe("Simulation risk manager", () => {
  it("validates settings and position sizing using absolute price distance", () => {
    expect(validateRiskSettings(settings).valid).toBe(true);
    expect(validateRiskSettings({ ...settings, maxOpenPositions: 0 }).valid).toBe(false);
    expect(calculatePositionSize({ balance: 10000, riskPercent: 1, entryPrice: 100, stopPrice: 95 })).toMatchObject({ valid: true, quantity: 20, riskAmount: 100 });
    expect(calculatePositionSize({ balance: 10000, riskPercent: 1, entryPrice: 100, stopPrice: 100 }).valid).toBe(false);
  });
  it("allows accounts within limits and blocks loss, drawdown, exposure, or position limits", () => {
    expect(checkSimulationRisk(account).allowed).toBe(true);
    expect(checkSimulationRisk({ ...account, currentBalance: 9799 }).allowed).toBe(false);
    expect(checkSimulationRisk({ ...account, currentBalance: 9499 }).allowed).toBe(false);
    expect(checkSimulationRisk({ ...account, currentExposure: 2001 }).allowed).toBe(false);
    expect(checkSimulationRisk({ ...account, openPositions: 3 }).allowed).toBe(false);
  });
  it("rejects malformed account values and invalid settings", () => {
    expect(checkSimulationRisk({ ...account, currentBalance: 0 }).allowed).toBe(false);
    expect(checkSimulationRisk({ ...account, settings: null }).allowed).toBe(false);
    expect(checkSimulationRisk({ ...account, currentExposure: NaN }).allowed).toBe(false);
  });
});
