
import { evaluateStrategy } from "./strategy-engine";

export function runBacktest(candles, settings = {}) {
  if (!Array.isArray(candles) || candles.length < 32) {
    throw new Error("Insufficient historical candle data.");
  }

  const sortedCandles = [...candles].sort(
    (a, b) =>
      new Date(a.open_time).getTime() -
      new Date(b.open_time).getTime()
  );

  const instrument = sortedCandles[0].instrument;
  const timeframe = sortedCandles[0].timeframe;

  for (const candle of sortedCandles) {
    if (
      candle.instrument !== instrument ||
      candle.timeframe !== timeframe
    ) {
      throw new Error(
        "All candles must use the same instrument and timeframe."
      );
    }

    const prices = [
      candle.open_price,
      candle.high_price,
      candle.low_price,
      candle.close_price,
    ].map(Number);

    if (
      prices.some((price) => !Number.isFinite(price)) ||
      prices[1] < prices[2] ||
      prices[1] < Math.max(prices[0], prices[3]) ||
      prices[2] > Math.min(prices[0], prices[3])
    ) {
      throw new Error("Invalid historical candle data.");
    }
  }

  const trades = [];
  let position = null;

  const fastPeriod = settings.fastPeriod ?? 10;
  const slowPeriod = settings.slowPeriod ?? 30;

  for (
    let index = slowPeriod;
    index < sortedCandles.length - 1;
    index++
  ) {
    const history = sortedCandles.slice(0, index + 1);

    const result = evaluateStrategy(history, {
      fastPeriod,
      slowPeriod,
    });

    const executionCandle = sortedCandles[index + 1];
    const executionPrice = Number(executionCandle.open_price);

    if (position === null && result.signal !== "HOLD") {
      position = {
        direction: result.signal,
        entryPrice: executionPrice,
        entryTime: executionCandle.open_time,
      };

      continue;
    }

    if (
      position &&
      result.signal !== "HOLD" &&
      result.signal !== position.direction
    ) {
      const pnl =
        position.direction === "BUY"
          ? executionPrice - position.entryPrice
          : position.entryPrice - executionPrice;

      trades.push({
        ...position,
        exitPrice: executionPrice,
        exitTime: executionCandle.open_time,
        priceDifference: pnl,
      });

      position = null;
    }
  }

  if (position) {
    const finalCandle = sortedCandles.at(-1);
    const exitPrice = Number(finalCandle.close_price);

    const pnl =
      position.direction === "BUY"
        ? exitPrice - position.entryPrice
        : position.entryPrice - exitPrice;

    trades.push({
      ...position,
      exitPrice,
      exitTime: finalCandle.open_time,
      priceDifference: pnl,
    });
  }

  const winningTrades = trades.filter(
    (trade) => trade.priceDifference > 0
  ).length;

  const losingTrades = trades.filter(
    (trade) => trade.priceDifference < 0
  ).length;

  const totalDifference = trades.reduce(
    (sum, trade) => sum + trade.priceDifference,
    0
  );

  return {
    instrument,
    timeframe,
    strategy: "SMA_CROSSOVER",
    totalTrades: trades.length,
    winningTrades,
    losingTrades,
    winRate:
      trades.length > 0
        ? (winningTrades / trades.length) * 100
        : 0,
    totalPriceDifference: totalDifference,
    trades,
    executionMode: "SIMULATION",
  };
}
