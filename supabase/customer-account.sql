-- Run after schema.sql and admin-panel.sql.
-- Existing anonymous service requests are intentionally not linked to accounts.
begin;

alter table public.service_requests
  add column if not exists user_id uuid references auth.users(id) on delete set null;
create index if not exists service_requests_user_created_idx
  on public.service_requests (user_id, created_at desc) where user_id is not null;

create table if not exists public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  phone text not null default '' check (char_length(phone) <= 32),
  updated_at timestamptz not null default now()
);

create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  first_name text not null check (char_length(first_name) between 2 and 80),
  last_name text not null check (char_length(last_name) between 2 and 80),
  phone text not null check (char_length(phone) between 9 and 32),
  address text not null check (char_length(address) between 5 and 180),
  postal_code text not null check (postal_code ~ '^[0-9]{2}-[0-9]{3}$'),
  city text not null check (char_length(city) between 2 and 100),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists customer_addresses_one_default_idx
  on public.customer_addresses (user_id) where is_default;
create index if not exists customer_addresses_user_idx
  on public.customer_addresses (user_id, created_at);

create table if not exists public.product_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 60),
  rating integer not null check (rating between 1 and 5),
  body text not null check (char_length(body) between 10 and 2000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);
create index if not exists product_reviews_moderation_idx
  on public.product_reviews (status, created_at desc);
create index if not exists order_items_product_order_idx
  on public.order_items (product_id, order_id) where product_id is not null;

alter table public.customer_profiles enable row level security;
alter table public.customer_addresses enable row level security;
alter table public.product_favorites enable row level security;
alter table public.product_reviews enable row level security;

revoke all on public.customer_profiles, public.customer_addresses,
  public.product_favorites, public.product_reviews from public, anon, authenticated;
grant select on public.customer_profiles, public.customer_addresses,
  public.product_favorites, public.product_reviews to authenticated;

drop policy if exists "Customers can read their own profile details" on public.customer_profiles;
create policy "Customers can read their own profile details" on public.customer_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Customers can read their own addresses" on public.customer_addresses;
create policy "Customers can read their own addresses" on public.customer_addresses
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Customers can read their own favorites" on public.product_favorites;
create policy "Customers can read their own favorites" on public.product_favorites
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Customers can read their own reviews" on public.product_reviews;
create policy "Customers can read their own reviews" on public.product_reviews
  for select to authenticated using ((select auth.uid()) = user_id);

commit;
