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

  return { valid: errors.length === 0, errors };
}

export function checkSimulationRisk(account) {
  if (!account || !Number.isFinite(account.startingBalance) || account.startingBalance <= 0 ||
      !Number.isFinite(account.currentBalance) || account.currentBalance <= 0 ||
      !Number.isFinite(account.dailyStartingBalance) || account.dailyStartingBalance <= 0) {
    return {
      allowed: false,
      reasons: ["Invalid account balance information."],
      metrics: { dailyLossPercent: 0, drawdownPercent: 0, exposurePercent: 0 },
    };
  }

  const { settings } = account;
  const dailyLossPercent = Math.max(0, ((account.dailyStartingBalance - account.currentBalance) / account.dailyStartingBalance) * 100);
  const drawdownPercent = Math.max(0, ((account.startingBalance - account.currentBalance) / account.startingBalance) * 100);
  const exposurePercent = (account.currentExposure / account.currentBalance) * 100;
  const reasons = [];

  if (dailyLossPercent >= settings.maxDailyLossPercent) reasons.push("Daily simulation loss limit reached.");
  if (drawdownPercent >= settings.maxDrawdownPercent) reasons.push("Simulation drawdown limit reached.");
  if (exposurePercent >= settings.maxExposurePercent) reasons.push("Simulation exposure limit reached.");
  if (account.openPositions >= settings.maxOpenPositions) reasons.push("Maximum simulation positions reached.");

  return { allowed: reasons.length === 0, reasons, metrics: { dailyLossPercent, drawdownPercent, exposurePercent } };
}
