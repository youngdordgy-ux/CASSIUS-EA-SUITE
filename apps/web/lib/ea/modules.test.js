import { describe, expect, it } from "vitest";
import { EA_CONFIG, validateEAConfig } from "./config";
import { evaluateEA } from "./engine";
import { validateCandle } from "./market-data";
import { evaluateStrategy } from "./strategy-engine";
import { validateRiskSettings, checkSimulationRisk } from "./risk-manager";
import { runBacktest } from "./backtest-engine";
import { openSimulatedPosition, closeSimulatedPosition } from "./execution-engine";

describe("CASSIUS EA suite modules", () => {
  it("loads all public modules", () => {
    expect(typeof validateCandle).toBe("function");
    expect(typeof evaluateStrategy).toBe("function");
    expect(typeof validateRiskSettings).toBe("function");
    expect(typeof checkSimulationRisk).toBe("function");
    expect(typeof runBacktest).toBe("function");
    expect(typeof openSimulatedPosition).toBe("function");
    expect(typeof closeSimulatedPosition).toBe("function");
    expect(typeof evaluateEA).toBe("function");
    expect(EA_CONFIG).toBeDefined();
    expect(typeof validateEAConfig).toBe("function");
  });
});
