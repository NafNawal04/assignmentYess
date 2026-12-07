-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run

create table if not exists public.orders (
  id           uuid primary key default gen_random_uuid(),
  code         text unique not null,
  service      text not null check (service in ('proofreading','webapp','thesis')),
  price_usd    numeric(8,2) not null,
  whatsapp     text not null,
  deadline     date not null,
  notes        text,
  files        jsonb not null default '[]'::jsonb,
  status       text not null default 'received'
               check (status in ('received','verified','in_progress','preview_ready','paid','completed','cancelled')),
  preview_path text,   -- e.g. AY-7K2QXM/preview.pdf  (shown when status = preview_ready)
  final_path   text,   -- e.g. AY-7K2QXM/full-report.pdf (downloadable only when paid/completed)
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists orders_status_idx on public.orders (status, deadline);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
for each row execute function public.touch_updated_at();

-- Lock the table: no public policies, so only the backend's service-role key can read/write.
alter table public.orders enable row level security;

-- Newer Supabase projects don't auto-grant table access to service_role (the backend's secret key)
grant usage on schema public to service_role;
grant select, insert, update, delete on public.orders to service_role;

-- Private storage bucket for uploads, previews and final reports
insert into storage.buckets (id, name, public)
values ('order-files', 'order-files', false)
on conflict (id) do nothing;
