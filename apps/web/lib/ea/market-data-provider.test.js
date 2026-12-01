import { describe, expect, it, vi } from "vitest";
import { createMarketDataProvider, fetchMarketCandles } from "./market-data-provider";

const raw = [{ symbol: "EURUSD", open: 1.1, high: 1.12, low: 1.09, close: 1.11 }];

describe("Market data provider boundary", () => {
  it("normalizes and validates provider candles", async () => {
    const fetchCandles = vi.fn(async () => raw);
    const provider = createMarketDataProvider({ name: "test adapter", fetchCandles });
    const candles = await fetchMarketCandles(provider, { instrument: "EURUSD", timeframe: "M5" });
    expect(candles[0]).toMatchObject({ instrument: "EURUSD", timeframe: "M5", close_price: 1.11 });
    expect(fetchCandles).toHaveBeenCalledWith({ instrument: "EURUSD", timeframe: "M5" });
  });
  it("requires supported request identity and valid provider data", async () => {
    const provider = createMarketDataProvider({ name: "test", fetchCandles: async () => raw });
    await expect(fetchMarketCandles(provider, { instrument: "NOTREAL", timeframe: "M5" })).rejects.toThrow("Unsupported instrument");
    await expect(fetchMarketCandles(provider, { instrument: "EURUSD", timeframe: "W1" })).rejects.toThrow("Unsupported timeframe");
    const badProvider = createMarketDataProvider({ name: "bad", fetchCandles: async () => [{ ...raw[0], close: NaN }] });
    await expect(fetchMarketCandles(badProvider, { instrument: "EURUSD", timeframe: "M5" })).rejects.toThrow("Invalid provider candle");
  });
});
