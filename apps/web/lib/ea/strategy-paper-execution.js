import { getInstrument, SUPPORTED_INSTRUMENTS } from "./config";
import { calculatePositionSize, checkSimulationRisk } from "./risk-manager";
import { closePaperPosition, openPaperPosition } from "./paper-trading";
import { createPersistentPaperTradingStore } from "./paper-trading-persistence";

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

const nearlyEqual = (left, right) => Number.isFinite(left) && Number.isFinite(right) &&
  Math.abs(left - right) <= Math.max(1e-8, Math.abs(right) * 1e-10);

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

function prepareSignal({ account, signal, entryPrice, quantity, stopPrice, riskPercent, settings, persistenceStore, accountId }) {
  const signalId = signal?.signalId ?? signal?.id;
  const invalidSettings = validateSettings(settings);
  if (invalidSettings) return { rejected: result("REJECTED", signalId, account, { reason: invalidSettings }) };
  if (!account || account.executionMode !== "SIMULATION_ONLY" ||
      !Array.isArray(account.positions) || !Number.isFinite(account.currentExposure) ||
      !Number.isInteger(account.openPositions)) {
    return { rejected: result("REJECTED", signalId, account, { reason: "A valid simulation-only paper-trading account is required." }) };
  }
  if (persistenceStore !== undefined &&
      (!persistenceStore || typeof persistenceStore.openPosition !== "function" ||
       typeof (accountId ?? account.id) !== "string" || !(accountId ?? account.id).trim() ||
       (account.id && accountId && account.id !== accountId))) {
    return { rejected: result("REJECTED", signalId, account, { reason: "A matching persistent account and paper-trading store are required." }) };
  }
  if (!signal || typeof signalId !== "string" || !signalId.trim()) {
    return { rejected: result("REJECTED", signalId, account, { reason: "A unique strategy signal ID is required." }) };
  }
  if (!["BUY", "SELL"].includes(signal.signal) ||
      (signal.signal === "BUY" && signal.researchSignal !== "LONG") ||
      (signal.signal === "SELL" && signal.researchSignal !== "SHORT")) {
    return { rejected: result("REJECTED", signalId, account, { reason: "Only matching BUY/LONG or SELL/SHORT research signals may be executed." }) };
  }
  if (!getInstrument(signal.instrument) || !settings.supportedInstruments.includes(signal.instrument)) {
    return { rejected: result("REJECTED", signalId, account, { reason: "Signal instrument is not enabled for paper execution." }) };
  }
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return { rejected: result("REJECTED", signalId, account, { reason: "A finite positive simulated entry price is required." }) };
  }
  const priorRecords = [...account.positions, ...(Array.isArray(account.tradeHistory) ? account.tradeHistory : [])];
  if (priorRecords.some((position) => position.clientOrderId === signalId)) {
    return { rejected: result("REJECTED", signalId, account, { reason: "Duplicate strategy signal." }) };
  }
  if (!settings.automaticPaperExecutionEnabled) {
    return { rejected: result("DISABLED", signalId, account, { reason: "Automatic paper execution is disabled." }) };
  }
  if (account.openPositions >= settings.maximumOpenPositions) {
    return { rejected: result("REJECTED", signalId, account, { reason: "Configured maximum simulated open positions reached." }) };
  }

  let resolvedQuantity = quantity;
  if (!Number.isFinite(resolvedQuantity) || resolvedQuantity <= 0) {
    const validStop = Number.isFinite(stopPrice) && stopPrice > 0 &&
      (signal.signal === "BUY" ? stopPrice < entryPrice : stopPrice > entryPrice);
    if (!validStop || !Number.isFinite(riskPercent)) {
      return { rejected: result("REJECTED", signalId, account, { reason: "A valid position quantity or directional stop and risk percentage are required." }) };
    }
    const sizing = calculatePositionSize({ balance: account.currentBalance, riskPercent, entryPrice, stopPrice });
    if (!sizing.valid || !Number.isFinite(sizing.quantity) || sizing.quantity <= 0) {
      return { rejected: result("REJECTED", signalId, account, { reason: `Invalid simulated position sizing: ${sizing.errors.join(" ")}` }) };
    }
    resolvedQuantity = sizing.quantity;
  }

  const notionalExposure = entryPrice * resolvedQuantity;
  if (!Number.isFinite(notionalExposure) || notionalExposure <= 0) {
    return { rejected: result("REJECTED", signalId, account, { reason: "Simulated order exposure must be finite and positive." }) };
  }
  if (account.currentExposure + notionalExposure > settings.maximumSimulatedExposure) {
    return { rejected: result("REJECTED", signalId, account, { reason: "Configured maximum simulated exposure would be exceeded." }) };
  }
  const risk = checkSimulationRisk({
    ...account,
    currentExposure: account.currentExposure + notionalExposure,
    openPositions: account.openPositions + 1,
  });
  if (!risk.allowed) {
    return { rejected: result("REJECTED", signalId, account, { reason: `Simulated order blocked by risk management: ${risk.reasons.join(" ")}` }) };
  }

  return {
    signalId,
    account,
    order: { clientOrderId: signalId, instrument: signal.instrument, direction: signal.signal, entryPrice, quantity: resolvedQuantity },
    accountId: accountId ?? account.id,
    notionalExposure,
  };
}

function classifyFailure(error) {
  const reason = error instanceof Error ? error.message : "Unknown paper execution failure.";
  const status = /risk management|risk limit|duplicate simulated order|duplicate simulated position ID|unique_paper_order|already closed|open paper-trading position/i.test(reason)
    ? "REJECTED"
    : "FAILED";
  return { status, reason };
}

function resolveStore({ persistenceStore, supabaseClient }) {
  if (persistenceStore && supabaseClient) throw new Error("Provide either persistenceStore or supabaseClient, not both.");
  return persistenceStore ?? (supabaseClient ? createPersistentPaperTradingStore(supabaseClient) : null);
}

function validateOpenedAccount(persistedAccount, prepared) {
  if (!persistedAccount || persistedAccount.executionMode !== "SIMULATION_ONLY" ||
      persistedAccount.id !== prepared.accountId || !Array.isArray(persistedAccount.positions)) {
    throw new Error("Persistent paper execution returned an invalid account record; verify database state before retrying.");
  }
  const position = persistedAccount.positions.find(({ clientOrderId }) => clientOrderId === prepared.signalId) ?? null;
  if (!position || position.status !== "OPEN" || typeof position.id !== "string" || !position.id ||
      position.instrument !== prepared.order.instrument || position.direction !== prepared.order.direction ||
      !nearlyEqual(position.entryPrice, prepared.order.entryPrice) || !nearlyEqual(position.quantity, prepared.order.quantity) ||
      !nearlyEqual(persistedAccount.currentBalance, prepared.account.currentBalance) ||
      persistedAccount.openPositions !== prepared.account.openPositions + 1 ||
      !nearlyEqual(persistedAccount.currentExposure, prepared.account.currentExposure + prepared.notionalExposure)) {
    throw new Error("Persistent paper execution returned inconsistent account or position records; verify database state before retrying.");
  }
  return position;
}

/** Execute eligible signals in memory by default, or persist with the supplied authenticated Supabase client/store. */
export function executeStrategySignal({
  account, signal, entryPrice, quantity, stopPrice, riskPercent,
  settings = DEFAULT_STRATEGY_EXECUTION_SETTINGS,
  persistenceStore, supabaseClient, accountId,
} = {}) {
  let store;
  try {
    store = resolveStore({ persistenceStore, supabaseClient });
  } catch (error) {
    const failure = classifyFailure(error);
    return result(failure.status, signal?.signalId ?? signal?.id, account, { reason: failure.reason });
  }

  const prepared = prepareSignal({ account, signal, entryPrice, quantity, stopPrice, riskPercent, settings, persistenceStore: store, accountId });
  if (prepared.rejected) return prepared.rejected;

  if (store) {
    return (async () => {
      try {
        const persistedAccount = await store.openPosition({
          accountId: prepared.accountId,
          order: prepared.order,
          maximumSimulatedExposure: settings.maximumSimulatedExposure,
          maximumOpenPositions: settings.maximumOpenPositions,
        });
        const position = validateOpenedAccount(persistedAccount, prepared);
        return result("EXECUTED", prepared.signalId, persistedAccount, { position, reason: null });
      } catch (error) {
        const failure = classifyFailure(error);
        return result(failure.status, prepared.signalId, prepared.account, { reason: failure.reason });
      }
    })();
  }

  try {
    const updatedAccount = openPaperPosition({ account: prepared.account, order: prepared.order });
    const position = updatedAccount.positions.find(({ clientOrderId }) => clientOrderId === prepared.signalId) ?? null;
    return result("EXECUTED", prepared.signalId, updatedAccount, { position, reason: null });
  } catch (error) {
    const failure = classifyFailure(error);
    return result(failure.status, prepared.signalId, prepared.account, { reason: failure.reason });
  }
}

/** Persistently closes an existing simulated position and verifies returned account ledger consistency. */
export async function closeStrategyPaperPosition({ account, positionId, exitPrice, persistenceStore, supabaseClient, accountId } = {}) {
  const resolvedId = accountId ?? account?.id;
  if (!account || account.executionMode !== "SIMULATION_ONLY" || !Array.isArray(account.positions) ||
      typeof resolvedId !== "string" || !resolvedId.trim() || (account?.id && accountId && account.id !== accountId)) {
    return result("REJECTED", positionId, account, { reason: "A matching persistent simulation account is required." });
  }
  let store;
  try {
    store = resolveStore({ persistenceStore, supabaseClient });
    if (!store || typeof store.closePosition !== "function") throw new Error("A persistent paper-trading store is required.");
  } catch (error) {
    const failure = classifyFailure(error);
    return result("REJECTED", positionId, account, { reason: failure.reason });
  }

  const position = account.positions.find((item) => item.id === positionId && item.status === "OPEN");
  if (!position) return result("REJECTED", positionId, account, { reason: "An open persisted paper position is required." });
  if (!Number.isFinite(exitPrice) || exitPrice <= 0) {
    return result("REJECTED", positionId, account, { reason: "Exit price must be finite and positive." });
  }
  const simulatedPnl = (position.direction === "BUY" ? exitPrice - position.entryPrice : position.entryPrice - exitPrice) * position.quantity;
  if (!Number.isFinite(simulatedPnl)) return result("REJECTED", positionId, account, { reason: "Simulated P&L must be finite." });

  try {
    const persistedAccount = await store.closePosition({ accountId: resolvedId, positionId, exitPrice });
    const closedPosition = (Array.isArray(persistedAccount?.closedPositions) ? persistedAccount.closedPositions : [])
      .find((item) => item.id === positionId) ??
      (Array.isArray(persistedAccount?.tradeHistory) ? persistedAccount.tradeHistory.find((item) => item.id === positionId) : null);
    const expectedExposure = account.currentExposure - position.entryPrice * position.quantity;
    if (!persistedAccount || persistedAccount.executionMode !== "SIMULATION_ONLY" || persistedAccount.id !== resolvedId ||
        !closedPosition || closedPosition.status !== "CLOSED" || !nearlyEqual(closedPosition.exitPrice, exitPrice) ||
        !nearlyEqual(closedPosition.simulatedPnl, simulatedPnl) ||
        !nearlyEqual(persistedAccount.currentBalance, account.currentBalance + simulatedPnl) ||
        (Number.isFinite(persistedAccount.availableBalance) && !nearlyEqual(persistedAccount.availableBalance, persistedAccount.currentBalance)) ||
        !nearlyEqual(persistedAccount.currentExposure, Math.max(0, expectedExposure)) ||
        persistedAccount.openPositions !== account.openPositions - 1) {
      throw new Error("Persistent close returned inconsistent account or trade records; verify database state before retrying.");
    }
    return result("CLOSED", positionId, persistedAccount, { position: closedPosition, reason: null });
  } catch (error) {
    const failure = classifyFailure(error);
    return result(failure.status, positionId, account, { reason: failure.reason });
  }
}

/** Explicit async entry point requiring a durable Supabase adapter or authenticated client. */
export async function executeStrategySignalPersisted(options = {}) {
  if (!options.persistenceStore && !options.supabaseClient) {
    return result("REJECTED", options.signal?.signalId ?? options.signal?.id, options.account, { reason: "A persistent paper-trading store or authenticated Supabase client is required." });
  }
  return await executeStrategySignal(options);
}
