import { EA_CONFIG } from "./config";
import { evaluateStrategy } from "./strategy-engine";
import { validateCandle } from "./market-data";

export function evaluateEA(candle) {
  const candleResult = validateCandle(candle);
  if (!candleResult.valid) {
    return { allowed: false, signal: "HOLD", reason: candleResult.error };
  }

  if (EA_CONFIG.environment !== "simulation") {
    return { allowed: false, signal: "HOLD", reason: "EA is not running in simulation mode." };
  }

  const result = evaluateStrategy([candle, candle]);
  return {
    allowed: true,
    signal: result.signal,
    reason: result.reason,
  };
}
