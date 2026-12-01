import { EA_CONFIG } from "./config";
import { evaluateStrategy } from "./strategy-engine";
import { validateCandle } from "./market-data";

/** Research evaluation only. A single candle is accepted for compatibility and returns HOLD. */
export function evaluateEA(input, options = {}) {
  const candles = Array.isArray(input) ? input : input ? [input] : [];
  for (const candle of candles) {
    const validation = validateCandle(candle);
    if (!validation.valid) return { allowed: false, signal: "HOLD", researchSignal: "NEUTRAL", reason: validation.error };
  }
  if (EA_CONFIG.environment !== "simulation" || EA_CONFIG.modules.liveExecution !== false) {
    return { allowed: false, signal: "HOLD", researchSignal: "NEUTRAL", reason: "EA is not configured for simulation-only research." };
  }
  const result = evaluateStrategy(candles, options);
  return { allowed: true, ...result };
}
