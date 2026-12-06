-- Adjuntos (fotos / documentos) en solicitudes de venta
ALTER TABLE public.sale_requests
  ADD COLUMN IF NOT EXISTS attachments TEXT[] NOT NULL DEFAULT '{}';

-- Bucket PRIVADO con límites de tamaño y tipo de archivo
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'sale-attachments',
  'sale-attachments',
  false,
  10485760, -- 10 MB por archivo
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Cualquier persona (incluso sin cuenta) puede SUBIR al bucket, pero no leer ni borrar
DROP POLICY IF EXISTS "sale_attachments_insert_public" ON storage.objects;
CREATE POLICY "sale_attachments_insert_public"
  ON storage.objects FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id = 'sale-attachments');

-- Solo administradores pueden leer / eliminar
DROP POLICY IF EXISTS "sale_attachments_select_admin" ON storage.objects;
CREATE POLICY "sale_attachments_select_admin"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'sale-attachments'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );

DROP POLICY IF EXISTS "sale_attachments_delete_admin" ON storage.objects;
CREATE POLICY "sale_attachments_delete_admin"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'sale-attachments'
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.is_admin = true)
  );
