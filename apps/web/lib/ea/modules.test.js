import { describe, expect, it } from "vitest";
import { EA_CONFIG, validateEAConfig } from "./config";
import { evaluateEA } from "./engine";
import { validateCandle } from "./market-data";
import { evaluateStrategy } from "./strategy-engine";
import { validateRiskSettings, checkSimulationRisk, calculatePositionSize } from "./risk-manager";
import { runBacktest, runMultiInstrumentBacktest } from "./backtest-engine";
import { openSimulatedPosition, closeSimulatedPosition } from "./execution-engine";
import { createPaperTradingAccount, openPaperPosition, closePaperPosition } from "./paper-trading";
import { executeStrategySignal, executeStrategySignalPersisted, DEFAULT_STRATEGY_EXECUTION_SETTINGS } from "./strategy-paper-execution";
import { createPersistentPaperTradingStore } from "./paper-trading-persistence";
import { createMarketDataProvider, fetchMarketCandles } from "./market-data-provider";

describe("CASSIUS EA public modules", () => {
  it("loads module exports and remains simulation-only", () => {
    for (const exported of [validateCandle, evaluateStrategy, validateRiskSettings, checkSimulationRisk, calculatePositionSize, runBacktest, runMultiInstrumentBacktest, openSimulatedPosition, closeSimulatedPosition, createPaperTradingAccount, openPaperPosition, closePaperPosition, executeStrategySignal, executeStrategySignalPersisted, createPersistentPaperTradingStore, createMarketDataProvider, fetchMarketCandles, evaluateEA, validateEAConfig]) expect(typeof exported).toBe("function");
    expect(EA_CONFIG.modules.liveExecution).toBe(false);
    expect(DEFAULT_STRATEGY_EXECUTION_SETTINGS.automaticPaperExecutionEnabled).toBe(false);
  });
});
