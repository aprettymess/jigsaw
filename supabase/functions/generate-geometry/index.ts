/**
 * Edge Function: compute interlocking piece geometry for a puzzle image
 * (CLAUDE.md §6.2 step 3). Returns geometry JSON only — no per-piece image
 * files are generated server-side; the client masks the source image with
 * Skia using these paths.
 *
 * Deploy: supabase functions deploy generate-geometry
 *
 * POST body:
 *   { imageWidth, imageHeight, targetPieceCount, seed, tabStyle? }
 */
import { generatePuzzleGeometry } from '../_shared/pieceGenerator.ts';
import type { TabStyle } from '../_shared/pieceGenerator.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TAB_STYLES: TabStyle[] = ['classic', 'geometric', 'minimal'];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const imageWidth = Number(body.imageWidth);
    const imageHeight = Number(body.imageHeight);
    const targetPieceCount = Number(body.targetPieceCount);
    const seed = typeof body.seed === 'string' ? body.seed : Number(body.seed);
    const tabStyle: TabStyle = TAB_STYLES.includes(body.tabStyle) ? body.tabStyle : 'classic';

    if (!(imageWidth > 0) || !(imageHeight > 0)) {
      return json({ error: 'imageWidth and imageHeight must be positive numbers' }, 400);
    }
    if (!(targetPieceCount >= 4) || targetPieceCount > 2000) {
      return json({ error: 'targetPieceCount must be between 4 and 2000' }, 400);
    }
    if (typeof seed !== 'string' && !Number.isFinite(seed)) {
      return json({ error: 'seed must be a number or string' }, 400);
    }

    const geometry = generatePuzzleGeometry({ imageWidth, imageHeight, targetPieceCount, seed, tabStyle });
    return json(geometry, 200);
  } catch (err) {
    return json({ error: `Invalid request: ${err instanceof Error ? err.message : String(err)}` }, 400);
  }
});

function json(payload: unknown, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}
