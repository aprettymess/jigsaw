# Jigsaw Puzzles

Cross-platform (iOS / Android / tablet) jigsaw puzzle game built to the spec in
[CLAUDE.md](CLAUDE.md): true interlocking tab-and-blank pieces generated
procedurally at runtime, scattered on a pannable/zoomable canvas, with themed
categories, difficulty-by-piece-count, star ratings, offline-capable progress,
and a Supabase backend.

## Requirements

- **Node.js 20+** and npm
- **Expo Go** on your phone (Play Store / App Store) — easiest way to run
- *Optional, for emulator/APK builds:* Android Studio with an AVD; the build
  uses Android Studio's bundled JDK, no separate Java install needed
- No paid accounts, API keys, or cloud services required for local play

## Install

```bash
git clone <your-repo-url> jigsaw-puzzles
cd jigsaw-puzzles
npm install              # app dependencies
npm run server:install   # local backend dependencies
node scripts/generateSounds.js   # only if assets/sounds/ is missing
```

## Quick start

Two terminals:

```bash
# Terminal 1 — local backend (serves your images + syncs progress)
npm run server:install   # first time only
npm run server

# Terminal 2 — the app
npm install              # first time only
npm start                # Expo dev server; scan the QR with Expo Go
```

The app finds the local backend automatically (it derives your dev machine's
address from the Metro connection — no IP configuration needed). Phone and PC
must be on the same network.

**Your images:** drop `.jpg`/`.png`/`.webp` files into subfolders of
[`server/images/`](server/images/README.txt) — each subfolder becomes a
category, each image becomes a puzzle. Sample images are generated on first
`npm run server:install` (regenerate anytime with `npm run server:seed`).

Backend priority at runtime: **Supabase** (when `.env` is filled in) → **local
server** (when reachable) → **offline guest** (bundled placeholder catalog,
AsyncStorage-only progress).

## Accounts & cloud sync (Supabase)

The app is anonymous-first: it always starts playable with no sign-in. With
Supabase configured, players can upgrade to an **email/password** or **Google**
account from Main Menu → account chip (or Settings → account). Upgrading an
anonymous session keeps the same user id, so progress and coins carry over;
signing in on a second device merges progress highest-star-wins (server-side,
`merge_user_progress` in the migration).

Setup (~10 minutes, free tier is fine):

1. **Create a project** at [supabase.com](https://supabase.com) → copy the
   Project URL and anon/public key into `.env` (see `.env.example`), then
   restart Metro with `npx expo start --clear`.
2. **Schema**: paste `supabase/migrations/0001_initial.sql` into the SQL
   editor and run it (tables, RLS, storage buckets, merge function).
3. **Auth providers** (Dashboard → Authentication → Sign In / Up):
   - Enable **Anonymous sign-ins** (required — first-open guest sessions).
   - Enable **Email**. For quick testing, turn OFF "Confirm email"; leave it
     ON for real deployments (users confirm via emailed link before sign-in).
   - Enable **Google**: in
     [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
     create an OAuth client ID of type **Web application** with authorized
     redirect URI `https://<your-project-ref>.supabase.co/auth/v1/callback`,
     then paste its Client ID + Secret into the Google provider in Supabase.
   - Optional: enable **manual account linking** (Auth settings) so a guest
     upgrading via Google keeps the same user id; without it, Google sign-in
     from a guest session switches to a separate account (progress still
     merges in).
4. **Redirect URLs** (Authentication → URL Configuration): add
   `jigsawpuzzles://auth-callback` (standalone builds) and your Expo Go dev
   URL, e.g. `exp://192.168.1.50:8081/--/auth-callback` (shown in the Metro
   terminal; the IP is your dev machine's).
5. Edge Functions (optional, for content ingestion/user uploads):
   `supabase functions deploy register-puzzle generate-geometry` — see
   `supabase/config.toml`.

No code changes are needed to switch backends: with `.env` filled, catalog,
auth, profiles and progress all use Supabase; without it, the local dev
server / offline guest path is used.

Verify the geometry engine without a device:

```bash
npm run test:engine   # pure-Node smoke test of the piece generator
npm run typecheck
```

Full run/test instructions and a 26-item feature verification checklist:
[TESTING.md](TESTING.md).

## Packaging (installable builds)

Native projects are **generated, not committed** (Expo CNG): `android/` and
`ios/` are gitignored; regenerate anytime with `npx expo prebuild`.

**Android APK** (installable on any Android device, built locally):

```powershell
# one-time: SDK path must be space-free or NDK clang++ silently mislinks
New-Item -ItemType Junction -Path C:\AndroidSdk -Target "$env:LOCALAPPDATA\Android\Sdk"
npx expo prebuild --platform android --no-install

# every build:
scripts\build-apk.bat
# output: android\app\build\outputs\apk\release\app-release.apk (~130 MB universal)
```

`scripts\build-apk.bat` wraps Gradle with the Windows fixes this needs (the
space-free SDK junction, lintVital skipped, extra Metaspace). Install the APK
with `adb install <apk>` or copy it to a phone and open it.

Install it with `adb install app-release.apk` or copy it to a phone. Note:
release builds are signed with the debug keystore (fine for testing, NOT for
the Play Store) and block plain-HTTP traffic, so a release APK plays in
offline/guest mode unless you point it at Supabase (`.env`) or bake in
`EXPO_PUBLIC_LOCAL_API_URL` before building.

**Play Store / App Store**: use [EAS Build](https://docs.expo.dev/build/introduction/)
(free tier available) — `npm i -g eas-cli`, `eas build -p android` /
`eas build -p ios`. iOS cannot be built on Windows locally; EAS handles it in
the cloud (Apple Developer account required for device installs).

## Project structure

| Path | What lives there |
|---|---|
| `src/engine/` | Pure-TS puzzle engine: seeded RNG, grid fitting, tab-shape families, shared-edge generation, piece outline paths, snap logic, scatter layout. No RN imports — runs in the app, Node tests, and Edge Functions. |
| `src/state/` | Zustand stores. `useSessionStore` (runtime play state, autosaved for resume), `useProgressStore` (persistent save data, highest-star-wins merge), `useCatalogStore`, `useAuthStore`, `useSettingsStore`. |
| `src/services/` | Supabase client + catalog/progress/auth services (all no-op gracefully offline), local storage, upload-flow stubs. |
| `src/components/game/` | `PuzzleCanvas` (Skia rendering + gesture-handler/Reanimated interaction), HUD, pause menu, completion overlay, tab-style preview. |
| `src/screens/` | Main Menu → Category Select → Level Select → Difficulty Picker → Game → Completion, plus Settings and Credits. |
| `supabase/` | SQL migration (schema + RLS + storage buckets) and Edge Functions: `generate-geometry` (piece geometry for user uploads) and `register-puzzle` (admin ingestion — the "just add images" path). |
| `server/` | Local dev backend (Express): scans `server/images/` into the catalog, serves the images, persists progress/profiles to `server/data/db.json` with the same highest-star-wins merge as the client. Stands in for Supabase while developing. |
| `src/services/backend.ts` | The seam that picks Supabase → local server → offline guest at runtime. |
| `scripts/smokeTest.ts` | Engine invariant checks (determinism, neighbor-edge sharing, scatter, snapping). |

## How the piece system works

1. `computeGrid` picks rows×cols closest to the difficulty's target count with
   near-square cells for the image's aspect ratio (deterministic per puzzle +
   difficulty, so the Difficulty Picker can show the exact count up front).
2. Every **internal** edge gets one randomized tab shape (classic / geometric /
   minimal families) built from cubic beziers in normalized edge space, bump
   direction randomized. Both neighbors traverse the *same* curve (one
   forward, one reversed), so pieces interlock by construction — verified by
   the smoke test.
3. Each piece's outline is emitted as a closed SVG path in piece-local
   coordinates (origin = cell center), which Skia clips the source image with.
   Rotation-about-center falls out for free.
4. Generation is seeded per session: resume regenerates identical geometry
   from the stored seed; replay draws a fresh seed for new shapes.

Snap tolerances live in one place: `SNAP_CONFIG` in
[src/config/constants.ts](src/config/constants.ts) (screen-px position
tolerance converted at current zoom, ±12° rotation). Tune there.

## Decisions made (defaults chosen where the brief left it open)

CLAUDE.md §12 says to flag these rather than silently decide — here is what
this build does and why, all easy to change:

| Open question | Default in this build | Where to change |
|---|---|---|
| Expo vs bare RN | **Expo (managed)** — fastest iteration; Skia/Reanimated/Gesture Handler all support it. Eject later if a native module demands it. | — |
| State library | **Zustand** (the brief's suggestion; not confirmed) | `src/state/` |
| Snap tolerances | 44 screen-px position, ±15° rotation (first on-device tuning pass done; adjust further as needed) | `SNAP_CONFIG` |
| Incorrect-drop behavior | **Stays where dropped.** On a pannable canvas with 100+ scattered pieces, spring-back to a distant spawn point is disorienting; staying put lets players stage pieces near the board. Flagged as an open UX call in the brief. | `dropPiece` in `useSessionStore` |
| Primary rotation gesture | **Tap to select + rotate button** (HUD, 90° steps), with **double-tap-to-rotate** as the secondary. Two-finger twist on a held piece is specced as a possible future addition but conflicts with pinch-zoom, so it was not chosen as primary. | `GameHUD` / `PuzzleCanvas` |
| Rotation per difficulty | **Hard-only** (diverges from CLAUDE.md §4.3 by user decision): easy/medium always spawn upright with no rotate control; hard defaults to rotation ON with a player-facing toggle on the Difficulty Picker (`hardRotationEnabled` in `useSettingsStore`). | `DifficultyPickerScreen` / `useSessionStore` |
| Content moderation for uploads | **Undecided — deliberately blocking.** The upload flow is stubbed (`src/services/uploadService.ts`) and *not built* until this is resolved. Recommendation per brief: automated SafeSearch-style check before persisting, even for private puzzles. | — |
| Exact package versions | Pinned to an Expo SDK 53-era set; run `npx expo install --fix` to align to your exact SDK patch level. | `package.json` |

## Placeholders (intentional)

- **Images**: picsum.photos seeded URLs stand in for the AI-generated catalog
  (`src/data/placeholderCatalog.ts`). Real content goes through the
  `register-puzzle` Edge Function + `puzzle-images` storage bucket.
- **Monetization (§9)**: design-only. Coin balance, locked/coinPrice flags,
  and lock overlays exist; the unlock button shows "coming soon" with a
  mock local unlock for testing. No IAP/ads SDKs.
- **Hints**: implemented — 3 per puzzle, each auto-places a random piece
  (`useHint` in `useSessionStore`; count in `HINTS_PER_GAME`).
- **Sound/haptics**: implemented via expo-audio + expo-haptics with generated
  WAVs (`scripts/generateSounds.js` → `assets/sounds/`), gated by the
  Settings toggles.
- **Account linking (§7)**: anonymous auth works; email/social upgrade is a
  stubbed button in Settings.
- **App icon/splash/branding**: none yet; `app.json` uses placeholder ids.

## Beyond the original brief (added by user decision, superseding CLAUDE.md §11)

- **Leaderboards** — global fastest-times per (puzzle, difficulty), fed by the
  existing progress sync (no separate submissions). Supabase RPCs in migration
  0002; the local dev server has a parity endpoint. UI: completion overlay →
  Leaderboard.
- **Photo uploads + full moderation pipeline** — Categories → "＋ Photo" picks
  from the library, uploads to the private `user-uploads` bucket, registers a
  `pending` puzzle under "My Photos" (visible only to the uploader), then the
  `moderate-image` Edge Function auto-approves/rejects via Cloud Vision
  SafeSearch (`VISION_API_KEY` secret) or leaves it for manual review.
- **Admin UI** — Settings → "Moderation queue" (users with
  `profiles.is_admin`): preview, approve, reject pending uploads.
- **Ads (AdMob)** — banner on Level Select, interstitial every 2nd completion,
  rewarded ad for an extra hint. Native builds only (auto-disabled in Expo Go
  and web); Google TEST ids until real ones are configured — see PLAYSTORE.md.
- **Web build** — `npm run web` (dev) / `npm run build:web` (static export to
  `dist-web/`). Skia runs on CanvasKit (wasm, fetched on load).
- **Desktop build** — `npm run build:desktop` (Electron shell around the web
  export; see `electron/main.js`).
- **Hints** — implemented (3 per game + rewarded-ad top-up).

Store-readiness checklist (signing, AdMob ids, privacy policy, data safety):
**[PLAYSTORE.md](PLAYSTORE.md)**.

Still stubbed by design: coin purchases/IAP (mock unlock only).
