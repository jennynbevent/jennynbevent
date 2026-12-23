-- Boutique en pause + tolérance de retard des locations
alter table public.shops add column if not exists shop_pause jsonb;
alter table public.products add column if not exists rental_tolerance_hours int not null default 2;
