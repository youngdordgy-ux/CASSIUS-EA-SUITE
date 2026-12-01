
import { describe, it, expect } from "vitest";

import { validateCandle } from "./market-data";
import { evaluateStrategy } from "./strategy-engine";

import {
  validateRiskSettings,
  checkSimulationRisk
} from "./risk-manager";

import { runBacktest } from "./backtest-engine";

import {
  openSimulatedPosition,
  closeSimulatedPosition
} from "./execution-engine";

import { evaluateEA } from "./engine";
import { EA_CONFIG, validateEAConfig } from "./config";

describe("CASSIUS EA SUITE modules", () => {
  it("loads the market data validator", () => {
    expect(typeof validateCandle).toBe("function");
  });

  it("loads the strategy engine", () => {
    expect(typeof evaluateStrategy).toBe("function");
  });

  it("loads the risk manager", () => {
    expect(typeof validateRiskSettings).toBe("function");
    expect(typeof checkSimulationRisk).toBe("function");
  });

  it("loads the backtesting engine", () => {
    expect(typeof runBacktest).toBe("function");
  });

  it("loads the simulation execution engine", () => {
    expect(typeof openSimulatedPosition).toBe("function");
    expect(typeof closeSimulatedPosition).toBe("function");
  });

  it("loads the main EA engine", () => {
    expect(typeof evaluateEA).toBe("function");
  });

  it("loads the EA configuration", () => {
    expect(EA_CONFIG).toBeDefined();
    expect(typeof validateEAConfig).toBe("function");
  });
});
