-- Consentimiento de protección de datos (Ley N° 21.719)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS privacy_version     TEXT;

COMMENT ON COLUMN public.profiles.privacy_accepted_at IS 'Fecha/hora en que el usuario aceptó la política de privacidad';
COMMENT ON COLUMN public.profiles.privacy_version     IS 'Versión de la política aceptada';

-- Al registrarse por formulario, el consentimiento viaja en user_metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name, privacy_accepted_at, privacy_version)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NULLIF(NEW.raw_user_meta_data->>'privacy_accepted_at', '')::timestamptz,
    NULLIF(NEW.raw_user_meta_data->>'privacy_version', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
