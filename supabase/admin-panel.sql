-- Run after schema.sql, stripe.sql, order-archive.sql and product-images.sql.
-- Assign admin roles only from the Supabase SQL editor or another trusted backend:
-- insert into public.profiles (id, role) values ('USER_UUID', 'admin')
-- on conflict (id) do update set role = excluded.role, updated_at = now();
begin;

alter table public.products add column if not exists deleted_at timestamptz;
alter table public.orders add column if not exists paid_at timestamptz;
alter table public.order_items add column if not exists configuration_id uuid;

-- Older orders still marked "paid" were confirmed by Stripe. Their creation
-- date is an approximation; other historical statuses need manual verification.
update public.orders set paid_at = created_at
where paid_at is null and status = 'paid';

-- Preserve the previously authorized, confirmed owner when moving to roles.
insert into public.profiles (id, role)
select id, 'admin' from auth.users
where lower(email) = 'k.bokrzeski@gmail.com' and email_confirmed_at is not null
on conflict (id) do update set role = 'admin', updated_at = now();

create table if not exists public.component_categories (
  key text primary key check (key ~ '^[A-Za-z][A-Za-z0-9_-]{0,39}$'),
  label text not null check (char_length(label) between 2 and 80),
  short_label text not null check (char_length(short_label) between 1 and 12),
  active boolean not null default true,
  sort_order integer not null default 0
);

insert into public.component_categories (key, label, short_label, sort_order) values
  ('CPU', 'Procesor', 'CPU', 10),
  ('Motherboard', 'Płyta główna', 'MOBO', 20),
  ('GPU', 'Karta graficzna', 'GPU', 30),
  ('RAM', 'Pamięć RAM', 'RAM', 40),
  ('Storage', 'Dysk SSD', 'SSD', 50),
  ('Cooler', 'Chłodzenie', 'COOL', 60),
  ('Case', 'Obudowa', 'CASE', 70),
  ('PSU', 'Zasilacz', 'PSU', 80)
on conflict (key) do nothing;

create table if not exists public.component_manufacturers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100)
);
create unique index if not exists component_manufacturers_name_idx
  on public.component_manufacturers (lower(name));
insert into public.component_manufacturers (name)
select distinct brand from public.products
where product_type = 'component' and length(trim(brand)) > 0
on conflict do nothing;

create table if not exists public.component_incompatibilities (
  product_a uuid not null references public.products(id) on delete cascade,
  product_b uuid not null references public.products(id) on delete cascade,
  primary key (product_a, product_b),
  check (product_a < product_b)
);

create table if not exists public.saved_configurations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  items jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists saved_configurations_user_created_idx
  on public.saved_configurations (user_id, created_at desc);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  email text not null,
  phone text,
  service_type text not null,
  description text not null,
  status text not null default 'new' check (status in ('new', 'diagnosis', 'repair', 'ready', 'completed', 'cancelled')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.service_history (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  status text not null,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists service_history_request_created_idx
  on public.service_history (request_id, created_at desc);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  email text not null,
  phone text,
  budget_cents integer check (budget_cents >= 0),
  purpose text not null,
  preferences jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new', 'in_progress', 'contacted', 'closed')),
  admin_notes text not null default '',
  configuration jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  id smallint primary key default 1 check (id = 1),
  logo_url text,
  company_name text not null default 'VoltarisPC',
  company_details text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  shipping_description text not null default '',
  delivery_cost_cents integer not null default 0 check (delivery_cost_cents between 0 and 10000000),
  payment_description text not null default '',
  stripe_enabled boolean not null default true,
  seo_title text not null default 'VoltarisPC — POWER YOUR SETUP.',
  seo_description text not null default 'Wybierz komputer dopasowany do swoich potrzeb, sprawdź dostępne zestawy i poznaj ofertę VoltarisPC.',
  announcement text not null default 'SPRZĘT WYBRANY. KOMPUTER ZŁOŻONY. GOTOWY NA WIĘCEJ.',
  hero_message text not null default 'Wybierz gotowy komputer dopasowany do swoich potrzeb. Jeśli szukasz czegoś konkretnego, poproś nas o indywidualną wycenę.',
  terms_text text not null default '',
  privacy_text text not null default '',
  cookies_text text not null default '',
  returns_text text not null default '',
  warranty_text text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (1) on conflict (id) do nothing;

alter table public.component_categories enable row level security;
alter table public.component_manufacturers enable row level security;
alter table public.component_incompatibilities enable row level security;
alter table public.saved_configurations enable row level security;
alter table public.contact_messages enable row level security;
alter table public.service_requests enable row level security;
alter table public.service_history enable row level security;
alter table public.quotations enable row level security;
alter table public.store_settings enable row level security;

revoke insert, update, delete on public.profiles from public, anon, authenticated;
revoke insert (role), update (role) on public.profiles from public, anon, authenticated;
revoke all on public.component_categories, public.component_manufacturers,
  public.component_incompatibilities, public.saved_configurations,
  public.contact_messages, public.service_requests, public.service_history,
  public.quotations, public.store_settings from public, anon, authenticated;
grant select on public.component_categories, public.component_incompatibilities,
  public.store_settings to anon, authenticated;
grant select on public.saved_configurations to authenticated;

drop policy if exists "Anyone can read active products" on public.products;
create policy "Anyone can read active products" on public.products
  for select to anon, authenticated using (active = true and deleted_at is null);

drop policy if exists "Anyone can read active component categories" on public.component_categories;
create policy "Anyone can read active component categories" on public.component_categories
  for select to anon, authenticated using (active = true);
drop policy if exists "Anyone can read incompatibility rules" on public.component_incompatibilities;
create policy "Anyone can read incompatibility rules" on public.component_incompatibilities
  for select to anon, authenticated using (true);
drop policy if exists "Anyone can read store settings" on public.store_settings;
create policy "Anyone can read store settings" on public.store_settings
  for select to anon, authenticated using (true);
drop policy if exists "Users can read their own configurations" on public.saved_configurations;
create policy "Users can read their own configurations" on public.saved_configurations
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'product-images' and (
      (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
      or exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
    )
  );
drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images" on storage.objects
  for delete to authenticated using (
    bucket_id = 'product-images' and (
      (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
      or exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
    )
  );

commit;
