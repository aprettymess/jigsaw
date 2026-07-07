-- Leaderboards, user-upload moderation pipeline, and admin role.
-- Apply after 0001_initial.sql (SQL editor or `supabase db push`).

-- ---------------------------------------------------------------------------
-- Admin role
-- ---------------------------------------------------------------------------

alter table public.profiles add column if not exists is_admin boolean not null default false;

-- SECURITY DEFINER so RLS policies can consult it without recursive lookups.
create or replace function public.is_admin(uid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where user_id = uid), false)
$$;

-- Grant yourself admin (run manually, replacing the email):
--   update public.profiles set is_admin = true
--   where user_id = (select id from auth.users where email = 'you@example.com');

-- ---------------------------------------------------------------------------
-- User-upload moderation (CLAUDE.md §6.2, now in scope)
-- ---------------------------------------------------------------------------

alter table public.puzzles add column if not exists status text not null default 'approved'
  check (status in ('pending', 'approved', 'rejected'));
alter table public.puzzles add column if not exists moderation_notes text;

-- System category that hosts each user's own uploads.
insert into public.categories (name, sort_order, is_coming_soon)
values ('My Photos', 999, false)
on conflict (name) do nothing;

-- Visibility: approved curated content for everyone; your own uploads always
-- visible to you (any status); admins see everything (moderation queue).
drop policy if exists "curated puzzles readable, uploads owner-only" on public.puzzles;
create policy "puzzles readable" on public.puzzles
  for select using (
    (source = 'curated' and status = 'approved')
    or owner_user_id = auth.uid()
    or public.is_admin(auth.uid())
  );

-- Users create their own uploads, always starting in 'pending'.
create policy "own uploads insert" on public.puzzles
  for insert with check (
    source = 'user_upload' and owner_user_id = auth.uid() and status = 'pending'
  );

-- Users may remove their own uploads; admins moderate status.
create policy "own uploads delete" on public.puzzles
  for delete using (owner_user_id = auth.uid() and source = 'user_upload');

create policy "admin moderation update" on public.puzzles
  for update using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- Storage: user-uploads bucket is private; files live under <user_id>/...
create policy "user uploads insert own folder" on storage.objects
  for insert with check (
    bucket_id = 'user-uploads' and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "user uploads read own or admin" on storage.objects
  for select using (
    bucket_id = 'user-uploads'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin(auth.uid()))
  );
create policy "user uploads delete own" on storage.objects
  for delete using (
    bucket_id = 'user-uploads' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- Leaderboards (derived from user_progress — no separate submissions table;
-- the existing highest-star-wins sync feeds them automatically)
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER: exposes only (rank, display_name, time, stars) for
-- completed runs; user_progress rows stay private otherwise.
create or replace function public.get_leaderboard(
  p_puzzle_id uuid,
  p_difficulty text,
  p_limit int default 50
)
returns table (rank bigint, display_name text, best_time_seconds int, best_stars int)
language sql stable security definer
set search_path = public
as $$
  select
    row_number() over (order by up.best_time_seconds asc, up.updated_at asc) as rank,
    coalesce(nullif(pr.display_name, ''), 'Player') as display_name,
    up.best_time_seconds,
    up.best_stars
  from public.user_progress up
  join public.profiles pr on pr.user_id = up.user_id
  where up.puzzle_id = p_puzzle_id
    and up.difficulty = p_difficulty
    and up.completed
    and up.best_time_seconds is not null
  order by up.best_time_seconds asc, up.updated_at asc
  limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.get_my_rank(p_puzzle_id uuid, p_difficulty text)
returns bigint
language sql stable security definer
set search_path = public
as $$
  select rank from (
    select up.user_id,
           row_number() over (order by up.best_time_seconds asc, up.updated_at asc) as rank
    from public.user_progress up
    where up.puzzle_id = p_puzzle_id
      and up.difficulty = p_difficulty
      and up.completed
      and up.best_time_seconds is not null
  ) ranked
  where ranked.user_id = auth.uid()
$$;
