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

-- ---------------------------------------------------------------------------
-- Caché compartida: canción del catálogo → vídeo de YouTube con el que suena.
-- Así cada canción se busca en YouTube (100 unidades de cupo) una sola vez para todos.
-- La lee cualquiera; solo escriben usuarios con cuenta. Solo guarda ids públicos, nada personal.
-- ---------------------------------------------------------------------------

create table if not exists public.video_map (
  -- "isrc:ES03H2600023" o "t:quevedo|elbaifo"
  key text primary key check (char_length(key) between 3 and 300),
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  updated_at timestamptz not null default now()
);

alter table public.video_map enable row level security;

drop policy if exists "leer vídeos" on public.video_map;
drop policy if exists "añadir vídeos" on public.video_map;
drop policy if exists "actualizar vídeos" on public.video_map;

create policy "leer vídeos" on public.video_map
  for select using (true);
create policy "añadir vídeos" on public.video_map
  for insert to authenticated with check (true);
create policy "actualizar vídeos" on public.video_map
  for update to authenticated using (true) with check (true);

-- Portadas oficiales: canción → disco de MusicBrainz (su portada está en Cover Art Archive).
-- La misma idea que video_map: lo que encuentra un usuario les sirve a todos y no se vuelve
-- a preguntar a MusicBrainz. release_group vacío = esa canción no tiene disco reconocible.
create table if not exists public.cover_map (
  key text primary key check (char_length(key) between 3 and 300),
  release_group text not null check (release_group = '' or release_group ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  updated_at timestamptz not null default now()
);

alter table public.cover_map enable row level security;

drop policy if exists "leer portadas" on public.cover_map;
drop policy if exists "añadir portadas" on public.cover_map;
drop policy if exists "actualizar portadas" on public.cover_map;

create policy "leer portadas" on public.cover_map
  for select using (true);
create policy "añadir portadas" on public.cover_map
  for insert to authenticated with check (true);
create policy "actualizar portadas" on public.cover_map
  for update to authenticated using (true) with check (true);
