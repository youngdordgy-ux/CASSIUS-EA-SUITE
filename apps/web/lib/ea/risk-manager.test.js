
import { describe, it, expect } from "vitest";

import {
  validateRiskSettings,
  checkSimulationRisk,
} from "./risk-manager";

const settings = {
  maxOpenPositions: 3,
  maxDailyLossPercent: 2,
  maxDrawdownPercent: 5,
  maxExposurePercent: 20,
};

const normalAccount = {
  settings,
  startingBalance: 10000,
  currentBalance: 10000,
  dailyStartingBalance: 10000,
  currentExposure: 500,
  openPositions: 1,
};

describe("Risk manager", () => {
  it("accepts valid risk settings", () => {
    const result = validateRiskSettings(settings);

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it("rejects invalid maximum positions", () => {
    const result = validateRiskSettings({
      ...settings,
      maxOpenPositions: 0,
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid maximum open positions."
    );
  });

  it("rejects invalid risk percentages", () => {
    const result = validateRiskSettings({
      ...settings,
      maxDailyLossPercent: 101,
    });

    expect(result.valid).toBe(false);
  });

  it("allows an account within all simulation limits", () => {
    const result = checkSimulationRisk(normalAccount);

    expect(result.allowed).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });

  it("blocks when the daily loss limit is reached", () => {
    const result = checkSimulationRisk({
      ...normalAccount,
      currentBalance: 9800,
      dailyStartingBalance: 10000,
    });

    expect(result.allowed).toBe(false);
    expect(result.reasons).toContain(
      "Daily simulation loss limit reached."
    );
  });

  it("blocks when the drawdown limit is reached", () => {
    const result = checkSimulationRisk({
      ...normalAccount,
      currentBalance: 9500,
    });

    expect(result.allowed).toBe(false);
    expect(result.reasons).toContain(
      "Simulation drawdown limit reached."
    );
  });

  it("blocks when exposure reaches the limit", () => {
    const result = checkSimulationRisk({
      ...normalAccount,
      currentExposure: 2000,
    });

    expect(result.allowed).toBe(false);
    expect(result.reasons).toContain(
      "Simulation exposure limit reached."
    );
  });

  it("blocks when maximum positions are reached", () => {
    const result = checkSimulationRisk({
      ...normalAccount,
      openPositions: 3,
    });

    expect(result.allowed).toBe(false);
    expect(result.reasons).toContain(
      "Maximum simulation positions reached."
    );
  });

  it("rejects invalid account balances", () => {
    const result = checkSimulationRisk({
      ...normalAccount,
      currentBalance: 0,
    });

    expect(result.allowed).toBe(false);
    expect(result.reasons).toContain(
      "Invalid account balance information."
    );
  });

  it("returns calculated risk metrics", () => {
    const result = checkSimulationRisk(normalAccount);

    expect(result.metrics).toBeDefined();
    expect(result.metrics.dailyLossPercent).toBe(0);
    expect(result.metrics.drawdownPercent).toBe(0);
    expect(result.metrics.exposurePercent).toBe(5);
  });
});
