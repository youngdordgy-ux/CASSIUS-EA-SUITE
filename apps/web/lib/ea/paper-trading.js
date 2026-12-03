import { EA_CONFIG, getInstrument } from "./config";
import { checkSimulationRisk, validateRiskSettings } from "./risk-manager";
import { closeSimulatedPosition, openSimulatedPosition } from "./execution-engine";

export const DEFAULT_PAPER_RISK_SETTINGS = Object.freeze({
  maxOpenPositions: 3,
  maxDailyLossPercent: 2,
  maxDrawdownPercent: 5,
  maxExposurePercent: 20,
});

function assertAccount(account) {
  if (!account || account.executionMode !== "SIMULATION_ONLY" ||
      !Number.isFinite(account.startingBalance) || account.startingBalance <= 0 ||
      !Number.isFinite(account.dailyStartingBalance) || account.dailyStartingBalance <= 0 ||
      !Number.isFinite(account.currentBalance) ||
      !Number.isFinite(account.currentExposure) || account.currentExposure < 0 ||
      !Number.isInteger(account.openPositions) || account.openPositions < 0 ||
      !Array.isArray(account.positions) || !validateRiskSettings(account.settings).valid) {
    throw new Error("Invalid paper-trading account.");
  }

  let exposure = 0;
  let openCount = 0;
  for (const position of account.positions) {
    if (!position || typeof position.id !== "string" || !position.id ||
        !getInstrument(position.instrument) ||
        !Number.isFinite(position.entryPrice) || position.entryPrice <= 0 ||
        !Number.isFinite(position.quantity) || position.quantity <= 0 ||
        !["BUY", "SELL"].includes(position.direction) ||
        !["OPEN", "CLOSED"].includes(position.status) ||
        position.executionMode !== "SIMULATION_ONLY") {
      throw new Error("Invalid paper-trading position record.");
    }
    if (position.status === "OPEN") {
      exposure += position.entryPrice * position.quantity;
      openCount += 1;
    } else if (!Number.isFinite(position.exitPrice) || position.exitPrice <= 0 ||
        !Number.isFinite(position.simulatedPnl)) {
      throw new Error("Invalid closed paper-trading position record.");
    }
  }

  if (!Number.isFinite(exposure) || exposure !== account.currentExposure || openCount !== account.openPositions) {
    throw new Error("Paper-trading account records are inconsistent.");
  }
}

/** Creates an in-memory simulation account. Position notional affects exposure, not cash; only realized simulated P&L changes balance. */
export function createPaperTradingAccount({
  initialBalance = EA_CONFIG.simulation.initialBalance,
  settings = DEFAULT_PAPER_RISK_SETTINGS,
} = {}) {
  if (!Number.isFinite(initialBalance) || initialBalance <= 0) {
    throw new Error("Initial paper-trading balance must be finite and positive.");
  }
  if (!validateRiskSettings(settings).valid) throw new Error("Invalid paper-trading risk settings.");
  return {
    executionMode: "SIMULATION_ONLY",
    startingBalance: initialBalance,
    dailyStartingBalance: initialBalance,
    currentBalance: initialBalance,
    currentExposure: 0,
    openPositions: 0,
    settings: { ...settings },
    positions: [],
  };
}

/** Opens a simulated position after order, idempotency, and account risk checks. */
export function openPaperPosition({ account, order } = {}) {
  assertAccount(account);
  if (!order || typeof order.clientOrderId !== "string" || !order.clientOrderId.trim()) {
    throw new Error("A non-empty client order ID is required.");
  }
  if (account.positions.some(({ clientOrderId }) => clientOrderId === order.clientOrderId)) {
    throw new Error("Duplicate simulated order.");
  }

  const position = openSimulatedPosition(order);
  const notionalExposure = position.entryPrice * position.quantity;
  if (!Number.isFinite(notionalExposure) || notionalExposure <= 0) {
    throw new Error("Simulated order exposure must be finite and positive.");
  }
  if (account.positions.some(({ id }) => id === position.id)) throw new Error("Duplicate simulated position ID.");

  const risk = checkSimulationRisk({
    ...account,
    currentExposure: account.currentExposure + notionalExposure,
    openPositions: account.openPositions + 1,
  });
  if (!risk.allowed) throw new Error(`Simulated order blocked by risk management: ${risk.reasons.join(" ")}`);

  return {
    ...account,
    currentExposure: account.currentExposure + notionalExposure,
    openPositions: account.openPositions + 1,
    positions: [...account.positions, { ...position, clientOrderId: order.clientOrderId }],
  };
}

/** Closes one open simulated position and realizes its P&L against the virtual balance. */
export function closePaperPosition({ account, positionId, exitPrice } = {}) {
  assertAccount(account);
  const index = account.positions.findIndex((position) => position.id === positionId);
  if (index < 0 || account.positions[index].status !== "OPEN") {
    throw new Error("An open paper-trading position is required.");
  }

  const position = account.positions[index];
  const closed = closeSimulatedPosition({ position, exitPrice });
  const currentBalance = account.currentBalance + closed.simulatedPnl;
  const currentExposure = account.currentExposure - position.entryPrice * position.quantity;
  if (!Number.isFinite(currentBalance) || !Number.isFinite(currentExposure)) {
    throw new Error("Paper-trading account calculation must remain finite.");
  }
  const positions = account.positions.slice();
  positions[index] = closed;
  const nextAccount = {
    ...account,
    currentBalance,
    currentExposure: Math.max(0, currentExposure),
    openPositions: account.openPositions - 1,
    positions,
  };
  assertAccount(nextAccount);
  return nextAccount;
}
