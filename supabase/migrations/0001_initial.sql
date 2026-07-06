-- Jigsaw Puzzles — initial schema (CLAUDE.md §8).
-- Apply with: supabase db push   (or run in the SQL editor)

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  -- Unique: register-puzzle's find-or-create upserts on name; without this,
  -- concurrent ingests would create duplicate categories.
  name text not null unique,
  sort_order int not null default 0,
  is_coming_soon boolean not null default false,
  thumbnail_url text,
  locked boolean not null default false,
  coin_price int,
  created_at timestamptz not null default now()
);

create table public.puzzles (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  image_url text not null,
  thumbnail_url text,
  image_width int not null,
  image_height int not null,
  source text not null default 'curated' check (source in ('curated', 'user_upload')),
  owner_user_id uuid references auth.users(id) on delete set null,
  sort_order int not null default 0,
  locked boolean not null default false,
  coin_price int,
  created_at timestamptz not null default now()
);

create table public.difficulty_configs (
  puzzle_id uuid not null references public.puzzles(id) on delete cascade,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  target_piece_count int not null,
  -- [max_seconds_for_three_stars, max_seconds_for_two_stars]
  star_time_thresholds int[] not null,
  primary key (puzzle_id, difficulty)
);

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Player',
  coin_balance int not null default 0,
  updated_at timestamptz not null default now()
);

create table public.user_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  puzzle_id uuid not null references public.puzzles(id) on delete cascade,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  completed boolean not null default false,
  best_stars int not null default 0 check (best_stars between 0 and 3),
  best_time_seconds int,
  updated_at timestamptz not null default now(),
  primary key (user_id, puzzle_id, difficulty)
);

-- Auto-create a profile row for every new (incl. anonymous) user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Server-side sync reconciliation (CLAUDE.md §5): highest-star-wins PER FIELD
-- at sync time — completed is OR'd, best_stars is greatest, best_time_seconds
-- is least of non-nulls — so a device with stale local state can never
-- regress a better remote record with a blind upsert. SECURITY INVOKER: RLS
-- still applies, and user_id is forced to auth.uid() so it cannot be spoofed.
create or replace function public.merge_user_progress(rows jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  r jsonb;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  for r in select * from jsonb_array_elements(rows) loop
    -- Skip rows that cannot belong to this database (progress earned against
    -- the bundled placeholder or local-dev catalogs has non-uuid puzzle ids).
    continue when (r->>'puzzle_id') is null
      or (r->>'puzzle_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or (r->>'difficulty') not in ('easy', 'medium', 'hard');
    begin
      insert into public.user_progress as up
        (user_id, puzzle_id, difficulty, completed, best_stars, best_time_seconds, updated_at)
      values (
        auth.uid(),
        (r->>'puzzle_id')::uuid,
        r->>'difficulty',
        coalesce((r->>'completed')::boolean, false),
        least(3, greatest(0, coalesce((r->>'best_stars')::int, 0))),
        (r->>'best_time_seconds')::int,
        now()
      )
      on conflict (user_id, puzzle_id, difficulty) do update set
        completed = up.completed or excluded.completed,
        best_stars = greatest(up.best_stars, excluded.best_stars),
        best_time_seconds = least(
          coalesce(up.best_time_seconds, excluded.best_time_seconds),
          coalesce(excluded.best_time_seconds, up.best_time_seconds)
        ),
        updated_at = now();
    exception when others then
      -- e.g. puzzle deleted from the catalog since this device last synced;
      -- one bad row must not sink the rest of the batch.
      continue;
    end;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.categories enable row level security;
alter table public.puzzles enable row level security;
alter table public.difficulty_configs enable row level security;
alter table public.profiles enable row level security;
alter table public.user_progress enable row level security;

-- Catalog is readable by everyone (incl. anonymous users); user uploads are
-- only visible to their owner. Writes go through service-role Edge Functions.
create policy "categories are readable" on public.categories
  for select using (true);

create policy "curated puzzles readable, uploads owner-only" on public.puzzles
  for select using (source = 'curated' or owner_user_id = auth.uid());

create policy "difficulty configs are readable" on public.difficulty_configs
  for select using (true);

-- Users can only touch their own profile and progress.
create policy "own profile select" on public.profiles
  for select using (auth.uid() = user_id);
create policy "own profile insert" on public.profiles
  for insert with check (auth.uid() = user_id);
create policy "own profile update" on public.profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own progress select" on public.user_progress
  for select using (auth.uid() = user_id);
create policy "own progress insert" on public.user_progress
  for insert with check (auth.uid() = user_id);
create policy "own progress update" on public.user_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Storage buckets
-- ---------------------------------------------------------------------------

-- Curated catalog images: public read.
insert into storage.buckets (id, name, public)
values ('puzzle-images', 'puzzle-images', true)
on conflict (id) do nothing;

-- User uploads: private; access via signed URLs after the (to-be-decided)
-- moderation step. See CLAUDE.md §6.2 — moderation approach is an open
-- decision that blocks the upload flow.
insert into storage.buckets (id, name, public)
values ('user-uploads', 'user-uploads', false)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Seed data (PLACEHOLDER — mirrors src/data/placeholderCatalog.ts; replace
-- with the real curated catalog via the register-puzzle Edge Function)
-- ---------------------------------------------------------------------------

-- Example:
-- insert into public.categories (name, sort_order) values ('Nature', 0);
-- insert into public.puzzles (category_id, name, image_url, image_width, image_height, sort_order)
--   select id, 'Misty Forest', 'https://picsum.photos/seed/nature-1/1200/900', 1200, 900, 0
--   from public.categories where name = 'Nature';
