const finitePositive = (value) => Number.isFinite(value) && value > 0;

export function validateRiskSettings(settings) {
  const errors = [];
  if (!Number.isInteger(settings?.maxOpenPositions) || settings.maxOpenPositions <= 0) {
    errors.push("Invalid maximum open positions.");
  }
  for (const [key, label] of [
    ["maxDailyLossPercent", "daily loss"],
    ["maxDrawdownPercent", "drawdown"],
    ["maxExposurePercent", "exposure"],
  ]) {
    if (!Number.isFinite(settings?.[key]) || settings[key] <= 0 || settings[key] > 100) {
      errors.push(`Invalid ${label} percentage.`);
    }
  }
  if (settings?.riskPerTradePercent !== undefined &&
      (!Number.isFinite(settings.riskPerTradePercent) || settings.riskPerTradePercent <= 0 || settings.riskPerTradePercent > 100)) {
    errors.push("Invalid per-trade risk percentage.");
  }
  return { valid: errors.length === 0, errors };
}

/** Computes quantity from absolute price distance; no Forex pip or crypto contract assumptions are made. */
export function calculatePositionSize({ balance, riskPercent, entryPrice, stopPrice } = {}) {
  const errors = [];
  if (!finitePositive(balance)) errors.push("Balance must be a finite positive number.");
  if (!Number.isFinite(riskPercent) || riskPercent <= 0 || riskPercent > 100) errors.push("Risk percent must be greater than 0 and at most 100.");
  if (!finitePositive(entryPrice) || !finitePositive(stopPrice)) errors.push("Entry and stop prices must be finite positive numbers.");
  const distance = Math.abs(entryPrice - stopPrice);
  if (Number.isFinite(distance) && distance === 0) errors.push("Entry and stop prices must differ.");
  if (errors.length) return { valid: false, errors, quantity: 0, riskAmount: 0 };
  const riskAmount = balance * (riskPercent / 100);
  return { valid: true, errors: [], quantity: riskAmount / distance, riskAmount, priceDistance: distance };
}

export function checkSimulationRisk(account) {
  const metrics = { dailyLossPercent: 0, drawdownPercent: 0, exposurePercent: 0 };
  const reasons = [];
  if (!account || !finitePositive(account.startingBalance) || !finitePositive(account.currentBalance) ||
      !finitePositive(account.dailyStartingBalance) || !Number.isFinite(account.currentExposure) ||
      account.currentExposure < 0 || !Number.isInteger(account.openPositions) || account.openPositions < 0) {
    return { allowed: false, reasons: ["Invalid account balance or exposure information."], metrics };
  }
  const settingsResult = validateRiskSettings(account.settings);
  if (!settingsResult.valid) return { allowed: false, reasons: settingsResult.errors, metrics };

  metrics.dailyLossPercent = Math.max(0, ((account.dailyStartingBalance - account.currentBalance) / account.dailyStartingBalance) * 100);
  metrics.drawdownPercent = Math.max(0, ((account.startingBalance - account.currentBalance) / account.startingBalance) * 100);
  metrics.exposurePercent = (account.currentExposure / account.currentBalance) * 100;
  if (metrics.dailyLossPercent >= account.settings.maxDailyLossPercent) reasons.push("Daily simulation loss limit reached.");
  if (metrics.drawdownPercent >= account.settings.maxDrawdownPercent) reasons.push("Simulation drawdown limit reached.");
  if (metrics.exposurePercent >= account.settings.maxExposurePercent) reasons.push("Simulation exposure limit reached.");
  if (account.openPositions >= account.settings.maxOpenPositions) reasons.push("Maximum simulation positions reached.");
  return { allowed: reasons.length === 0, reasons, metrics };
}
