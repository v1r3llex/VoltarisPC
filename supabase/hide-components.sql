-- Legacy filename: components are now part of the public configurator.
-- Run admin-panel.sql after this script to also exclude deleted products.
drop policy if exists "Anyone can read active products" on public.products;
create policy "Anyone can read active products"
  on public.products for select to anon, authenticated
  using (active = true);
