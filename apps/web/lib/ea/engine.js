
import { validateCandle } from "./market-data";
import { evaluateStrategy } from "./strategy-engine";
import { checkSimulationRisk } from "./risk-manager";

const DEFAULT_RISK_SETTINGS = {
  maxOpenPositions: 3,
  maxDailyLossPercent: 2,
  maxDrawdownPercent: 5,
  maxExposurePercent: 20,
};

export function evaluateEA({
  candles,
  strategySettings = {},
  riskSettings = {},
  account = {},
}) {
  if (!Array.isArray(candles) || candles.length === 0) {
    throw new Error("Market data is required.");
  }

  const validatedCandles = candles.map((candle) => {
    const result = validateCandle(candle);

    if (!result.valid) {
      throw new Error(result.errors.join(" "));
    }

    return result.candle;
  });

  const instrument = validatedCandles[0].instrument;
  const timeframe = validatedCandles[0].timeframe;

  if (
    validatedCandles.some(
      (candle) =>
        candle.instrument !== instrument ||
        candle.timeframe !== timeframe
    )
  ) {
    throw new Error(
      "All candles must have the same instrument and timeframe."
    );
  }

  const sortedCandles = [...validatedCandles].sort(
    (a, b) =>
      new Date(a.open_time).getTime() -
      new Date(b.open_time).getTime()
  );

  const strategyResult = evaluateStrategy(
    sortedCandles,
    strategySettings
  );

  if (strategyResult.signal === "HOLD") {
    return {
      instrument,
      timeframe,
      signal: "HOLD",
      reason: strategyResult.reason,
      executionMode: "SIMULATION_ONLY",
      approved: false,
    };
  }

  const riskResult = checkSimulationRisk({
    settings: {
      ...DEFAULT_RISK_SETTINGS,
      ...riskSettings,
    },
    startingBalance: account.startingBalance,
    currentBalance: account.currentBalance,
    dailyStartingBalance: account.dailyStartingBalance,
    currentExposure: account.currentExposure ?? 0,
    openPositions: account.openPositions ?? 0,
  });

  if (!riskResult.allowed) {
    return {
      instrument,
      timeframe,
      signal: "HOLD",
      originalSignal: strategyResult.signal,
      reason: "Simulation risk checks blocked this signal.",
      riskReasons: riskResult.reasons,
      executionMode: "SIMULATION_ONLY",
      approved: false,
    };
  }

  return {
    instrument,
    timeframe,
    signal: strategyResult.signal,
    reason: strategyResult.reason,
    riskMetrics: riskResult.metrics,
    executionMode: "SIMULATION_ONLY",
    approved: true,
    orderSubmitted: false,
  };
}
