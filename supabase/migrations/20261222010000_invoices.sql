-- Factures (créées depuis le tableau de bord). Numéro qui se suit sans trou : JNB-2026-0001…
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  order_key text not null,              -- panier (cart_ref) ou commande seule (id)
  order_ids uuid[] not null,
  year int not null,
  seq int not null,
  number text not null,
  data jsonb not null,                  -- contenu figé de la facture
  total numeric not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  sent_to text,
  unique (shop_id, order_key),
  unique (shop_id, number)
);
alter table public.invoices enable row level security;

create or replace function public.create_invoice(p_shop uuid, p_key text, p_ids uuid[], p_data jsonb, p_total numeric, p_prefix text)
returns public.invoices
language plpgsql security definer set search_path = public as $$
declare
  v public.invoices;
  y int := extract(year from (now() at time zone 'Europe/Paris'))::int;
  n int;
begin
  perform pg_advisory_xact_lock(hashtext('invoice:' || p_shop::text));
  select * into v from public.invoices where shop_id = p_shop and order_key = p_key;
  if found then return v; end if;
  select coalesce(max(seq), 0) + 1 into n from public.invoices where shop_id = p_shop and year = y;
  insert into public.invoices (shop_id, order_key, order_ids, year, seq, number, data, total)
  values (p_shop, p_key, p_ids, y, n, p_prefix || '-' || y || '-' || lpad(n::text, 4, '0'), p_data, p_total)
  returning * into v;
  return v;
end $$;
revoke all on function public.create_invoice(uuid, text, uuid[], jsonb, numeric, text) from public, anon, authenticated;
