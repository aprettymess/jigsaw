# CLAUDE.md — Jigsaw Puzzle Game

This file is the working brief for Claude Code on this project. Read it fully before writing code. It supersedes any earlier "grid-slice" architecture doc — this is a full rebuild, not an incremental patch.

---

## 1. What This Game Is

A cross-platform mobile/tablet jigsaw puzzle game. Players assemble AI-generated (and optionally user-uploaded) images by dragging and rotating **true interlocking jigsaw pieces** — tab-and-blank edges, not rectangular grid slices — on a pannable, zoomable canvas. Puzzles are organized into themed categories, backed by a cloud content catalog, with accounts and cross-device progress sync.

Reference inspiration for feel and UI: commercial jigsaw apps (Jigsaw Puzzle - Daily, Magic Jigsaw Puzzles) and Netflix's jigsaw puzzle game for its scattered-pieces-on-pannable-canvas interaction model. Do not copy their assets, code, or exact UI chrome — match the *interaction pattern*, not the branding.

---

## 2. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| App framework | **React Native** | iOS + Android + tablet layouts from one codebase |
| Piece rendering / masking | **react-native-skia** | GPU-accelerated path clipping for interlocking piece shapes; required for performant free-rotation and per-piece masking at 100+ pieces on screen |
| Gestures (drag, rotate, pan, pinch-zoom) | **react-native-gesture-handler** + **react-native-reanimated** | Needed for simultaneous canvas pan/zoom and individual piece drag/rotate |
| State management | Recommend **Zustand** (or Redux Toolkit if you have a preference) | Keep runtime session state separate from persisted state (see §7) |
| Backend | **Supabase**: Auth, Postgres, Storage, Edge Functions | See §8 for rationale |
| Local persistence / offline cache | **AsyncStorage** or **MMKV** for cached catalog + in-progress session, synced to Supabase Postgres | App must be playable with a previously-cached puzzle when offline |

Confirm exact package versions and any Expo vs bare React Native decision with the user before scaffolding — not specified yet.

---

## 3. Player Flow

Main Menu → Category Select → Level Select → Difficulty Picker → Game Scene → Completion Overlay.

This flow is unchanged in shape from the original design; what changes is what happens *inside* each screen (piece count, canvas behavior, accounts).

### Main Menu
Title, Play, Settings, Credits/About, Account (sign-in state / avatar / coin balance display — see §9).

### Category Select
Grid of category cards (thumbnail, name, progress indicator). Categories are fetched from the backend catalog, cached locally. "Coming Soon" state for categories with zero puzzles.

### Level Select
Scrollable grid of puzzle thumbnails within a category. Each card shows completion/star state per difficulty. Puzzles gate sequentially within a category (first puzzle always unlocked; next unlocks on prior completion at any difficulty) — same progression rule as the original design.

### Difficulty Picker
Easy / Medium / Hard, as before — but these now map to **piece-count ranges**, not fixed grid dimensions (see §4.2). Show the actual piece count for the selected image (it varies by image aspect ratio) before the player commits.

### Game Scene
Pannable, zoomable canvas. Pieces spawn scattered directly onto the canvas (no separate fixed tray — confirmed Netflix-style, not a fixed-board-plus-side-tray layout). Player pans/zooms to navigate, drags pieces to position, rotates pieces to correct orientation, and pieces snap when both position and rotation are within tolerance of the correct slot. Timer, move counter, pause, hint (stub — see §11), give up/restart.

### Completion Overlay
Completed image reveal, animated star rating, time taken, best time, Replay / Next Puzzle / Back to Level Select.

---

## 4. Piece System

### 4.1 Interlocking Piece Generation

Pieces must have classic jigsaw tab/blank edges, procedurally generated at runtime — not pre-authored art assets. Approach:

1. Given an image and a target piece count, compute a grid (rows × cols) whose aspect ratio best fits the source image and whose row×col product is close to the target count.
2. For every **internal** edge (shared between two adjacent grid cells), randomly decide: tab-out vs blank-in, and randomize the bezier curve control points that define the tab shape (within a bounded "family" of shapes so tabs stay puzzle-piece-recognizable, not arbitrary blobs).
3. Each internal edge's shape must be generated **once** and shared by both neighboring pieces (one gets the tab, the other the matching blank) so edges interlock correctly.
4. Output per piece: a closed path (SVG-path-like or Skia `Path`) describing its outline, plus its correct grid position and correct rotation.
5. This geometry generation is **seeded per puzzle instance** so a session is internally consistent, but should be re-randomized on replay for variety (a replay is a new "puzzle instance" of the same source image).

This is a well-established procedural technique (similar in spirit to open-source jigsaw generators like `headbreaker`). Claude Code should implement this from first principles in a `pieceGenerator` module rather than depending on a web-canvas-specific library, since we're targeting React Native / Skia.

### 4.2 Piece Count & Difficulty

Keep Easy / Medium / Hard as the player-facing labels, mapped to ranges rather than fixed counts (exact numbers are a starting point — tune during playtesting):

| Difficulty | Target piece count range | Timer pressure |
|---|---|---|
| Easy | ~20–35 | Relaxed |
| Medium | ~60–90 | Moderate |
| Hard | ~150–225 | Tight |

Actual piece count for a given puzzle/difficulty is derived at generation time from the image aspect ratio (see §4.1 step 1) and should be deterministic per (puzzle, difficulty) pair for the purposes of star-threshold tuning, even though piece *shapes* are re-randomized each session.

### 4.3 Rotation

- Pieces spawn at a random rotation (not necessarily upright).
- Player can rotate a piece (drag-rotate gesture and/or a rotate button/two-finger twist — pick one primary method and spec the other as secondary).
- A piece is correct only when both position **and** rotation are within snap tolerance of its true slot and orientation.
- Define explicit tolerances (e.g., position within N px of true slot center *at current zoom level*, rotation within ±M degrees) — these need real device testing to tune; don't hardcode without a way to adjust them centrally.

### 4.4 Drag, Snap, and Canvas Interaction

- Canvas supports pan and pinch-zoom at all times.
- Dragging a piece takes priority over canvas pan while a piece is actively held.
- On drag release: check proximity + rotation against the correct slot only (pieces do not snap to *incorrect* slots — same rule as original design, just now rotation-aware). If correct, lock the piece (non-interactive, marked filled). If incorrect, piece stays where dropped (or optionally springs back — decide during implementation; original design had it spring back, but a pannable canvas with hundreds of pieces may make "leave it where dropped" the better UX — flag this to the user as an open UX call).
- Move counter increments regardless of correct/incorrect placement.

---

## 5. Data Architecture

Same three-tier separation as the original design, updated for backend + accounts:

**Static definition data (catalog)** — categories, puzzles, image URLs, difficulty piece-count targets, star time-thresholds. Lives in Postgres, fetched and cached locally. Versioned so the client can detect and pull updates.

**Runtime session data** — current puzzle, difficulty, generated piece geometry (per §4.1), timer, filled slots, move count, canvas pan/zoom state. In-memory during play; written to local cache periodically so an in-progress puzzle can resume after app close (does not require a completed puzzle to persist).

**Persistent save data** — per-user, per-puzzle, per-difficulty: completion flag, best star rating, best time. Written to Postgres on completion, synced across devices via the user's account. Local cache mirrors this for offline play; reconcile on reconnect (last-write-wins or highest-star-wins — recommend **highest-star-wins** per field to match the "replay only improves" rule from the original design, applied at sync time too).

---

## 6. Content Pipeline

Two sources feed the puzzle catalog:

### 6.1 Curated (AI-generated) content
Backend-hosted image catalog, organized by category, added via an admin/ingestion process (out of scope to build a full admin UI for v1 — a Supabase Edge Function or script that registers a new image + category is sufficient). No code changes needed client-side to add content — this preserves the original design's "just add images" extensibility goal.

### 6.2 User-uploaded custom images
1. User picks/captures an image on-device.
2. Client uploads the image to Cloud Storage.
3. A Supabase Edge Function computes the piece geometry (per §4.1) for the chosen difficulty and returns it as JSON — this does **not** require generating per-piece image files server-side.
4. Client renders the puzzle using the source image + geometry JSON via Skia masking, same rendering path as curated puzzles.
5. Flag for the user to decide: do user-uploaded puzzles need content moderation before being playable (even if only playable by the uploader, e.g. to block illegal content on a hosted backend)? Recommend at minimum an automated moderation check (e.g. Cloud Vision SafeSearch) before persisting an uploaded image, even for private/single-user puzzles. This needs a decision before building the upload flow.

### 6.3 Piece Shape Style Selection
Per your note about letting users choose slice shapes and preview them: expose a small set of named tab "styles" (e.g. classic wavy, geometric/angular, minimal) as parameters to the piece generator (§4.1), with a preview render shown before the player commits to a puzzle. This is a parameterization of the same generator, not a separate system.

---

## 7. Accounts & Sync

- Supabase Auth. Support at minimum anonymous auth (so the app is playable with zero friction on first open) with the option to link/upgrade to email or a social provider for cross-device sync — don't force account creation before first play.
- Progress (save data, §5) syncs to Postgres (`user_progress` table) keyed by user ID, protected by Row Level Security.
- Coin balance (see §9) is part of the synced user profile.

---

## 8. Backend: Supabase

**Supabase** (Auth + Postgres + Storage + Edge Functions), because:
- Postgres gives a proper relational schema for the catalog (categories, puzzles, difficulty configs) and user progress (per-user, per-puzzle, per-difficulty rows) — a good fit given the data is inherently relational, not document-shaped.
- Row Level Security (RLS) policies handle "users can only read/write their own progress" cleanly at the database layer.
- Edge Functions (Deno) run the piece-geometry generation service for user uploads (§6.2), reusing image-processing libraries for resizing/normalization before geometry generation.
- Storage buckets hold curated catalog images and user-uploaded images, with policies controlling public vs. private access.
- Auth supports anonymous sign-in with later upgrade to email/social, matching the account flow in §7.

### Suggested schema sketch (refine during implementation)
- `categories` (id, name, sort_order, is_coming_soon)
- `puzzles` (id, category_id, image_url, source: 'curated' | 'user_upload', owner_user_id nullable)
- `difficulty_configs` (puzzle_id, difficulty, target_piece_count, star_time_thresholds)
- `user_progress` (user_id, puzzle_id, difficulty, completed, best_stars, best_time_seconds)
- `profiles` (user_id, coin_balance, display_name)

Use Supabase's realtime/sync + local cache (per §5) for offline-capable play with reconciliation on reconnect.

---

## 9. Monetization (Design Only — Do Not Implement)

Per explicit scope decision: design the data model and UI hooks, but do **not** wire up real payments or a working store in this build.

- User profile includes a `coin_balance` field (`profiles` table).
- Catalog entries (puzzles or whole categories) can carry an optional `locked: boolean` and `coinPrice: number`.
- Level Select / Category Select render a locked state with the price shown (matching the reference screenshots' "Get This Collection — 1,500" pattern) but the unlock button is a **stub** — clicking it should show a "coming soon" state or, at most, a mocked local unlock for testing, not a real transaction.
- No IAP SDK integration, no real payment processing, no ad SDKs in this build.
- Coins-earned-by-completion can be implemented as a simple counter increment (no store to spend them in yet) if useful for later wiring.

---

## 10. UI Structure Per Scene

**Main Menu** — Title, Play, Settings, Credits, account/sign-in indicator, coin balance display (cosmetic only per §9).

**Category Select** — Scrollable grid of category cards: thumbnail, name, progress text, coming-soon or locked overlay.

**Level Select** — Back, category header, scrollable grid of puzzle cards: thumbnail, puzzle number/name, star display per difficulty, lock overlay, coin-price overlay if locked (§9).

**Difficulty Picker** — Easy/Medium/Hard cards showing actual computed piece count for this image, best star/time if previously played.

**Game Scene** — Pannable/zoomable canvas with scattered pieces, timer, move counter, pause button (Resume/Restart/Give Up/Settings), hint button (stub, §11), rotate control.

**Completion Overlay** — Completed image reveal, animated stars, time taken, best time, Replay / Next Puzzle / Back to Level Select.

---

## 11. Explicitly Out of Scope for This Build

- Real payments / IAP / ad SDKs (data model only, per §9)
- Multiplayer or leaderboards
- Full content moderation pipeline (flag the decision in §6.2, but a minimal automated check is the ceiling for v1)
- Admin UI for catalog management (a script/Supabase Edge Function is sufficient)
- Hint system implementation (UI slot exists, logic deferred — same as original design)
- Desktop-native build (design should not preclude it later, given React Native Web exists, but it is not a target platform for this build)

---

## 12. Open Questions to Resolve With the User Before/During Build

Flag these rather than silently deciding:
- Expo vs bare React Native workflow.
- State management library preference (Zustand suggested, not confirmed).
- Exact snap tolerance values for position/rotation (needs on-device tuning).
- Incorrect-drop behavior: spring back to start vs. stay where dropped (§4.4).
- Content moderation approach for user uploads (§6.2).
- Primary rotation gesture (drag-rotate vs. two-finger twist vs. button) (§4.3).
