import { getInstrument, SUPPORTED_INSTRUMENTS } from "./config";
import { calculatePositionSize } from "./risk-manager";
import { openPaperPosition } from "./paper-trading";

export const DEFAULT_STRATEGY_EXECUTION_SETTINGS = Object.freeze({
  automaticPaperExecutionEnabled: false,
  supportedInstruments: Object.freeze(SUPPORTED_INSTRUMENTS.map(({ symbol }) => symbol)),
  maximumSimulatedExposure: 10000,
  maximumOpenPositions: 3,
});

const result = (executionStatus, signalId, account, details = {}) => ({
  executionStatus,
  signalId: signalId ?? null,
  account,
  position: null,
  reason: null,
  ...details,
});

function validateSettings(settings) {
  if (!settings || typeof settings !== "object" ||
      typeof settings.automaticPaperExecutionEnabled !== "boolean" ||
      !Array.isArray(settings.supportedInstruments) ||
      settings.supportedInstruments.length === 0 ||
      settings.supportedInstruments.some((symbol) => !getInstrument(symbol)) ||
      new Set(settings.supportedInstruments).size !== settings.supportedInstruments.length ||
      !Number.isFinite(settings.maximumSimulatedExposure) || settings.maximumSimulatedExposure <= 0 ||
      !Number.isInteger(settings.maximumOpenPositions) || settings.maximumOpenPositions <= 0) {
    return "Invalid strategy execution settings.";
  }
  return null;
}

/** Validates a research signal and, when explicitly enabled, submits it only to paper trading. */
export function executeStrategySignal({
  account,
  signal,
  entryPrice,
  quantity,
  stopPrice,
  riskPercent,
  settings = DEFAULT_STRATEGY_EXECUTION_SETTINGS,
} = {}) {
  const signalId = signal?.signalId ?? signal?.id;
  const executionSettingsError = validateSettings(settings);
  if (executionSettingsError) return result("REJECTED", signalId, account, { reason: executionSettingsError });
  if (!account || account.executionMode !== "SIMULATION_ONLY" ||
      !Array.isArray(account.positions) || !Number.isFinite(account.currentExposure) ||
      !Number.isInteger(account.openPositions)) {
    return result("REJECTED", signalId, account, { reason: "A valid simulation-only paper-trading account is required." });
  }
  if (!signal || typeof signalId !== "string" || !signalId.trim()) {
    return result("REJECTED", signalId, account, { reason: "A unique strategy signal ID is required." });
  }
  if (!["BUY", "SELL"].includes(signal.signal) ||
      (signal.signal === "BUY" && signal.researchSignal !== "LONG") ||
      (signal.signal === "SELL" && signal.researchSignal !== "SHORT")) {
    return result("REJECTED", signalId, account, { reason: "Only matching BUY/LONG or SELL/SHORT research signals may be executed." });
  }
  if (!getInstrument(signal.instrument) || !settings.supportedInstruments.includes(signal.instrument)) {
    return result("REJECTED", signalId, account, { reason: "Signal instrument is not enabled for paper execution." });
  }
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return result("REJECTED", signalId, account, { reason: "A finite positive simulated entry price is required." });
  }
  if (account.positions.some((position) => position.clientOrderId === signalId)) {
    return result("REJECTED", signalId, account, { reason: "Duplicate strategy signal." });
  }
  if (!settings.automaticPaperExecutionEnabled) {
    return result("DISABLED", signalId, account, { reason: "Automatic paper execution is disabled." });
  }
  if (account.openPositions >= settings.maximumOpenPositions) {
    return result("REJECTED", signalId, account, { reason: "Configured maximum simulated open positions reached." });
  }

  let resolvedQuantity = quantity;
  if (!Number.isFinite(resolvedQuantity) || resolvedQuantity <= 0) {
    const validStop = Number.isFinite(stopPrice) && stopPrice > 0 &&
      (signal.signal === "BUY" ? stopPrice < entryPrice : stopPrice > entryPrice);
    if (!validStop || !Number.isFinite(riskPercent)) {
      return result("REJECTED", signalId, account, { reason: "A valid position quantity or directional stop and risk percentage are required." });
    }
    const sizing = calculatePositionSize({
      balance: account.currentBalance,
      riskPercent,
      entryPrice,
      stopPrice,
    });
    if (!sizing.valid || !Number.isFinite(sizing.quantity) || sizing.quantity <= 0) {
      return result("REJECTED", signalId, account, { reason: `Invalid simulated position sizing: ${sizing.errors.join(" ")}` });
    }
    resolvedQuantity = sizing.quantity;
  }

  const notionalExposure = entryPrice * resolvedQuantity;
  if (!Number.isFinite(notionalExposure) || notionalExposure <= 0) {
    return result("REJECTED", signalId, account, { reason: "Simulated order exposure must be finite and positive." });
  }
  if (account.currentExposure + notionalExposure > settings.maximumSimulatedExposure) {
    return result("REJECTED", signalId, account, { reason: "Configured maximum simulated exposure would be exceeded." });
  }

  try {
    const updatedAccount = openPaperPosition({
      account,
      order: {
        clientOrderId: signalId,
        instrument: signal.instrument,
        direction: signal.signal,
        entryPrice,
        quantity: resolvedQuantity,
      },
    });
    const position = updatedAccount.positions.find(({ clientOrderId }) => clientOrderId === signalId) ?? null;
    return result("EXECUTED", signalId, updatedAccount, { position, reason: null });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown paper execution failure.";
    const status = /risk management|duplicate simulated order|duplicate simulated position ID/i.test(reason)
      ? "REJECTED"
      : "FAILED";
    return result(status, signalId, account, { reason });
  }
}
