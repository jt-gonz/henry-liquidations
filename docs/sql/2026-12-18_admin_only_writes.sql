-- Admin-only writes on catalog tables + webhook idempotency.
--
-- NOT APPLIED YET. Review, then run once in the Supabase SQL editor
-- (Dashboard > SQL Editor). Safe to re-run.
--
-- Why: the old policies let ANY authenticated user insert/update/delete
-- products (see Plan.md). With email sign-ups enabled, anyone could create
-- an account with the public anon key and edit the catalog through the
-- REST API, without ever touching the website.
--
-- The website itself writes with the service-role key, which bypasses RLS,
-- so nothing in the app changes. These policies only matter for direct API
-- access.
--
-- An "admin" in the database is a user whose app_metadata.role is 'admin'.
-- To make yourself one (run once, with your login email):
--   update auth.users
--      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'
--    where email = 'YOUR_EMAIL_HERE';
-- (Users can't change app_metadata themselves, unlike user_metadata.)

begin;

-- 1. Helper: is the caller an admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
$$;

-- 2. Remove every existing INSERT/UPDATE/DELETE/ALL policy on the catalog
--    tables. SELECT policies (public read) are left exactly as they are.
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and tablename in ('products', 'categories', 'product_sets')
       and cmd <> 'SELECT'
  loop
    execute format('drop policy %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

-- 3. Make sure RLS is on, then allow writes for admins only.
do $$
declare
  t text;
begin
  foreach t in array array['products', 'categories', 'product_sets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "admins insert %1$s" on public.%1$I for insert to authenticated with check (public.is_admin())', t);
    execute format(
      'create policy "admins update %1$s" on public.%1$I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format(
      'create policy "admins delete %1$s" on public.%1$I for delete to authenticated using (public.is_admin())', t);
  end loop;
end $$;

-- 4. Product images bucket: anyone can view, only admins can change.
drop policy if exists "admins write product-images" on storage.objects;
drop policy if exists "admins update product-images" on storage.objects;
drop policy if exists "admins delete product-images" on storage.objects;
-- Review any older write policies on this bucket with the query at the
-- bottom and drop them by name; they can't be matched reliably here.
create policy "admins write product-images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());
create policy "admins update product-images" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
create policy "admins delete product-images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- 5. Stock RPC: only the server (service role) may decrement stock.
--    Without this, anyone with the anon key could zero out inventory.
do $$
declare
  fn regprocedure;
begin
  for fn in select oid::regprocedure from pg_proc
             where proname = 'decrement_stock' and pronamespace = 'public'::regnamespace
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $$;

commit;

-- 6. Webhook idempotency: one order per Stripe Checkout Session.
--    First check for existing duplicates (must return no rows):
--      select stripe_session_id, count(*) from public.orders
--       group by 1 having count(*) > 1;
--    If it returns rows, keep one order per session, then run:
create unique index if not exists orders_stripe_session_id_key
  on public.orders (stripe_session_id);

-- ── Verify ───────────────────────────────────────────────────────
-- Remaining policies on the affected tables:
--   select tablename, policyname, cmd, roles, qual, with_check
--     from pg_policies
--    where (schemaname = 'public' and tablename in ('products','categories','product_sets'))
--       or (schemaname = 'storage' and tablename = 'objects')
--    order by tablename, cmd;

