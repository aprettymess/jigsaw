/**
 * Edge Function: content moderation for user-uploaded puzzle images
 * (CLAUDE.md §6.2 — full pipeline, in scope by user decision).
 *
 * Called by the client right after an upload registers a 'pending' puzzle.
 * Two modes:
 *  - VISION_API_KEY set  -> Google Cloud Vision SafeSearch decides:
 *      adult/violence LIKELY+          -> rejected
 *      racy VERY_LIKELY                -> rejected
 *      otherwise                       -> approved
 *  - no key              -> stays 'pending' for manual review in the in-app
 *                           Admin screen (the pipeline works without any
 *                           external service; automation is opt-in).
 *
 * Deploy:  supabase functions deploy moderate-image
 * Secret:  supabase secrets set VISION_API_KEY=<google-cloud-api-key>
 *          (API key restricted to the Cloud Vision API; billing enabled)
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

const BAD = new Set(['LIKELY', 'VERY_LIKELY']);

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    const { puzzleId } = await req.json();
    if (!puzzleId) return json({ error: 'puzzleId is required' }, 400);

    const { data: puzzle, error } = await supabase
      .from('puzzles')
      .select('id, image_url, source, status')
      .eq('id', puzzleId)
      .single();
    if (error || !puzzle) return json({ error: 'puzzle not found' }, 404);
    if (puzzle.source !== 'user_upload') return json({ error: 'not a user upload' }, 400);
    if (puzzle.status !== 'pending') return json({ ok: true, status: puzzle.status });

    const apiKey = Deno.env.get('VISION_API_KEY');
    if (!apiKey) {
      // Manual-review mode: leave pending; admins approve in the app.
      return json({ ok: true, status: 'pending', mode: 'manual-review' });
    }

    // image_url for uploads is a storage path inside the private bucket.
    const { data: signed, error: signError } = await supabase.storage
      .from('user-uploads')
      .createSignedUrl(puzzle.image_url, 300);
    if (signError || !signed?.signedUrl) return json({ error: 'could not sign image url' }, 500);

    const visionRes = await fetch(
      `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              image: { source: { imageUri: signed.signedUrl } },
              features: [{ type: 'SAFE_SEARCH_DETECTION' }],
            },
          ],
        }),
      },
    );
    if (!visionRes.ok) {
      // Vision outage/misconfig must not auto-approve: keep pending.
      return json({ ok: true, status: 'pending', mode: 'vision-error' });
    }
    const vision = await visionRes.json();
    const ssa = vision?.responses?.[0]?.safeSearchAnnotation ?? {};
    const rejected =
      BAD.has(ssa.adult) || BAD.has(ssa.violence) || ssa.racy === 'VERY_LIKELY';

    const status = rejected ? 'rejected' : 'approved';
    const { error: updateError } = await supabase
      .from('puzzles')
      .update({
        status,
        moderation_notes: `safesearch adult=${ssa.adult} violence=${ssa.violence} racy=${ssa.racy}`,
      })
      .eq('id', puzzleId);
    if (updateError) return json({ error: 'status update failed' }, 500);

    return json({ ok: true, status, mode: 'safesearch' });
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
