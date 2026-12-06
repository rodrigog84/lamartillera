-- Solicitudes de personas que quieren vender un bien (inmueble / vehículo)
CREATE TABLE IF NOT EXISTS public.sale_requests (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name                 TEXT NOT NULL,
  email                TEXT NOT NULL,
  phone                TEXT NOT NULL,
  category             TEXT NOT NULL CHECK (category IN ('Inmuebles', 'Vehículos')),
  asset_type           TEXT NOT NULL,
  region               TEXT,
  commune              TEXT,
  description          TEXT NOT NULL,
  expected_price       NUMERIC,
  currency             TEXT CHECK (currency IN ('CLP', 'UF')),
  status               TEXT NOT NULL DEFAULT 'nuevo'
                       CHECK (status IN ('nuevo', 'contactado', 'en_gestion', 'subasta_creada', 'descartado')),
  admin_notes          TEXT,
  privacy_accepted_at  TIMESTAMPTZ,
  privacy_version      TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sale_requests_created_at_idx ON public.sale_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS sale_requests_status_idx     ON public.sale_requests (status);
CREATE INDEX IF NOT EXISTS sale_requests_user_id_idx    ON public.sale_requests (user_id);

ALTER TABLE public.sale_requests ENABLE ROW LEVEL SECURITY;

-- Lectura: administradores, o el propio usuario autenticado
CREATE POLICY "sale_requests_select_own_or_admin"
  ON public.sale_requests FOR SELECT
  USING (
    (auth.uid() IS NOT NULL AND user_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_admin = true
    )
  );

-- No hay política de INSERT pública: solo la Edge Function (service role) inserta,
-- lo que permite validar y evitar spam directo a la tabla.

-- Actualización (estado, notas): solo administradores
CREATE POLICY "sale_requests_update_admin"
  ON public.sale_requests FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_admin = true
    )
  );
