-- Forward-only, repeatable dashboard foundation. Existing migration 002 owns market_candles;
-- 003 owns paper-trading persistence. This migration fills only dashboard base-table gaps
-- and adds compatibility columns; it does not drop or rewrite existing user data.

CREATE TABLE IF NOT EXISTS public.strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  instrument TEXT,
  timeframe TEXT,
  configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  mode TEXT NOT NULL DEFAULT 'Research',
  symbol TEXT NOT NULL DEFAULT 'EURUSD',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Keep installations based on the original schema.sql compatible with the dashboard API.
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS instrument TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS timeframe TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS configuration JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS mode TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS symbol TEXT;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS enabled BOOLEAN;
ALTER TABLE public.strategies ADD COLUMN IF NOT EXISTS config JSONB;
UPDATE public.strategies
SET mode = COALESCE(mode, 'Research'),
    symbol = COALESCE(symbol, instrument, 'EURUSD'),
    enabled = COALESCE(enabled, status <> 'archived'),
    config = COALESCE(config, configuration, '{}'::jsonb)
WHERE mode IS NULL OR symbol IS NULL OR enabled IS NULL OR config IS NULL;
ALTER TABLE public.strategies ALTER COLUMN mode SET DEFAULT 'Research';
ALTER TABLE public.strategies ALTER COLUMN mode SET NOT NULL;
ALTER TABLE public.strategies ALTER COLUMN symbol SET DEFAULT 'EURUSD';
ALTER TABLE public.strategies ALTER COLUMN symbol SET NOT NULL;
ALTER TABLE public.strategies ALTER COLUMN enabled SET DEFAULT TRUE;
ALTER TABLE public.strategies ALTER COLUMN enabled SET NOT NULL;
ALTER TABLE public.strategies ALTER COLUMN config SET DEFAULT '{}'::jsonb;
ALTER TABLE public.strategies ALTER COLUMN config SET NOT NULL;
CREATE INDEX IF NOT EXISTS strategies_user_idx ON public.strategies(user_id);
ALTER TABLE public.strategies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own strategies" ON public.strategies;
CREATE POLICY "Users manage own strategies" ON public.strategies FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

-- These two base tables were previously defined only in schema.sql, not in an ordered
-- migration. IF NOT EXISTS preserves existing tables and rows on established projects.
CREATE TABLE IF NOT EXISTS public.backtest_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  strategy_id UUID REFERENCES public.strategies(id) ON DELETE SET NULL,
  instrument TEXT NOT NULL,
  timeframe TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  starting_balance NUMERIC(20,2) NOT NULL CHECK (starting_balance > 0),
  ending_balance NUMERIC(20,2),
  total_trades INTEGER NOT NULL DEFAULT 0 CHECK (total_trades >= 0),
  results JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_backtest_dates CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS backtest_runs_user_idx ON public.backtest_runs(user_id);
ALTER TABLE public.backtest_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own backtests" ON public.backtest_runs;
CREATE POLICY "Users manage own backtests" ON public.backtest_runs FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.demo_trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  strategy_id UUID REFERENCES public.strategies(id) ON DELETE SET NULL,
  instrument TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('long','short')),
  entry_price NUMERIC(20,8) NOT NULL CHECK (entry_price > 0),
  exit_price NUMERIC(20,8) CHECK (exit_price IS NULL OR exit_price > 0),
  quantity NUMERIC(20,8) NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT demo_trade_close_state CHECK (
    (status = 'open' AND closed_at IS NULL AND exit_price IS NULL) OR
    (status = 'closed' AND closed_at IS NOT NULL AND exit_price IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS demo_trades_user_idx ON public.demo_trades(user_id);
ALTER TABLE public.demo_trades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own demo trades" ON public.demo_trades;
CREATE POLICY "Users manage own demo trades" ON public.demo_trades FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);

-- Return the signed-in user's existing account, or create one atomically. Serializing by
-- user prevents concurrent first visits from creating multiple paper accounts.
CREATE OR REPLACE FUNCTION public.get_or_create_paper_trading_account(
  p_initial_balance NUMERIC DEFAULT 10000,
  p_settings JSONB DEFAULT '{"maxOpenPositions":3,"maxDailyLossPercent":2,"maxDrawdownPercent":5,"maxExposurePercent":20}'::jsonb
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user UUID := (SELECT auth.uid());
  v_account_id UUID;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_user::text, 0));
  SELECT id INTO v_account_id FROM public.paper_trading_accounts
    WHERE user_id = v_user ORDER BY created_at, id LIMIT 1;
  IF v_account_id IS NOT NULL THEN
    RETURN public.get_paper_trading_account(v_account_id, '{}'::jsonb);
  END IF;
  RETURN public.create_paper_trading_account(p_initial_balance, p_settings);
END;
$$;
REVOKE ALL ON FUNCTION public.get_or_create_paper_trading_account(NUMERIC, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_paper_trading_account(NUMERIC, JSONB) TO authenticated;

-- A simulation balance is a non-negative virtual cash ledger. Reject a close that would
-- cross zero before changing either row; PostgreSQL would roll back the transaction on
-- the CHECK constraint anyway, but this gives the caller a clear, deterministic failure.
CREATE OR REPLACE FUNCTION public.close_paper_trading_position(
  p_account_id UUID, p_position_id UUID, p_exit_price NUMERIC
) RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_account public.paper_trading_accounts%ROWTYPE;
  v_trade public.paper_trading_trades%ROWTYPE;
  v_pnl NUMERIC(30,8);
  v_user UUID := (SELECT auth.uid());
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  IF p_exit_price IS NULL OR p_exit_price <= 0 OR p_exit_price::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Exit price must be finite and positive.';
  END IF;
  SELECT * INTO v_account FROM public.paper_trading_accounts
    WHERE id = p_account_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paper-trading account not found.'; END IF;
  SELECT * INTO v_trade FROM public.paper_trading_trades
    WHERE id = p_position_id AND account_id = p_account_id AND user_id = v_user FOR UPDATE;
  IF NOT FOUND OR v_trade.status <> 'OPEN' THEN
    RAISE EXCEPTION 'An open paper-trading position is required.';
  END IF;
  v_pnl := (CASE WHEN v_trade.direction = 'BUY'
    THEN p_exit_price - v_trade.entry_price ELSE v_trade.entry_price - p_exit_price END) * v_trade.quantity;
  IF v_pnl::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Simulated P&L must be finite.'; END IF;
  IF v_account.current_balance + v_pnl < 0 THEN
    RAISE EXCEPTION 'Close rejected: simulated loss exceeds the remaining paper balance.';
  END IF;
  UPDATE public.paper_trading_trades SET exit_price = p_exit_price, simulated_pnl = v_pnl,
    status = 'CLOSED', closed_at = now() WHERE id = p_position_id;
  UPDATE public.paper_trading_accounts SET current_balance = current_balance + v_pnl,
    available_balance = current_balance + v_pnl,
    current_exposure = GREATEST(0, current_exposure - v_trade.entry_price * v_trade.quantity),
    open_positions = open_positions - 1, updated_at = now() WHERE id = p_account_id;
  RETURN public.get_paper_trading_account(p_account_id, '{}'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.close_paper_trading_position(UUID, UUID, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_paper_trading_position(UUID, UUID, NUMERIC) TO authenticated;
