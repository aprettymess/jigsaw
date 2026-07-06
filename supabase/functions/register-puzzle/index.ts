/**
 * Edge Function: admin content ingestion (CLAUDE.md §6.1). A full admin UI is
 * out of scope for v1 — this function is the "just add images" path: register
 * a new curated image (and optionally its category) with one authenticated
 * POST. No client code changes are needed to ship new content.
 *
 * Deploy: supabase functions deploy register-puzzle
 * Secret: supabase secrets set ADMIN_INGEST_SECRET=<random-long-string>
 *
 * POST headers: x-admin-secret: <ADMIN_INGEST_SECRET>
 * POST body:
 * {
 *   "categoryName": "Nature",            // created if it doesn't exist
 *   "name": "Misty Forest",
 *   "imageUrl": "https://.../image.jpg", // typically a puzzle-images bucket URL
 *   "thumbnailUrl": "https://...",       // optional
 *   "imageWidth": 1200,
 *   "imageHeight": 900,
 *   "sortOrder": 0,                      // optional
 *   "locked": false,                     // optional (§9 monetization flags)
 *   "coinPrice": null,                   // optional
 *   "difficultyConfigs": [               // optional; omit to use client defaults
 *     { "difficulty": "easy", "targetPieceCount": 30, "starTimeThresholds": [240, 480] }
 *   ]
 * }
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  const secret = Deno.env.get('ADMIN_INGEST_SECRET');
  if (!secret || req.headers.get('x-admin-secret') !== secret) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    const body = await req.json();
    if (!body.categoryName || !body.name || !body.imageUrl || !body.imageWidth || !body.imageHeight) {
      return json({ error: 'categoryName, name, imageUrl, imageWidth, imageHeight are required' }, 400);
    }

    // Validate difficulty configs BEFORE any insert so a bad payload cannot
    // leave a half-registered puzzle behind.
    const configs: Array<{ difficulty: string; targetPieceCount: number; starTimeThresholds: number[] }> =
      Array.isArray(body.difficultyConfigs) ? body.difficultyConfigs : [];
    for (const c of configs) {
      if (
        !['easy', 'medium', 'hard'].includes(c?.difficulty) ||
        !Number.isFinite(c?.targetPieceCount) ||
        c.targetPieceCount < 4 ||
        !Array.isArray(c?.starTimeThresholds) ||
        c.starTimeThresholds.length !== 2 ||
        !c.starTimeThresholds.every((t: unknown) => Number.isFinite(t) && (t as number) > 0)
      ) {
        return json(
          {
            error:
              'each difficultyConfig needs difficulty easy|medium|hard, targetPieceCount >= 4, starTimeThresholds [threeStarMax, twoStarMax]',
          },
          400,
        );
      }
    }

    // Find-or-create the category, idempotently: categories.name is UNIQUE and
    // the upsert returns the existing row on conflict, so concurrent ingests
    // of the same new category cannot create duplicates.
    const { data: category, error: catError } = await supabase
      .from('categories')
      .upsert({ name: body.categoryName }, { onConflict: 'name' })
      .select('id')
      .single();
    if (catError) return json({ error: `category upsert failed: ${catError.message}` }, 500);
    const categoryId = category.id as string;

    const { data: puzzle, error: puzzleError } = await supabase
      .from('puzzles')
      .insert({
        category_id: categoryId,
        name: body.name,
        image_url: body.imageUrl,
        thumbnail_url: body.thumbnailUrl ?? null,
        image_width: body.imageWidth,
        image_height: body.imageHeight,
        source: 'curated',
        sort_order: body.sortOrder ?? 0,
        locked: body.locked ?? false,
        coin_price: body.coinPrice ?? null,
      })
      .select('id')
      .single();
    if (puzzleError) return json({ error: `puzzle insert failed: ${puzzleError.message}` }, 500);

    if (configs.length > 0) {
      const rows = configs.map((c) => ({
        puzzle_id: puzzle.id,
        difficulty: c.difficulty,
        target_piece_count: c.targetPieceCount,
        star_time_thresholds: c.starTimeThresholds,
      }));
      const { error: configError } = await supabase.from('difficulty_configs').insert(rows);
      if (configError) {
        // No cross-table transactions through PostgREST: roll back manually so
        // a failed ingest never leaves an orphan puzzle in the catalog.
        await supabase.from('puzzles').delete().eq('id', puzzle.id);
        return json({ error: `difficulty configs insert failed: ${configError.message}` }, 500);
      }
    }

    return json({ ok: true, puzzleId: puzzle.id, categoryId }, 200);
  } catch (err) {
    return json({ error: `Invalid request: ${err instanceof Error ? err.message : String(err)}` }, 400);
  }
});

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
