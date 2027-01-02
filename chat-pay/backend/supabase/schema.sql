-- CHAT-Pay Supabase schema (applied 2026-12-27 to project "chat-pay"
-- ref yeympzoyaukrpzlvvndk as migration `create_chatpay_tables`).
-- Re-run safe: tables/seeds use IF NOT EXISTS / ON CONFLICT DO NOTHING,
-- policies are dropped and recreated.

create table if not exists public.chatpay_users (
  id text primary key,
  phone text not null unique,
  name text,
  balance_paisa integer not null default 1000,
  pack jsonb not null default '{"code":"+880","mins":0,"label":""}'::jsonb,
  agent jsonb not null default '{}'::jsonb,
  tx jsonb not null default '[]'::jsonb,
  push_subscriptions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.chatpay_otps (
  phone text primary key,
  hash text not null,
  expires_at bigint not null,
  attempts integer not null default 0
);

create table if not exists public.chatpay_payments (
  id text primary key,
  user_id text not null references public.chatpay_users(id) on delete cascade,
  provider text not null,
  amount_paisa integer not null,
  status text not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists public.chatpay_calls (
  id text primary key,
  user_id text not null references public.chatpay_users(id) on delete cascade,
  to_number text,
  seconds integer not null default 0,
  charge_paisa integer not null default 0,
  from_pack_mins numeric not null default 0,
  country text,
  status text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chatpay_rates (
  code text primary key, name text not null, flag text, rate_paisa integer not null
);

create table if not exists public.chatpay_packages (
  id text primary key, name text not null, mins integer not null,
  price_paisa integer not null, code text not null
);

create table if not exists public.chatpay_counters (
  kind text primary key, value integer not null
);

create index if not exists chatpay_payments_user_idx on public.chatpay_payments(user_id);
create index if not exists chatpay_calls_user_idx on public.chatpay_calls(user_id);

insert into public.chatpay_rates (code,name,flag,rate_paisa) values
  ('+880','Bangladesh','🇧🇩',130),('+966','Saudi Arabia','🇸🇦',280),('+971','UAE','🇦🇪',320),
  ('+974','Qatar','🇶🇦',310),('+965','Kuwait','🇰🇼',300),('+968','Oman','🇴🇲',290),
  ('+973','Bahrain','🇧🇭',300),('+60','Malaysia','🇲🇾',190),('+91','India','🇮🇳',160),
  ('+92','Pakistan','🇵🇰',220),('+65','Singapore','🇸🇬',200),('+44','United Kingdom','🇬🇧',250),
  ('+39','Italy','🇮🇹',240),('+1','USA / Canada','🇺🇸',180)
on conflict (code) do nothing;

insert into public.chatpay_packages (id,name,mins,price_paisa,code) values
  ('bd30','Bangladesh 30 min',30,3500,'+880'),('bd100','Bangladesh 100 min',100,11000,'+880'),
  ('bd400','Bangladesh 400 min',400,48000,'+880'),('bd500','Bangladesh 500 min',500,50000,'+880'),
  ('sa100','Saudi Arabia 100 min',100,24000,'+966'),('ae100','UAE 100 min',100,28000,'+971'),
  ('in200','India 200 min',200,28000,'+91')
on conflict (id) do nothing;

insert into public.chatpay_counters (kind,value) values ('user',1),('payment',1),('call',1)
on conflict (kind) do nothing;

-- NOTE: policies below allow anon/authenticated too because the backend may be
-- configured with the publishable/anon key. Prefer the service_role key
-- (SUPABASE_SERVICE_ROLE_KEY, server-only) and tighten these policies before
-- exposing the tables to browsers directly.
alter table public.chatpay_users enable row level security;
alter table public.chatpay_otps enable row level security;
alter table public.chatpay_payments enable row level security;
alter table public.chatpay_calls enable row level security;
alter table public.chatpay_rates enable row level security;
alter table public.chatpay_packages enable row level security;
alter table public.chatpay_counters enable row level security;

drop policy if exists chatpay_backend_all on public.chatpay_users;
create policy chatpay_backend_all on public.chatpay_users for all to anon, authenticated, service_role using (true) with check (true);
drop policy if exists chatpay_backend_all on public.chatpay_otps;
create policy chatpay_backend_all on public.chatpay_otps for all to anon, authenticated, service_role using (true) with check (true);
drop policy if exists chatpay_backend_all on public.chatpay_payments;
create policy chatpay_backend_all on public.chatpay_payments for all to anon, authenticated, service_role using (true) with check (true);
drop policy if exists chatpay_backend_all on public.chatpay_calls;
create policy chatpay_backend_all on public.chatpay_calls for all to anon, authenticated, service_role using (true) with check (true);
drop policy if exists chatpay_backend_all on public.chatpay_rates;
create policy chatpay_backend_all on public.chatpay_rates for all to anon, authenticated, service_role using (true) with check (true);
drop policy if exists chatpay_backend_all on public.chatpay_packages;
create policy chatpay_backend_all on public.chatpay_packages for all to anon, authenticated, service_role using (true) with check (true);
drop policy if exists chatpay_backend_all on public.chatpay_counters;
create policy chatpay_backend_all on public.chatpay_counters for all to anon, authenticated, service_role using (true) with check (true);
