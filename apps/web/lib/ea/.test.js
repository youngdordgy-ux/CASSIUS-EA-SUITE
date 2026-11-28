
import { describe, it, expect } from "vitest";

import { validateCandle } from "./marketData";
import { evaluateStrategy } from "./strategyEngine";

import {
  validateRiskSettings,
  checkSimulationRisk
} from "./riskManager";

import { runBacktest } from "./backtestEngine";

import {
  openSimulatedPosition,
  closeSimulatedPosition
} from "./executionEngine";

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
