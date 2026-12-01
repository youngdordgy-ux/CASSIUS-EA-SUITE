import { describe, expect, it } from "vitest";
import { EA_CONFIG, getInstrument, isSupportedTimeframe, SUPPORTED_INSTRUMENTS, validateEAConfig } from "./config";

describe("EA configuration", () => {
  it("keeps live execution disabled and simulation configured", () => {
    expect(EA_CONFIG.environment).toBe("simulation");
    expect(EA_CONFIG.modules.liveExecution).toBe(false);
    expect(EA_CONFIG.simulation.initialBalance).toBeGreaterThan(0);
    expect(validateEAConfig()).toEqual({ valid: true, errors: [] });
  });

  it("describes all supported Forex and crypto instruments", () => {
    expect(SUPPORTED_INSTRUMENTS.map(({ symbol }) => symbol)).toEqual([
      "EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDZAR", "BTCUSD",
    ]);
    expect(getInstrument("USDZAR")).toMatchObject({ assetClass: "forex", baseCurrency: "USD", quoteCurrency: "ZAR", supported: true });
    expect(getInstrument("BTCUSD")).toMatchObject({ assetClass: "cryptocurrency", baseCurrency: "BTC", quoteCurrency: "USD", supported: true });
  });

  it("defines supported timeframes without claiming provider connectivity", () => {
    for (const timeframe of ["M1", "M5", "M15", "M30", "H1", "H4", "D1"]) expect(isSupportedTimeframe(timeframe)).toBe(true);
    expect(EA_CONFIG.market.providerConfigured).toBe(false);
  });

  it("rejects unsafe configuration", () => {
    expect(validateEAConfig({ ...EA_CONFIG, modules: { ...EA_CONFIG.modules, liveExecution: true } }).valid).toBe(false);
    expect(validateEAConfig({ ...EA_CONFIG, simulation: { initialBalance: 0 } }).valid).toBe(false);
  });
});
