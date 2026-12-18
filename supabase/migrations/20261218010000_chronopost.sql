-- Chronopost : transporteur de chaque colis (La Poste ou Chronopost)
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS carrier text;
