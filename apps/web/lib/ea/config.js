
export const EA_CONFIG = Object.freeze({
  name: "CASSIUS EA SUITE",
  version: "1.0.0",

  environment: "simulation",

  market: {
    type: "forex",
    platform: "MT5",
    timeframe: "M5",

    pairs: Object.freeze([
      "EURUSD",
      "GBPUSD",
      "USDJPY",
      "AUDUSD",
      "USDCAD"
    ])
  },

  architecture: "multi",

  modules: Object.freeze({
    strategyResearch: true,
    marketData: true,
    backtesting: true,
    paperTrading: true,
    riskManagement: true,
    analytics: true,
    liveExecution: false
  }),

  simulation: Object.freeze({
    initialBalance: 10000,
    currency: "USD"
  })
});

export function validateEAConfig(config = EA_CONFIG) {
  const errors = [];

  if (!config.name) {
    errors.push("EA name is required.");
  }

  if (!config.version) {
    errors.push("EA version is required.");
  }

  if (!config.market) {
    errors.push("Market configuration is required.");
  }

  if (!config.market?.pairs?.length) {
    errors.push("At least one trading pair is required.");
  }

  if (!config.market?.timeframe) {
    errors.push("Market timeframe is required.");
  }

  if (config.environment !== "simulation") {
    errors.push("Only simulation mode is supported.");
  }

  if (config.modules?.liveExecution !== false) {
    errors.push("Live execution must remain disabled.");
  }

  if (
    !Number.isFinite(config.simulation?.initialBalance) ||
    config.simulation.initialBalance <= 0
  ) {
    errors.push("Simulation balance must be positive.");
  }

  return {
    valid: errors.length === 0,
    errors
  };
}
