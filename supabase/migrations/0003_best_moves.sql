-- Competitive move tracking: fewest-moves record per (user, puzzle, difficulty).
-- Par = piece count; hints cost a move. Apply after 0002.

alter table public.user_progress add column if not exists best_moves int
  check (best_moves is null or best_moves >= 1);

-- merge rule: best_moves is the LEAST of non-nulls (replay only improves).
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
    continue when (r->>'puzzle_id') is null
      or (r->>'puzzle_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or (r->>'difficulty') not in ('easy', 'medium', 'hard');
    begin
      insert into public.user_progress as up
        (user_id, puzzle_id, difficulty, completed, best_stars, best_time_seconds, best_moves, updated_at)
      values (
        auth.uid(),
        (r->>'puzzle_id')::uuid,
        r->>'difficulty',
        coalesce((r->>'completed')::boolean, false),
        least(3, greatest(0, coalesce((r->>'best_stars')::int, 0))),
        (r->>'best_time_seconds')::int,
        nullif(greatest(coalesce((r->>'best_moves')::int, 0), 0), 0),
        now()
      )
      on conflict (user_id, puzzle_id, difficulty) do update set
        completed = up.completed or excluded.completed,
        best_stars = greatest(up.best_stars, excluded.best_stars),
        best_time_seconds = least(
          coalesce(up.best_time_seconds, excluded.best_time_seconds),
          coalesce(excluded.best_time_seconds, up.best_time_seconds)
        ),
        best_moves = least(
          coalesce(up.best_moves, excluded.best_moves),
          coalesce(excluded.best_moves, up.best_moves)
        ),
        updated_at = now();
    exception when others then
      continue;
    end;
  end loop;
end;
$$;

-- leaderboard now also exposes the fewest-moves record.
drop function if exists public.get_leaderboard(uuid, text, int);
create or replace function public.get_leaderboard(
  p_puzzle_id uuid,
  p_difficulty text,
  p_limit int default 50
)
returns table (rank bigint, display_name text, best_time_seconds int, best_stars int, best_moves int)
language sql stable security definer
set search_path = public
as $$
  select
    row_number() over (order by up.best_time_seconds asc, up.updated_at asc) as rank,
    coalesce(nullif(pr.display_name, ''), 'Player') as display_name,
    up.best_time_seconds,
    up.best_stars,
    up.best_moves
  from public.user_progress up
  join public.profiles pr on pr.user_id = up.user_id
  where up.puzzle_id = p_puzzle_id
    and up.difficulty = p_difficulty
    and up.completed
    and up.best_time_seconds is not null
  order by up.best_time_seconds asc, up.updated_at asc
  limit least(greatest(p_limit, 1), 100)
$$;
