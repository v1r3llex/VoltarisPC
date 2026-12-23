-- Run after schema.sql and admin-panel.sql.
-- Prices are intentionally unset until an administrator enters them.
begin;

create table if not exists public.optimization_packages (
  code text primary key check (code in ('basic', 'gaming', 'extreme')),
  name text not null check (char_length(name) between 2 and 80),
  features jsonb not null check (jsonb_typeof(features) = 'array'),
  price_cents integer check (price_cents between 0 and 100000000),
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.optimization_packages (code, name, features, sort_order) values
  ('basic', 'BASIC', '["Podstawowa optymalizacja Windows","Ograniczenie zbędnych procesów","Podstawowa konfiguracja systemu"]'::jsonb, 10),
  ('gaming', 'GAMING', '["Optymalizacja Windows","Optymalizacja ustawień gier","Poprawa stabilności FPS","Optymalizacja opóźnień","Konfiguracja sterowników"]'::jsonb, 20),
  ('extreme', 'EXTREME', '["Kompleksowa optymalizacja","Indywidualne dopasowanie ustawień","Diagnostyka wydajności","Testy stabilności","Optymalizacja temperatur","Indywidualna konsultacja"]'::jsonb, 30)
on conflict (code) do nothing;

create table if not exists public.optimization_settings (
  id smallint primary key default 1 check (id = 1),
  accepting_requests boolean not null default true,
  notice text not null default '' check (char_length(notice) <= 500),
  updated_at timestamptz not null default now()
);
insert into public.optimization_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.optimization_form_tokens (
  id uuid primary key default gen_random_uuid(),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 hours'),
  consumed_at timestamptz
);
create index if not exists optimization_form_tokens_issued_idx on public.optimization_form_tokens (issued_at);
create index if not exists optimization_form_tokens_expires_idx on public.optimization_form_tokens (expires_at);

create table if not exists public.optimization_requests (
  id uuid primary key default gen_random_uuid(),
  request_number bigint generated always as identity unique,
  idempotency_key uuid not null unique,
  client_name text not null check (char_length(client_name) between 2 and 120),
  phone text not null check (char_length(phone) between 9 and 32),
  phone_normalized text not null check (phone_normalized ~ '^[0-9]{9,15}$'),
  email text check (email is null or char_length(email) <= 254),
  preferred_time text check (preferred_time is null or preferred_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  message text not null default '' check (char_length(message) <= 2000),
  package_code text references public.optimization_packages(code) on delete set null,
  package_name text not null,
  package_price_cents integer check (package_price_cents >= 0),
  package_features jsonb not null default '[]'::jsonb check (jsonb_typeof(package_features) = 'array'),
  request_data jsonb not null check (jsonb_typeof(request_data) = 'object'),
  consent_text text not null,
  consent_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'awaiting_contact', 'contacted', 'scheduled', 'awaiting_payment', 'in_progress', 'completed', 'cancelled')),
  agreed_price_cents integer check (agreed_price_cents between 0 and 100000000),
  admin_notes text not null default '' check (char_length(admin_notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists optimization_requests_status_created_idx on public.optimization_requests (status, created_at desc);
create index if not exists optimization_requests_phone_created_idx on public.optimization_requests (phone_normalized, created_at desc);
create index if not exists optimization_requests_created_idx on public.optimization_requests (created_at desc);

alter table public.optimization_packages enable row level security;
alter table public.optimization_settings enable row level security;
alter table public.optimization_form_tokens enable row level security;
alter table public.optimization_requests enable row level security;

revoke all on public.optimization_packages, public.optimization_settings,
  public.optimization_form_tokens, public.optimization_requests from public, anon, authenticated;
revoke all on sequence public.optimization_requests_request_number_seq from public, anon, authenticated;

commit;
