export function openSimulatedPosition({ instrument, direction, entryPrice, quantity }) {
  if (!instrument || typeof instrument !== "string" || instrument.trim() === "") throw new Error("A valid instrument is required.");
  if (!["BUY", "SELL"].includes(direction)) throw new Error("Direction must be BUY or SELL.");
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) throw new Error("Invalid entry price.");
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Invalid position quantity.");

  return {
    id: globalThis.crypto?.randomUUID?.() ?? `sim-${Date.now()}`,
    instrument,
    direction,
    entryPrice,
    quantity,
    status: "OPEN",
    executionMode: "SIMULATION_ONLY",
  };
}

export function closeSimulatedPosition({ position, exitPrice }) {
  if (!position || position.status !== "OPEN") throw new Error("An open simulated position is required.");
  if (!Number.isFinite(exitPrice) || exitPrice <= 0) throw new Error("Invalid exit price.");
  if (!Number.isFinite(position.entryPrice) || !Number.isFinite(position.quantity) || position.quantity <= 0) {
    throw new Error("Invalid position information.");
  }

  const difference = position.direction === "BUY"
    ? exitPrice - position.entryPrice
    : position.entryPrice - exitPrice;

  return {
    ...position,
    exitPrice,
    status: "CLOSED",
    simulatedPnl: difference * position.quantity,
    executionMode: "SIMULATION_ONLY",
  };
}
