import { evaluateStrategy } from "./strategy-engine";
import { openSimulatedPosition, closeSimulatedPosition } from "./execution-engine";
import { validateCandle } from "./market-data";

export function runBacktest(candles, { transactionCostPerUnit = 0 } = {}) {
  if (!Array.isArray(candles) || candles.length < 30) throw new Error("Insufficient historical candle data.");
  if (!Number.isFinite(transactionCostPerUnit) || transactionCostPerUnit < 0) {
    throw new Error("Transaction cost per unit must be a finite non-negative number.");
  }

  const instrument = candles[0]?.instrument;
  const timeframe = candles[0]?.timeframe;
  if (candles.some((candle) => candle?.instrument !== instrument || candle?.timeframe !== timeframe)) {
    throw new Error("All candles must use the same instrument and timeframe.");
  }
  for (const candle of candles) {
    const validation = validateCandle(candle);
    if (!validation.valid) throw new Error(`Invalid historical candle data: ${validation.error}`);
  }

  const trades = [];
  for (let i = 2; i < candles.length - 1; i += 1) {
    const result = evaluateStrategy(candles.slice(0, i), { instrument, timeframe });
    if (result.signal === "HOLD") continue;
    const position = openSimulatedPosition({ instrument, direction: result.signal, entryPrice: candles[i].close_price, quantity: 1 });
    const closed = closeSimulatedPosition({ position, exitPrice: candles[i + 1].close_price });
    const transactionCost = transactionCostPerUnit * position.quantity;
    trades.push({ ...closed, grossPnl: closed.simulatedPnl, transactionCost, simulatedPnl: closed.simulatedPnl - transactionCost });
  }

  const winningTrades = trades.filter((trade) => trade.simulatedPnl > 0).length;
  const losingTrades = trades.filter((trade) => trade.simulatedPnl < 0).length;
  const grossPnl = trades.reduce((sum, trade) => sum + trade.grossPnl, 0);
  const totalTransactionCosts = trades.reduce((sum, trade) => sum + trade.transactionCost, 0);
  const totalPriceDifference = trades.reduce((sum, trade) => sum + trade.simulatedPnl, 0);
  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  for (const trade of trades) {
    equity += trade.simulatedPnl;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
  }
  const grossProfit = trades.reduce((sum, trade) => sum + Math.max(0, trade.simulatedPnl), 0);
  const grossLoss = trades.reduce((sum, trade) => sum + Math.abs(Math.min(0, trade.simulatedPnl)), 0);

  return {
    instrument,
    assetClass: candles[0].assetClass ?? undefined,
    timeframe,
    strategy: "CLOSE_DIRECTION",
    executionMode: "SIMULATION",
    totalTrades: trades.length,
    winningTrades,
    losingTrades,
    winRate: trades.length ? (winningTrades / trades.length) * 100 : 0,
    grossPnl,
    totalTransactionCosts,
    totalPriceDifference,
    netPnl: totalPriceDifference,
    profitFactor: grossLoss === 0 ? (grossProfit > 0 ? Infinity : 0) : grossProfit / grossLoss,
    maxDrawdown,
    trades,
  };
}

/** Runs independent instrument/timeframe series and returns an aggregate simulation report. */
export function runMultiInstrumentBacktest(series, options = {}) {
  if (!Array.isArray(series) || series.length === 0) throw new Error("At least one instrument series is required.");
  const results = series.map(({ candles }) => runBacktest(candles, options));
  const trades = results.flatMap((result) => result.trades);
  const winningTrades = trades.filter((trade) => trade.simulatedPnl > 0).length;
  const losingTrades = trades.filter((trade) => trade.simulatedPnl < 0).length;
  const netPnl = results.reduce((sum, result) => sum + result.netPnl, 0);
  return {
    executionMode: "SIMULATION",
    seriesCount: results.length,
    totalTrades: trades.length,
    winningTrades,
    losingTrades,
    winRate: trades.length ? (winningTrades / trades.length) * 100 : 0,
    netPnl,
    totalTransactionCosts: results.reduce((sum, result) => sum + result.totalTransactionCosts, 0),
    results,
    trades,
  };
}
