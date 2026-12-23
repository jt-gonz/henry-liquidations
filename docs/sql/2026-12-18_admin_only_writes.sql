-- Admin-only database writes (corrected 2026-12-23 against the live database).
-- Run once, as a whole, in Supabase Dashboard > SQL Editor. Safe to re-run.
-- The website only reads with the public key and writes with the service role,
-- so checkout, the order webhook, stock updates and admin logins are unaffected.
-- Both current logins already have app_metadata.role = 'admin'.

begin;

-- 1. Helper: is the caller an admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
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
       and tablename in ('products', 'categories', 'product_sets', 'quotes')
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
  foreach t in array array['products', 'categories', 'product_sets', 'quotes'] loop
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
drop policy if exists "Authenticated upload to product-images" on storage.objects;
drop policy if exists "Authenticated update on product-images" on storage.objects;
drop policy if exists "Authenticated delete on product-images" on storage.objects;
drop policy if exists "admins write product-images" on storage.objects;
drop policy if exists "admins update product-images" on storage.objects;
drop policy if exists "admins delete product-images" on storage.objects;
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

-- Check afterwards: every write policy should say "admins ...", and
-- both columns below should be false.
select tablename, policyname, cmd from pg_policies
 where schemaname in ('public','storage') and cmd <> 'SELECT' order by 1, 3;
select has_function_privilege('anon', 'public.decrement_stock(uuid,integer)', 'execute') as anon_can,
       has_function_privilege('authenticated', 'public.decrement_stock(uuid,integer)', 'execute') as login_can;
