-- Persistent paper accounts and transaction-safe trade ledger. Simulation only; no broker or real-money order execution.
CREATE TABLE IF NOT EXISTS public.paper_trading_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    starting_balance NUMERIC(24, 8) NOT NULL CHECK (starting_balance > 0),
    daily_starting_balance NUMERIC(24, 8) NOT NULL CHECK (daily_starting_balance > 0),
    current_balance NUMERIC(24, 8) NOT NULL CHECK (current_balance >= 0),
    available_balance NUMERIC(24, 8) NOT NULL CHECK (available_balance >= 0),
    current_exposure NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (current_exposure >= 0),
    open_positions INTEGER NOT NULL DEFAULT 0 CHECK (open_positions >= 0),
    settings JSONB NOT NULL DEFAULT '{"maxOpenPositions":3,"maxDailyLossPercent":2,"maxDrawdownPercent":5,"maxExposurePercent":20}'::jsonb,
    execution_mode TEXT NOT NULL DEFAULT 'SIMULATION_ONLY' CHECK (execution_mode = 'SIMULATION_ONLY'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT paper_available_equals_cash CHECK (available_balance = current_balance)
);

CREATE TABLE IF NOT EXISTS public.paper_trading_trades (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES public.paper_trading_accounts(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    client_order_id TEXT NOT NULL,
    instrument TEXT NOT NULL CHECK (instrument IN ('EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDZAR','BTCUSD')),
    direction TEXT NOT NULL CHECK (direction IN ('BUY','SELL')),
    entry_price NUMERIC(24, 8) NOT NULL CHECK (entry_price > 0),
    exit_price NUMERIC(24, 8) CHECK (exit_price IS NULL OR exit_price > 0),
    quantity NUMERIC(30, 12) NOT NULL CHECK (quantity > 0),
    simulated_pnl NUMERIC(30, 8),
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
    execution_mode TEXT NOT NULL DEFAULT 'SIMULATION_ONLY' CHECK (execution_mode = 'SIMULATION_ONLY'),
    opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at TIMESTAMPTZ,
    CONSTRAINT unique_paper_order UNIQUE (account_id, client_order_id),
    CONSTRAINT paper_trade_close_state CHECK (
      (status = 'OPEN' AND exit_price IS NULL AND simulated_pnl IS NULL AND closed_at IS NULL)
      OR (status = 'CLOSED' AND exit_price IS NOT NULL AND simulated_pnl IS NOT NULL AND closed_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS paper_accounts_user_idx ON public.paper_trading_accounts(user_id);
CREATE INDEX IF NOT EXISTS paper_trades_account_time_idx ON public.paper_trading_trades(account_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS paper_trades_user_idx ON public.paper_trading_trades(user_id);
ALTER TABLE public.paper_trading_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paper_trading_trades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own paper accounts" ON public.paper_trading_accounts;
CREATE POLICY "Users read own paper accounts" ON public.paper_trading_accounts FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users read own paper trades" ON public.paper_trading_trades;
CREATE POLICY "Users read own paper trades" ON public.paper_trading_trades FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.get_paper_trading_account(p_account_id UUID, p_mark_prices JSONB DEFAULT '{}'::jsonb)
RETURNS JSONB LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_account public.paper_trading_accounts%ROWTYPE;
  v_history JSONB;
  v_unrealized NUMERIC(30,8);
BEGIN
  IF p_mark_prices IS NULL OR jsonb_typeof(p_mark_prices) <> 'object' THEN RAISE EXCEPTION 'Mark prices must be an object.'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_each(p_mark_prices) item WHERE jsonb_typeof(item.value) <> 'number' OR (item.value #>> '{}')::numeric <= 0) THEN
    RAISE EXCEPTION 'Mark prices must be finite positive numbers.';
  END IF;
  SELECT * INTO v_account FROM public.paper_trading_accounts WHERE id = p_account_id AND user_id = (SELECT auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Paper-trading account not found.'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', t.id, 'clientOrderId', t.client_order_id, 'instrument', t.instrument,
    'direction', t.direction, 'entryPrice', t.entry_price, 'exitPrice', t.exit_price,
    'quantity', t.quantity, 'simulatedPnl', t.simulated_pnl, 'status', t.status,
    'executionMode', t.execution_mode, 'openedAt', t.opened_at, 'closedAt', t.closed_at
  ) ORDER BY t.opened_at), '[]'::jsonb)
  INTO v_history FROM public.paper_trading_trades t WHERE t.account_id = v_account.id AND t.user_id = v_account.user_id;

  SELECT COALESCE(SUM((CASE WHEN t.direction = 'BUY'
    THEN ((p_mark_prices ->> t.instrument)::numeric - t.entry_price)
    ELSE (t.entry_price - (p_mark_prices ->> t.instrument)::numeric) END) * t.quantity), 0)
  INTO v_unrealized
  FROM public.paper_trading_trades t
  WHERE t.account_id = v_account.id AND t.user_id = v_account.user_id AND t.status = 'OPEN'
    AND p_mark_prices ? t.instrument;

  RETURN jsonb_build_object(
    'id', v_account.id, 'executionMode', v_account.execution_mode,
    'startingBalance', v_account.starting_balance, 'dailyStartingBalance', v_account.daily_starting_balance,
    'currentBalance', v_account.current_balance, 'availableBalance', v_account.available_balance,
    'currentExposure', v_account.current_exposure, 'openPositions', v_account.open_positions,
    'realizedPnl', v_account.current_balance - v_account.starting_balance,
    'unrealizedPnl', v_unrealized, 'equity', v_account.current_balance + v_unrealized,
    'settings', v_account.settings,
    'positions', (SELECT COALESCE(jsonb_agg(p), '[]'::jsonb) FROM jsonb_array_elements(v_history) p WHERE p ->> 'status' = 'OPEN'),
    'closedPositions', (SELECT COALESCE(jsonb_agg(p), '[]'::jsonb) FROM jsonb_array_elements(v_history) p WHERE p ->> 'status' = 'CLOSED'),
    'tradeHistory', v_history, 'createdAt', v_account.created_at, 'updatedAt', v_account.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_paper_trading_account(p_initial_balance NUMERIC DEFAULT 10000, p_settings JSONB DEFAULT '{"maxOpenPositions":3,"maxDailyLossPercent":2,"maxDrawdownPercent":5,"maxExposurePercent":20}'::jsonb)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id UUID; v_user UUID := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  IF p_initial_balance IS NULL OR p_initial_balance <= 0 OR p_initial_balance > 9999999999999999 OR p_initial_balance::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Initial balance must be finite and positive.'; END IF;
  IF jsonb_typeof(p_settings) <> 'object' OR
     COALESCE((p_settings ->> 'maxOpenPositions')::integer, 0) <= 0 OR
     COALESCE((p_settings ->> 'maxDailyLossPercent')::numeric, 0) <= 0 OR COALESCE((p_settings ->> 'maxDailyLossPercent')::numeric, 101) > 100 OR
     COALESCE((p_settings ->> 'maxDrawdownPercent')::numeric, 0) <= 0 OR COALESCE((p_settings ->> 'maxDrawdownPercent')::numeric, 101) > 100 OR
     COALESCE((p_settings ->> 'maxExposurePercent')::numeric, 0) <= 0 OR COALESCE((p_settings ->> 'maxExposurePercent')::numeric, 101) > 100 THEN RAISE EXCEPTION 'Invalid paper-trading risk settings.'; END IF;
  INSERT INTO public.paper_trading_accounts(user_id, starting_balance, daily_starting_balance, current_balance, available_balance, settings)
  VALUES (v_user, p_initial_balance, p_initial_balance, p_initial_balance, p_initial_balance, p_settings) RETURNING id INTO v_id;
  RETURN public.get_paper_trading_account(v_id, '{}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.open_paper_trading_position(
  p_account_id UUID, p_client_order_id TEXT, p_instrument TEXT, p_direction TEXT,
  p_entry_price NUMERIC, p_quantity NUMERIC, p_maximum_exposure NUMERIC, p_maximum_open_positions INTEGER
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_account public.paper_trading_accounts%ROWTYPE;
  v_exposure NUMERIC(30,8);
  v_count INTEGER;
  v_user UUID := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  IF COALESCE(trim(p_client_order_id), '') = '' THEN RAISE EXCEPTION 'Client order ID is required.'; END IF;
  IF p_instrument NOT IN ('EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDZAR','BTCUSD') OR p_direction NOT IN ('BUY','SELL') OR p_entry_price IS NULL OR p_entry_price <= 0 OR p_quantity IS NULL OR p_quantity <= 0 OR p_entry_price::text IN ('NaN','Infinity','-Infinity') OR p_quantity::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid simulated order.'; END IF;
  IF p_maximum_exposure IS NULL OR p_maximum_exposure <= 0 OR p_maximum_open_positions IS NULL OR p_maximum_open_positions <= 0 THEN RAISE EXCEPTION 'Invalid execution limits.'; END IF;
  SELECT * INTO v_account FROM public.paper_trading_accounts WHERE id = p_account_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paper-trading account not found.'; END IF;
  IF EXISTS (SELECT 1 FROM public.paper_trading_trades WHERE account_id = p_account_id AND client_order_id = p_client_order_id) THEN RAISE EXCEPTION 'Duplicate simulated order.' USING ERRCODE = '23505'; END IF;
  SELECT COALESCE(SUM(entry_price * quantity), 0), COUNT(*)::integer INTO v_exposure, v_count
    FROM public.paper_trading_trades WHERE account_id = p_account_id AND user_id = v_user AND status = 'OPEN';
  v_exposure := v_exposure + p_entry_price * p_quantity;
  v_count := v_count + 1;
  IF v_count > p_maximum_open_positions OR v_count > (v_account.settings ->> 'maxOpenPositions')::integer THEN RAISE EXCEPTION 'Risk limit: maximum open positions reached.'; END IF;
  IF v_exposure > p_maximum_exposure OR v_exposure / v_account.current_balance * 100 >= (v_account.settings ->> 'maxExposurePercent')::numeric THEN RAISE EXCEPTION 'Risk limit: maximum exposure reached.'; END IF;
  IF GREATEST(0, (v_account.daily_starting_balance - v_account.current_balance) / v_account.daily_starting_balance * 100) >= (v_account.settings ->> 'maxDailyLossPercent')::numeric THEN RAISE EXCEPTION 'Risk limit: daily loss reached.'; END IF;
  IF GREATEST(0, (v_account.starting_balance - v_account.current_balance) / v_account.starting_balance * 100) >= (v_account.settings ->> 'maxDrawdownPercent')::numeric THEN RAISE EXCEPTION 'Risk limit: drawdown reached.'; END IF;
  INSERT INTO public.paper_trading_trades(account_id, user_id, client_order_id, instrument, direction, entry_price, quantity)
  VALUES (p_account_id, v_user, p_client_order_id, p_instrument, p_direction, p_entry_price, p_quantity);
  UPDATE public.paper_trading_accounts SET current_exposure = v_exposure, open_positions = v_count, updated_at = now() WHERE id = p_account_id;
  RETURN public.get_paper_trading_account(p_account_id, '{}'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.close_paper_trading_position(p_account_id UUID, p_position_id UUID, p_exit_price NUMERIC)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_account public.paper_trading_accounts%ROWTYPE; v_trade public.paper_trading_trades%ROWTYPE; v_pnl NUMERIC(30,8); v_user UUID := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  IF p_exit_price IS NULL OR p_exit_price <= 0 OR p_exit_price::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Exit price must be finite and positive.'; END IF;
  SELECT * INTO v_account FROM public.paper_trading_accounts WHERE id = p_account_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paper-trading account not found.'; END IF;
  SELECT * INTO v_trade FROM public.paper_trading_trades WHERE id = p_position_id AND account_id = p_account_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND OR v_trade.status <> 'OPEN' THEN RAISE EXCEPTION 'An open paper-trading position is required.'; END IF;
  v_pnl := (CASE WHEN v_trade.direction = 'BUY' THEN p_exit_price - v_trade.entry_price ELSE v_trade.entry_price - p_exit_price END) * v_trade.quantity;
  IF v_pnl::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Simulated P&L must be finite.'; END IF;
  UPDATE public.paper_trading_trades SET exit_price = p_exit_price, simulated_pnl = v_pnl, status = 'CLOSED', closed_at = now() WHERE id = p_position_id;
  UPDATE public.paper_trading_accounts SET current_balance = current_balance + v_pnl, available_balance = current_balance + v_pnl,
    current_exposure = GREATEST(0, current_exposure - v_trade.entry_price * v_trade.quantity), open_positions = open_positions - 1, updated_at = now()
    WHERE id = p_account_id;
  RETURN public.get_paper_trading_account(p_account_id, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.create_paper_trading_account(NUMERIC, JSONB) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.open_paper_trading_position(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.close_paper_trading_position(UUID, UUID, NUMERIC) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_paper_trading_account(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_paper_trading_account(NUMERIC, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_paper_trading_position(UUID, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_paper_trading_position(UUID, UUID, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_paper_trading_account(UUID, JSONB) TO authenticated;
