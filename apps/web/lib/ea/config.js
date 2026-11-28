
export const EA_CONFIG = {
  name: "CASSIUS EA SUITE",
  version: "0.1.0",
  platform: "MT5",
  executionMode: "SIMULATION_ONLY",

  instruments: [
    "EURUSD",
    "GBPUSD",
    "USDJPY",
    "AUDUSD",
    "USDCAD",
  ],

  timeframes: [
    "M1",
    "M5",
    "M15",
    "M30",
    "H1",
    "H4",
    "D1",
  ],

  strategy: {
    name: "SMA_CROSSOVER",
    fastPeriod: 10,
    slowPeriod: 30,
  },

  risk: {
    maxOpenPositions: 3,
    maxDailyLossPercent: 2,
    maxDrawdownPercent: 5,
    maxExposurePercent: 20,
  },

  account: {
    startingBalance: 10000,
    currency: "USD",
  },
};

export function validateEAConfig(config = EA_CONFIG) {
  const errors = [];

  if (!config.name || !config.version) {
    errors.push("EA identity configuration is missing.");
  }

  if (config.executionMode !== "SIMULATION_ONLY") {
    errors.push("Unsupported execution mode.");
  }

  if (
    !Array.isArray(config.instruments) ||
    config.instruments.length === 0
  ) {
    errors.push("At least one instrument is required.");
  }

  if (
    !Array.isArray(config.timeframes) ||
    config.timeframes.length === 0
  ) {
    errors.push("At least one timeframe is required.");
  }

  const { fastPeriod, slowPeriod } = config.strategy || {};

  if (
    !Number.isInteger(fastPeriod) ||
    !Number.isInteger(slowPeriod) ||
    fastPeriod < 2 ||
    slowPeriod <= fastPeriod
  ) {
    errors.push("Invalid strategy configuration.");
  }

  if (
    !Number.isFinite(config.account?.startingBalance) ||
    config.account.startingBalance <= 0
  ) {
    errors.push("Invalid virtual starting balance.");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
