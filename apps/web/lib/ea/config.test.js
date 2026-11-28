import { describe, it, expect } from "vitest";
import { EA_CONFIG, validateEAConfig } from "./config";

describe("EA configuration", () => {
  it("should contain the correct project identity", () => {
    expect(EA_CONFIG.name).toBe("CASSIUS EA SUITE");
    expect(EA_CONFIG.version).toBe("0.1.0");
    expect(EA_CONFIG.platform).toBe("MT5");
  });

  it("should use simulation-only execution", () => {
    expect(EA_CONFIG.executionMode).toBe("SIMULATION_ONLY");
  });

  it("should contain the supported instruments", () => {
    expect(EA_CONFIG.instruments).toEqual([
      "EURUSD",
      "GBPUSD",
      "USDJPY",
      "AUDUSD",
      "USDCAD",
    ]);
  });

  it("should contain the supported timeframes", () => {
    expect(EA_CONFIG.timeframes).toContain("M5");
    expect(EA_CONFIG.timeframes).toContain("H1");
  });

  it("should have valid default strategy settings", () => {
    expect(EA_CONFIG.strategy.name).toBe("SMA_CROSSOVER");
    expect(EA_CONFIG.strategy.fastPeriod).toBe(10);
    expect(EA_CONFIG.strategy.slowPeriod).toBe(30);
  });

  it("should have valid default risk settings", () => {
    expect(EA_CONFIG.risk.maxOpenPositions).toBe(3);
    expect(EA_CONFIG.risk.maxDailyLossPercent).toBe(2);
    expect(EA_CONFIG.risk.maxDrawdownPercent).toBe(5);
    expect(EA_CONFIG.risk.maxExposurePercent).toBe(20);
  });

  it("should have a valid virtual starting balance", () => {
    expect(EA_CONFIG.account.startingBalance).toBe(10000);
    expect(EA_CONFIG.account.currency).toBe("USD");
  });

  it("should accept the default configuration", () => {
    const result = validateEAConfig();

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("should reject a missing project identity", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      name: "",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "EA identity configuration is missing."
    );
  });

  it("should reject an unsupported execution mode", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      executionMode: "LIVE",
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain("Unsupported execution mode.");
  });

  it("should reject an empty instruments list", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      instruments: [],
    });

    expect(result.valid).toBe(false);
  });

  it("should reject an empty timeframes list", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      timeframes: [],
    });

    expect(result.valid).toBe(false);
  });

  it("should reject invalid strategy periods", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      strategy: {
        name: "SMA_CROSSOVER",
        fastPeriod: 30,
        slowPeriod: 10,
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid strategy configuration."
    );
  });

  it("should reject an invalid virtual starting balance", () => {
    const result = validateEAConfig({
      ...EA_CONFIG,
      account: {
        startingBalance: 0,
        currency: "USD",
      },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Invalid virtual starting balance."
    );
  });
});
