
function validatePrice(price) {
  return Number.isFinite(price) && price > 0;
}

function validateQuantity(quantity) {
  return Number.isFinite(quantity) && quantity > 0;
}

export function openSimulatedPosition({
  instrument,
  direction,
  entryPrice,
  quantity,
}) {
  if (!instrument || typeof instrument !== "string") {
    throw new Error("A valid instrument is required.");
  }

  if (!["BUY", "SELL"].includes(direction)) {
    throw new Error("Direction must be BUY or SELL.");
  }

  if (!validatePrice(entryPrice)) {
    throw new Error("Invalid entry price.");
  }

  if (!validateQuantity(quantity)) {
    throw new Error("Invalid position quantity.");
  }

  return {
    id: crypto.randomUUID(),
    instrument,
    direction,
    entryPrice,
    quantity,
    status: "OPEN",
    openedAt: new Date().toISOString(),
    executionMode: "SIMULATION_ONLY",
  };
}

export function closeSimulatedPosition({
  position,
  exitPrice,
}) {
  if (!position || position.status !== "OPEN") {
    throw new Error("An open simulated position is required.");
  }

  if (!validatePrice(exitPrice)) {
    throw new Error("Invalid exit price.");
  }

  const priceDifference =
    position.direction === "BUY"
      ? exitPrice - position.entryPrice
      : position.entryPrice - exitPrice;

  const simulatedPnl =
    priceDifference * position.quantity;

  return {
    ...position,
    exitPrice,
    simulatedPnl,
    status: "CLOSED",
    closedAt: new Date().toISOString(),
    executionMode: "SIMULATION_ONLY",
  };
}
