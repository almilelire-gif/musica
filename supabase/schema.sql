-- Mile: biblioteca de cada usuario en Supabase.
-- Ejecutar una vez en Supabase → SQL Editor → New query → pegar → Run.
-- Seguridad por fila: cada persona solo puede leer y cambiar su propia biblioteca.

create table if not exists public.libraries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.libraries enable row level security;

drop policy if exists "leer mi biblioteca" on public.libraries;
drop policy if exists "crear mi biblioteca" on public.libraries;
drop policy if exists "cambiar mi biblioteca" on public.libraries;
drop policy if exists "borrar mi biblioteca" on public.libraries;

create policy "leer mi biblioteca" on public.libraries
  for select using (auth.uid() = user_id);
create policy "crear mi biblioteca" on public.libraries
  for insert with check (auth.uid() = user_id);
create policy "cambiar mi biblioteca" on public.libraries
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "borrar mi biblioteca" on public.libraries
  for delete using (auth.uid() = user_id);
