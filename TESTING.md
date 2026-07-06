# Running & Testing Guide

Everything below assumes the project root `F:\puzzle`. Commands are for
Windows PowerShell unless noted. Run the two terminals side by side.

---

## 1. One-time setup

```powershell
cd F:\puzzle
npm install              # app dependencies
npm run server:install   # backend dependencies
```

Already done for you (verify only if something misbehaves):
- **ANDROID_HOME** is set to `%LOCALAPPDATA%\Android\Sdk`, and `platform-tools`
  + `emulator` are on your user PATH. **Open a NEW terminal** for these to
  take effect (existing terminals keep the old environment).
- 22 real photos are installed in `server/images/` across four categories
  (Nature, Mountains, Animals, Postcards).

For a **physical phone**: install **Expo Go** from the Play Store (Android)
or App Store (iPhone). Phone and PC must be on the **same Wi-Fi network**.

**Windows Firewall** (only needed for physical devices; emulator is exempt):
the first time `npm run server` runs, Windows may prompt — click **Allow**
for private networks. If you never saw a prompt and the phone can't reach
the server, run once from an **Administrator** PowerShell:

```powershell
netsh advfirewall firewall add rule name="Jigsaw dev server" dir=in action=allow protocol=TCP localport=4000
netsh advfirewall firewall add rule name="Metro bundler" dir=in action=allow protocol=TCP localport=8081
```

---

## 2. Start the game (every session — two terminals, in this order)

**Terminal 1 — backend:**
```powershell
cd F:\puzzle
npm run server
```
Expected output: `jigsaw local backend running`, `catalog : 4 categories, 22
puzzles`, and a list of `http://...:4000` addresses.

**Terminal 2 — app:**
```powershell
cd F:\puzzle
npm start
```
Expected: Metro starts and prints a QR code.

Then pick ONE of the three ways to run the app:

### Option A — physical Android phone (recommended, fastest)
1. Open **Expo Go** on the phone → *Scan QR code* → scan the QR in Terminal 2.
2. The app loads (first load takes ~30–60 s while the JS bundle transfers).

On **iPhone**: scan the QR with the normal Camera app; it opens in Expo Go.

### Option B — Android Studio emulator
1. Start the emulator (either from Android Studio → Device Manager → ▶, or
   in a new terminal):
   ```powershell
   emulator -avd Medium_Phone_API_36.1
   ```
2. Wait for Android to fully boot, then in **Terminal 2** press **`a`**.
   Expo CLI installs Expo Go into the emulator automatically and launches
   the app. The backend is reached automatically (via `10.0.2.2`).

### Option C — native dev build (no Expo Go; installs a real APK)
```powershell
cd F:\puzzle
npx expo run:android        # first build takes 5–15 min (Gradle)
```
Use with the emulator running or a phone connected over USB with USB
debugging enabled (`adb devices` should list it). Metro must stay running.

> There is no configuration step for the backend address: the app derives
> your PC's address from the Metro connection in all three options.

---

## 3. Automated checks (no device needed)

```powershell
cd F:\puzzle
npm run typecheck        # expected: no output, exit 0
npm run test:engine      # expected: 26 lines of "ok", "All engine checks passed."
```

Backend API spot-checks (with the server running):
```powershell
# Health + catalog contents
Invoke-RestMethod http://localhost:4000/api/health
Invoke-RestMethod http://localhost:4000/api/catalog | Select-Object -ExpandProperty categories

# Progress merge rule (highest-star-wins): push 2★/180s, then 3★/240s —
# result must be stars=3 (max) AND time=180 (min):
$b1 = '{"rows":[{"puzzleId":"x","difficulty":"easy","completed":true,"bestStars":2,"bestTimeSeconds":180}]}'
$b2 = '{"rows":[{"puzzleId":"x","difficulty":"easy","completed":true,"bestStars":3,"bestTimeSeconds":240}]}'
Invoke-RestMethod http://localhost:4000/api/progress/demo -Method Put -Body $b1 -ContentType application/json
(Invoke-RestMethod http://localhost:4000/api/progress/demo -Method Put -Body $b2 -ContentType application/json).rows
```

---

## 4. Feature-by-feature verification checklist

Work through these in order on the device/emulator. Each item says exactly
what to do and what you must see.

| # | Feature | How to test | Pass criteria |
|---|---------|-------------|---------------|
| 1 | Backend connection | Launch app → Main Menu → **Settings** | Account section reads **"Connected to the local dev server"**. If it says "local guest", see Troubleshooting. |
| 2 | Catalog from your images | Main Menu → **Play** | 4 categories with photo thumbnails: Nature (7), Mountains (6), Animals (6), Postcards (3). |
| 3 | "Just add images" | Drop any `.jpg` into `server/images/Animals/`, fully close and reopen the app | New puzzle appears in Animals — no code changes, no server restart. |
| 4 | Sequential gating | Open **Nature** | Puzzle 1 playable; puzzles 2+ show a lock ("Complete the previous puzzle"); tapping a locked one explains why. |
| 5 | Difficulty picker | Tap puzzle 1 | Easy/Medium/Hard cards show **actual** piece counts with grid (for these 1200×900 photos: Easy 30 = 6×5, Medium 70 = 10×7, Hard 180 = 15×12 — counts vary per image aspect by design), plus best stars/time slots. |
| 6 | Piece-style preview | Same screen | Classic / Geometric / Minimal previews show visibly different tab shapes (wavy / angular / smooth bumps). |
| 7 | Game scene basics | Start **Easy** | Interlocking pieces scattered AROUND a board frame; faint ghost image inside the frame; HUD shows time / moves / placed 0/30. |
| 8 | Canvas pan & zoom | Drag empty canvas; pinch | Canvas pans; pinch zooms toward your fingers (0.05×–6×). |
| 9 | Piece drag priority | Start a drag ON a piece | The piece moves (canvas does not pan); piece renders on top while held. |
| 10 | Rotation (hard-only) | Easy/Medium game: pieces spawn upright, there is **no ⟳ button**, double-tap does nothing. Hard: a **"Piece rotation" toggle** appears on the Difficulty Picker (persisted). With it ON, pieces spawn at 0/90/180/270 and ⟳ / double-tap rotates 90° per tap; with it OFF, hard plays upright too. | Behavior matches per difficulty + toggle; resumed games keep the mode they were started with. |
| 11 | Snap rules | Easy/Medium: drag a piece onto its slot → snaps on position alone. Hard (rotation ON): near-slot with **wrong** rotation → no snap; rotate to upright near the slot → snaps. | Locked piece can't be picked up again; "placed" +1. Dropping anywhere else: piece stays where dropped, moves +1 either way. |
| 12 | No wrong-slot snap | Drop a piece exactly on a DIFFERENT piece's slot, correct rotation | Does not snap. |
| 13 | Ghost preview toggle | Pause → Settings → toggle "Ghost preview" → back | Faint guide image disappears/reappears live. |
| 14 | Pause | Tap **❚❚** | Timer freezes (watch it); Resume continues; hardware back also pauses instead of exiting. |
| 15 | Restart = new shapes | Note a distinctive piece outline → Pause → **Restart** | New scatter AND different tab shapes (replay re-randomizes geometry), timer/moves reset. |
| 16 | Resume after kill | Place 2–3 pieces, note time/moves → kill the app from the app switcher → relaunch → same puzzle & difficulty | Identical piece shapes, placements, elapsed time, move count restored (autosave every 10 s + on pause — place a piece or pause first to force a save). |
| 17 | Completion | Finish the Easy puzzle (use ghost preview) | Overlay: full image reveal, animated stars, time + best time + moves, **+50 coins**; buttons Replay / Next Puzzle / Back to Levels. |
| 18 | Stars thresholds | Finish Easy fast vs slow (thresholds: 3★ ≤ 8 s/piece = 4:00 for 30 pieces, 2★ ≤ 16 s/piece = 8:00) | Star count matches your time. |
| 19 | Best-only records | Replay the same puzzle+difficulty and do WORSE | Level Select / Difficulty Picker still show the old (better) stars & time. |
| 20 | Progression unlock | After completing puzzle 1 | Puzzle 2 unlocked in Level Select; **Next Puzzle** on the completion overlay goes straight to it. |
| 21 | Coins | Main Menu after completions | Balance = 50×Easy + 150×Medium + 400×Hard completions; survives app restart; also visible in `server/data/db.json`. |
| 22 | Coin-locked puzzle (§9 stub) | Postcards → **Market Strawberries** (3rd puzzle) | Lock overlay with price 500; tapping it: "Purchases are coming soon" + a **Mock unlock (dev)** option that unlocks it locally. No real transaction anywhere. |
| 23 | Server persistence | Complete a puzzle, then open `F:\puzzle\server\data\db.json` | Your progress row (stars/time) and coin balance are there under your device's user id. |
| 24 | Offline fallback | Stop the server (Ctrl+C in Terminal 1), fully restart the app | Cached catalog still loads with images cached by the OS or placeholder fallback; Settings shows guest/offline text; game still playable. Restart the server and relaunch → progress pushed back up (check db.json). |
| 25 | Hints | In-game 💡 button (badge shows hints left) | Each tap auto-places one random piece into its slot (with a blip + vibration); badge counts 3 → 0; at 0 the button dims and explains. Hint count survives resume. |
| 25b | Re-center | Pan/zoom far away, then tap the **⌖** button | Camera snaps back to the fitted view with the board dominating the screen. |
| 25c | Sound & haptics | Snap a piece; complete a puzzle; then turn both off in Settings and repeat | Snap = click + light vibration; hint = two-tone blip; completion = short arpeggio + success buzz. With toggles off: silence, no vibration. |
| 26 | Tablet / orientation | Rotate device | All screens lay out correctly in landscape (orientation is unlocked). |

---

## 5. Troubleshooting

| Symptom | Fix |
|---|---|
| Settings says "Playing as a local guest" | Server not reachable from the device. 1) Is Terminal 1 running? 2) Phone on the same Wi-Fi (not mobile data / guest VLAN)? 3) Firewall rules (see §1). 4) Test in the phone's browser: `http://<PC-IP>:4000/api/health` (PC-IP is printed by the server). Last resort: create `.env` with `EXPO_PUBLIC_LOCAL_API_URL=http://<PC-IP>:4000` and restart `npm start` with `--clear`. |
| Thumbnails/images blank | Same as above — the images come from port 4000. |
| QR scan does nothing / LAN mismatch | Run `npm start -- --tunnel` (slower, but works across networks). Note: with tunnel, the auto-derived backend address won't work — set `EXPO_PUBLIC_LOCAL_API_URL` as above. |
| Emulator: `a` fails or no devices | New terminal (PATH refresh), `adb devices` must list the emulator; cold-boot the AVD from Device Manager. |
| Port 4000 already in use | `$env:PORT=4001; npm run server` and put `EXPO_PUBLIC_LOCAL_API_PORT=4001` in `.env`, restart Metro. |
| Metro cache weirdness after .env changes | `npx expo start --clear`. |
| Want the generated sample images back | `npm run server:seed` (adds two extra categories of synthetic images). |

## 6. What is intentionally stubbed (not bugs)

Payments/store (mock unlock only), account linking (email/social), user
photo uploads (pending moderation decision), leaderboards/multiplayer (out
of scope). Hints, sound and haptics are now implemented. Sound files are
committed under `assets/sounds/`; regenerate with `node scripts/generateSounds.js`.
