import { getInstrument } from "./config";

let fallbackIdSequence = 0;

export function openSimulatedPosition({ instrument, assetClass, direction, entryPrice, quantity } = {}) {
  const metadata = getInstrument(instrument);
  if (!metadata) throw new Error("A supported instrument is required.");
  if (assetClass !== undefined && assetClass !== metadata.assetClass) throw new Error("Asset class does not match instrument.");
  if (!["BUY", "SELL"].includes(direction)) throw new Error("Direction must be BUY or SELL.");
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) throw new Error("Invalid entry price.");
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Invalid position quantity.");

  const generatedId = globalThis.crypto?.randomUUID?.();
  const id = typeof generatedId === "string" && generatedId.length > 0
    ? generatedId
    : `sim-${Date.now()}-${fallbackIdSequence++}`;

  return {
    id,
    instrument: metadata.symbol,
    assetClass: metadata.assetClass,
    direction,
    entryPrice,
    quantity,
    status: "OPEN",
    executionMode: "SIMULATION_ONLY",
  };
}

export function closeSimulatedPosition({ position, exitPrice } = {}) {
  if (!position || position.status !== "OPEN") throw new Error("An open simulated position is required.");
  if (!Number.isFinite(exitPrice) || exitPrice <= 0) throw new Error("Invalid exit price.");
  if (!Number.isFinite(position.entryPrice) || position.entryPrice <= 0 ||
      !Number.isFinite(position.quantity) || position.quantity <= 0 ||
      !["BUY", "SELL"].includes(position.direction)) {
    throw new Error("Invalid position information.");
  }
  const difference = position.direction === "BUY" ? exitPrice - position.entryPrice : position.entryPrice - exitPrice;
  const simulatedPnl = difference * position.quantity;
  if (!Number.isFinite(simulatedPnl)) throw new Error("Simulated P&L must be finite.");
  return { ...position, exitPrice, status: "CLOSED", simulatedPnl, executionMode: "SIMULATION_ONLY" };
}
