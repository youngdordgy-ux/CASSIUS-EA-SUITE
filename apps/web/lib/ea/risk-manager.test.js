import { describe, expect, it } from "vitest";
import { validateRiskSettings, checkSimulationRisk } from "./risk-manager";

const settings = { maxOpenPositions: 3, maxDailyLossPercent: 2, maxDrawdownPercent: 5, maxExposurePercent: 20 };
const account = { settings, startingBalance: 10000, currentBalance: 10000, dailyStartingBalance: 10000, currentExposure: 500, openPositions: 1 };

describe("Risk manager", () => {
  it("accepts valid settings", () => {
    expect(validateRiskSettings(settings).valid).toBe(true);
  });

  it("rejects invalid settings", () => {
    expect(validateRiskSettings({ ...settings, maxOpenPositions: 0 }).valid).toBe(false);
  });

  it("allows a safe account", () => {
    expect(checkSimulationRisk(account).allowed).toBe(true);
  });

  it("blocks daily loss", () => {
    expect(checkSimulationRisk({ ...account, currentBalance: 9799 }).allowed).toBe(false);
  });

  it("blocks drawdown", () => {
    expect(checkSimulationRisk({ ...account, currentBalance: 9499 }).allowed).toBe(false);
  });

  it("blocks exposure", () => {
    expect(checkSimulationRisk({ ...account, currentExposure: 2001 }).allowed).toBe(false);
  });

  it("blocks maximum positions", () => {
    expect(checkSimulationRisk({ ...account, openPositions: 3 }).allowed).toBe(false);
  });

  it("rejects invalid balances", () => {
    expect(checkSimulationRisk({ ...account, currentBalance: 0 }).allowed).toBe(false);
  });
});
