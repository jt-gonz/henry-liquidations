-- What shoppers put in their carts, so /admin/carts can show the products that
-- get added but not bought. Run once, as a whole. Safe to re-run.
--
-- One row per visitor and product. RLS is on with no policies, so the public
-- key can't read or write it. Only the server (service role) can.

begin;

create table if not exists public.cart_lines (
  -- The anonymous id from the `vid` cookie, as in page_views.
  visitor_id text not null,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity integer not null check (quantity > 0),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The last delivery price shown to this visitor while the item was in the cart.
  delivery_fee numeric,
  checkout_at timestamptz,
  removed_at timestamptz,
  ordered_at timestamptz,
  primary key (visitor_id, product_id)
);
alter table public.cart_lines enable row level security;
create index if not exists cart_lines_updated_idx on public.cart_lines (updated_at desc);
create index if not exists cart_lines_product_idx on public.cart_lines (product_id);

commit;
