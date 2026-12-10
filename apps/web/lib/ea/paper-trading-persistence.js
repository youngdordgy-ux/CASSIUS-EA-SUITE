import { EA_CONFIG } from "./config";
import { DEFAULT_PAPER_RISK_SETTINGS } from "./paper-trading";

const DEFAULT_SETTINGS = Object.freeze({ ...DEFAULT_PAPER_RISK_SETTINGS });

function assertClient(client) {
  if (!client || typeof client.rpc !== "function") {
    throw new Error("An authenticated Supabase client is required for paper-trading persistence.");
  }
}

function assertIdentifier(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} is required.`);
  return value;
}

function unwrap(response, operation) {
  if (!response || response.error) {
    const detail = response?.error?.message;
    throw new Error(`${operation} failed${detail ? `: ${detail}` : "."}`);
  }
  if (response.data == null) throw new Error(`${operation} returned no account data.`);
  return response.data;
}

/** Supabase RPC adapter: mutations execute in database transactions and fail closed. */
export function createPersistentPaperTradingStore(client) {
  assertClient(client);

  return Object.freeze({
    async createAccount({ initialBalance = EA_CONFIG.simulation.initialBalance, settings = DEFAULT_SETTINGS } = {}) {
      if (!Number.isFinite(initialBalance) || initialBalance <= 0) {
        throw new Error("Initial paper-trading balance must be finite and positive.");
      }
      return unwrap(await client.rpc("create_paper_trading_account", {
        p_initial_balance: initialBalance,
        p_settings: settings,
      }), "Creating paper-trading account");
    },

    /** Atomically retrieves the authenticated user's account or initializes it once. */
    async getOrCreateAccount({ initialBalance = EA_CONFIG.simulation.initialBalance, settings = DEFAULT_SETTINGS } = {}) {
      if (!Number.isFinite(initialBalance) || initialBalance <= 0) {
        throw new Error("Initial paper-trading balance must be finite and positive.");
      }
      return unwrap(await client.rpc("get_or_create_paper_trading_account", {
        p_initial_balance: initialBalance,
        p_settings: settings,
      }), "Loading or initializing paper-trading account");
    },

    async getAccount({ accountId, markPrices = {} } = {}) {
      assertIdentifier(accountId, "Paper-trading account ID");
      if (!markPrices || typeof markPrices !== "object" || Array.isArray(markPrices) ||
          Object.values(markPrices).some((price) => !Number.isFinite(price) || price <= 0)) {
        throw new Error("Mark prices must be finite positive numbers keyed by instrument.");
      }
      return unwrap(await client.rpc("get_paper_trading_account", {
        p_account_id: accountId,
        p_mark_prices: markPrices,
      }), "Loading paper-trading account");
    },

    async openPosition({ accountId, order, maximumSimulatedExposure, maximumOpenPositions } = {}) {
      assertIdentifier(accountId, "Paper-trading account ID");
      if (!order || typeof order !== "object") throw new Error("A simulated order is required.");
      if (!Number.isFinite(maximumSimulatedExposure) || maximumSimulatedExposure <= 0 ||
          !Number.isInteger(maximumOpenPositions) || maximumOpenPositions <= 0) {
        throw new Error("Valid paper-trading execution limits are required.");
      }
      return unwrap(await client.rpc("open_paper_trading_position", {
        p_account_id: accountId,
        p_client_order_id: order.clientOrderId,
        p_instrument: order.instrument,
        p_direction: order.direction,
        p_entry_price: order.entryPrice,
        p_quantity: order.quantity,
        p_maximum_exposure: maximumSimulatedExposure,
        p_maximum_open_positions: maximumOpenPositions,
      }), "Opening paper-trading position");
    },

    async closePosition({ accountId, positionId, exitPrice } = {}) {
      assertIdentifier(accountId, "Paper-trading account ID");
      assertIdentifier(positionId, "Paper-trading position ID");
      if (!Number.isFinite(exitPrice) || exitPrice <= 0) throw new Error("Exit price must be finite and positive.");
      return unwrap(await client.rpc("close_paper_trading_position", {
        p_account_id: accountId,
        p_position_id: positionId,
        p_exit_price: exitPrice,
      }), "Closing paper-trading position");
    },
  });
}

