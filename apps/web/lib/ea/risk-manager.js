
export function validateRiskSettings(settings = {}) {
  const errors = [];

  const {
    maxOpenPositions,
    maxDailyLossPercent,
    maxDrawdownPercent,
    maxExposurePercent,
  } = settings;

  if (
    !Number.isInteger(maxOpenPositions) ||
    maxOpenPositions < 1 ||
    maxOpenPositions > 100
  ) {
    errors.push("Invalid maximum open positions.");
  }

  for (const [name, value] of Object.entries({
    maxDailyLossPercent,
    maxDrawdownPercent,
    maxExposurePercent,
  })) {
    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      value > 100
    ) {
      errors.push(`Invalid ${name}.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function checkSimulationRisk({
  settings,
  startingBalance,
  currentBalance,
  dailyStartingBalance,
  currentExposure,
  openPositions,
}) {
  const validation = validateRiskSettings(settings);

  if (!validation.valid) {
    return {
      allowed: false,
      reasons: validation.errors,
    };
  }

  const balances = [
    startingBalance,
    currentBalance,
    dailyStartingBalance,
  ];

  if (
    balances.some(
      (value) => !Number.isFinite(value) || value <= 0
    )
  ) {
    return {
      allowed: false,
      reasons: ["Invalid account balance information."],
    };
  }

  if (
    !Number.isFinite(currentExposure) ||
    currentExposure < 0
  ) {
    return {
      allowed: false,
      reasons: ["Invalid exposure information."],
    };
  }

  if (
    !Number.isInteger(openPositions) ||
    openPositions < 0
  ) {
    return {
      allowed: false,
      reasons: ["Invalid open position count."],
    };
  }

  const reasons = [];

  const dailyLossPercent =
    ((dailyStartingBalance - currentBalance) /
      dailyStartingBalance) *
    100;

  const drawdownPercent =
    ((startingBalance - currentBalance) /
      startingBalance) *
    100;

  const exposurePercent =
    (currentExposure / currentBalance) * 100;

  if (
    dailyLossPercent >= settings.maxDailyLossPercent
  ) {
    reasons.push("Daily simulation loss limit reached.");
  }

  if (
    drawdownPercent >= settings.maxDrawdownPercent
  ) {
    reasons.push("Simulation drawdown limit reached.");
  }

  if (
    exposurePercent >= settings.maxExposurePercent
  ) {
    reasons.push("Simulation exposure limit reached.");
  }

  if (
    openPositions >= settings.maxOpenPositions
  ) {
    reasons.push("Maximum simulation positions reached.");
  }

  return {
    allowed: reasons.length === 0,
    reasons,
    metrics: {
      dailyLossPercent,
      drawdownPercent,
      exposurePercent,
    },
  };
}
