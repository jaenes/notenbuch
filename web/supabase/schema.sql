-- Notenbuch: Tabellen für den verschlüsselten Sync.
-- Im Supabase-Dashboard unter „SQL Editor“ einfügen und ausführen (einmalig).
-- Der Server speichert NUR verschlüsselte Daten – keine Namen, keine Noten im Klartext.

create table if not exists public.notenbuch_profil (
  user_id   uuid primary key default auth.uid() references auth.users on delete cascade,
  salz      text not null,
  pruefwert jsonb not null,
  erstellt  timestamptz not null default now()
);

create table if not exists public.notenbuch_daten (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  id          text not null,
  geaendert   bigint not null,          -- Zeitstempel der Änderung auf dem Gerät (ms)
  geloescht   boolean not null default false,
  iv          text not null,
  daten       text not null,            -- AES-GCM-verschlüsselt
  server_zeit timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);

create index if not exists notenbuch_daten_zeit on public.notenbuch_daten (user_id, server_zeit);

-- Neuere Änderung gewinnt: ein älterer Stand überschreibt nie einen neueren.
create or replace function public.notenbuch_neuer_gewinnt() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.geaendert < old.geaendert then
    return null; -- Update verwerfen
  end if;
  new.server_zeit := clock_timestamp();
  return new;
end $$;

drop trigger if exists notenbuch_neuer_gewinnt on public.notenbuch_daten;
create trigger notenbuch_neuer_gewinnt before insert or update on public.notenbuch_daten
  for each row execute function public.notenbuch_neuer_gewinnt();

-- Jede Person sieht und ändert nur ihre eigenen Zeilen.
alter table public.notenbuch_profil enable row level security;
alter table public.notenbuch_daten  enable row level security;

drop policy if exists "eigenes Profil" on public.notenbuch_profil;
create policy "eigenes Profil" on public.notenbuch_profil
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "eigene Daten" on public.notenbuch_daten;
create policy "eigene Daten" on public.notenbuch_daten
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
