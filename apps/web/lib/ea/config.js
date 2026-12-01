const freezeInstrument = (instrument) => Object.freeze(instrument);

export const INSTRUMENTS_BY_ASSET_CLASS = Object.freeze({
  forex: Object.freeze([
    freezeInstrument({ symbol: "EURUSD", assetClass: "forex", baseCurrency: "EUR", quoteCurrency: "USD", supported: true }),
    freezeInstrument({ symbol: "GBPUSD", assetClass: "forex", baseCurrency: "GBP", quoteCurrency: "USD", supported: true }),
    freezeInstrument({ symbol: "USDJPY", assetClass: "forex", baseCurrency: "USD", quoteCurrency: "JPY", supported: true }),
    freezeInstrument({ symbol: "AUDUSD", assetClass: "forex", baseCurrency: "AUD", quoteCurrency: "USD", supported: true }),
    freezeInstrument({ symbol: "USDCAD", assetClass: "forex", baseCurrency: "USD", quoteCurrency: "CAD", supported: true }),
    freezeInstrument({ symbol: "USDZAR", assetClass: "forex", baseCurrency: "USD", quoteCurrency: "ZAR", supported: true }),
  ]),
  cryptocurrency: Object.freeze([
    freezeInstrument({ symbol: "BTCUSD", assetClass: "cryptocurrency", baseCurrency: "BTC", quoteCurrency: "USD", supported: true }),
  ]),
});

export const SUPPORTED_INSTRUMENTS = Object.freeze(
  Object.values(INSTRUMENTS_BY_ASSET_CLASS).flat(),
);

export const SUPPORTED_TIMEFRAMES = Object.freeze(["M1", "M5", "M15", "M30", "H1", "H4", "D1"]);

export function getInstrument(symbol) {
  if (typeof symbol !== "string") return null;
  return SUPPORTED_INSTRUMENTS.find((instrument) => instrument.symbol === symbol) ?? null;
}

export function isSupportedTimeframe(timeframe) {
  return SUPPORTED_TIMEFRAMES.includes(timeframe);
}

export const EA_CONFIG = Object.freeze({
  name: "CASSIUS EA SUITE",
  version: "1.0.0",
  environment: "simulation",
  market: Object.freeze({
    type: "multi-asset",
    primaryTimeframe: "M5",
    timeframe: "M5",
    supportedTimeframes: SUPPORTED_TIMEFRAMES,
    instruments: INSTRUMENTS_BY_ASSET_CLASS,
    // Legacy Forex-only alias retained for existing callers.
    pairs: Object.freeze(INSTRUMENTS_BY_ASSET_CLASS.forex.map(({ symbol }) => symbol)),
    providerConfigured: false,
  }),
  architecture: "multi",
  modules: Object.freeze({
    strategyResearch: true,
    marketData: true,
    backtesting: true,
    paperTrading: true,
    riskManagement: true,
    analytics: true,
    liveExecution: false,
  }),
  simulation: Object.freeze({ initialBalance: 10000, currency: "USD" }),
});

export function validateEAConfig(config = EA_CONFIG) {
  const errors = [];
  if (!config || typeof config !== "object") {
    return { valid: false, errors: ["EA configuration is required."] };
  }
  if (!config.name) errors.push("EA name is required.");
  if (!config.version) errors.push("EA version is required.");
  if (!config.market) errors.push("Market configuration is required.");
  if (!config.market?.instruments || SUPPORTED_INSTRUMENTS.length === 0) {
    errors.push("At least one supported instrument is required.");
  }
  if (!config.market?.timeframe || !isSupportedTimeframe(config.market.timeframe)) {
    errors.push("A supported market timeframe is required.");
  }
  if (config.environment !== "simulation") errors.push("Only simulation mode is supported.");
  if (config.modules?.liveExecution !== false) errors.push("Live execution must remain disabled.");
  if (!Number.isFinite(config.simulation?.initialBalance) || config.simulation.initialBalance <= 0) {
    errors.push("Simulation balance must be positive.");
  }
  return { valid: errors.length === 0, errors };
}
