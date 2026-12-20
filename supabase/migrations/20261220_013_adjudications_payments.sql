-- ── Adjudicaciones y pago del saldo vía Payku ──────────────────────────────
-- La garantía se deposita en una plataforma externa; aquí solo se cobra la
-- diferencia (monto adjudicado − garantía) dentro del plazo fijado.

CREATE TABLE IF NOT EXISTS public.adjudications (
  id                  UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  auction_id          UUID        NOT NULL REFERENCES public.auctions(id) ON DELETE CASCADE,
  user_id             UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  winner_name         TEXT        NOT NULL DEFAULT '',
  winner_email        TEXT        NOT NULL DEFAULT '',
  adjudicated_amount  BIGINT      NOT NULL CHECK (adjudicated_amount > 0),
  guarantee_amount    BIGINT      NOT NULL DEFAULT 0 CHECK (guarantee_amount >= 0),
  balance_amount      BIGINT      NOT NULL CHECK (balance_amount > 0),
  due_date            TIMESTAMPTZ NOT NULL,
  status              TEXT        NOT NULL DEFAULT 'pendiente'
                      CHECK (status IN ('pendiente', 'pagado', 'anulado')),
  test_mode           BOOLEAN     NOT NULL DEFAULT true,
  paid_at             TIMESTAMPTZ,
  paid_amount         BIGINT,
  payment_media       TEXT,
  admin_notes         TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON COLUMN public.adjudications.balance_amount IS 'Diferencia a pagar en CLP (adjudicado − garantía)';
COMMENT ON COLUMN public.adjudications.test_mode IS 'Si es true, Payku cobra el monto de prueba (PAYKU_TEST_AMOUNT) en vez del saldo';

CREATE INDEX IF NOT EXISTS adjudications_user_id_idx ON public.adjudications (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS adjudications_active_auction_idx
  ON public.adjudications (auction_id) WHERE status <> 'anulado';

CREATE TABLE IF NOT EXISTS public.adjudication_payments (
  id                    UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  adjudication_id       UUID        NOT NULL REFERENCES public.adjudications(id) ON DELETE CASCADE,
  payku_order           TEXT        NOT NULL UNIQUE,
  payku_transaction_id  TEXT,
  amount                BIGINT      NOT NULL,
  status                TEXT        NOT NULL DEFAULT 'register',
  media                 TEXT,
  raw                   JSONB,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS adjudication_payments_adj_idx ON public.adjudication_payments (adjudication_id);
CREATE INDEX IF NOT EXISTS adjudication_payments_trx_idx ON public.adjudication_payments (payku_transaction_id);

ALTER TABLE public.adjudications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adjudication_payments ENABLE ROW LEVEL SECURITY;

-- Adjudicaciones: el ganador ve las suyas, el liquidador las de sus remates,
-- el admin todo. El estado de pago solo lo cambia la Edge Function (service role).
DROP POLICY IF EXISTS "adjudications_select_own" ON public.adjudications;
CREATE POLICY "adjudications_select_own"
  ON public.adjudications FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "adjudications_select_liquidator" ON public.adjudications;
CREATE POLICY "adjudications_select_liquidator"
  ON public.adjudications FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.auctions a
      WHERE a.id = adjudications.auction_id AND a.liquidator_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "adjudications_admin_all" ON public.adjudications;
CREATE POLICY "adjudications_admin_all"
  ON public.adjudications FOR ALL
  USING (
    EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = auth.uid() AND me.is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = auth.uid() AND me.is_admin = true)
  );

DROP POLICY IF EXISTS "adjudication_payments_select_admin" ON public.adjudication_payments;
CREATE POLICY "adjudication_payments_select_admin"
  ON public.adjudication_payments FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.profiles me WHERE me.id = auth.uid() AND me.is_admin = true)
  );
