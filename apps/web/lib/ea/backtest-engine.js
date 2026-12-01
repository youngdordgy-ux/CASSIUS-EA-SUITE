import { evaluateStrategy } from "./strategy-engine";
import { openSimulatedPosition, closeSimulatedPosition } from "./execution-engine";

export function runBacktest(candles) {
  if (!Array.isArray(candles) || candles.length < 30) throw new Error("Insufficient historical candle data.");

  const instrument = candles[0].instrument;
  const timeframe = candles[0].timeframe;
  if (candles.some((candle) => candle.instrument !== instrument || candle.timeframe !== timeframe)) {
    throw new Error("All candles must use the same instrument and timeframe.");
  }

  const valid = candles.every((candle) => {
    const prices = [candle.open_price, candle.high_price, candle.low_price, candle.close_price];
    return prices.every(Number.isFinite) && prices.every((price) => price > 0) &&
      candle.high_price >= candle.low_price &&
      candle.high_price >= candle.open_price && candle.high_price >= candle.close_price &&
      candle.low_price <= candle.open_price && candle.low_price <= candle.close_price;
  });
  if (!valid) throw new Error("Invalid historical candle data.");

  const trades = [];
  for (let i = 2; i < candles.length - 1; i += 1) {
    const result = evaluateStrategy(candles.slice(0, i));
    if (result.signal === "HOLD") continue;

    const position = openSimulatedPosition({
      instrument,
      direction: result.signal,
      entryPrice: candles[i].close_price,
      quantity: 1,
    });

    trades.push(closeSimulatedPosition({ position, exitPrice: candles[i + 1].close_price }));
  }

  const winningTrades = trades.filter((trade) => trade.simulatedPnl > 0).length;
  const losingTrades = trades.filter((trade) => trade.simulatedPnl < 0).length;
  const totalPriceDifference = trades.reduce((sum, trade) => sum + trade.simulatedPnl, 0);

  return {
    instrument,
    timeframe,
    strategy: "SMA_CROSSOVER",
    executionMode: "SIMULATION",
    totalTrades: trades.length,
    winningTrades,
    losingTrades,
    winRate: trades.length ? (winningTrades / trades.length) * 100 : 0,
    totalPriceDifference,
    trades,
  };
}
