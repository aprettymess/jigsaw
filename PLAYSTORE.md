# Shipping to the Play Store — readiness checklist

Status legend: ✅ done in this repo · 🔶 **YOUR ACTION** (needs your accounts,
keys, or decisions — cannot be done from code).

## App identity & branding

- ✅ Application id: `com.aprettymess.jigsaw` (change in `app.json` BEFORE the
  first store upload if you want a different one — it is permanent after that).
- ✅ Icon / adaptive icon / splash: generated placeholder jigsaw-piece mark
  (`node scripts/generateBranding.js`, outputs in `assets/`). 🔶 Replace with
  final art if you want something distinctive — same filenames, same sizes.
- ✅ Version: `0.1.0` / versionCode 1 — bump both in `app.json` per release.

## Build & signing

- ✅ Local debug-signed release APK: `release\build-apk.bat` (testing only —
  the Play Store rejects debug signatures).
- 🔶 **Store binary**: use EAS (recommended — it creates and stores your
  signing keystore for you):
  ```bash
  npm i -g eas-cli
  eas login                # free Expo account
  eas build -p android     # produces a signed .aab for Play Console
  ```
  Alternative (manual): `keytool -genkeypair -v -keystore upload.jks -alias upload
  -keyalg RSA -keysize 2048 -validity 10000`, keep it SAFE (losing it locks you
  out of updates), and wire it into `android/app/build.gradle` after prebuild.
- 🔶 **Google Play Console account** ($25 one-time) + app listing (screenshots,
  descriptions, feature graphic).

## Ads (AdMob) — integrated, running on Google TEST ids

- ✅ SDK integrated: banner (Level Select), interstitial (every 2nd puzzle
  completion), rewarded ad (out-of-hints → watch to earn +1 hint). All ads
  no-op automatically in Expo Go and on web.
- 🔶 **Create an AdMob account** (admob.google.com) → register the app → then:
  1. Replace the test app ids in `app.json` (`react-native-google-mobile-ads`
     key) with your real app ids, and rebuild.
  2. Put your real unit ids in `.env`:
     `EXPO_PUBLIC_ADMOB_BANNER`, `EXPO_PUBLIC_ADMOB_INTERSTITIAL`,
     `EXPO_PUBLIC_ADMOB_REWARDED`.
  Until then, TEST ads show (safe to click; keep test ids for development
  always — clicking real ads yourself gets accounts banned).
- 🔶 Play Console → App content → declare **"Yes, contains ads"**.
- 🔶 GDPR/consent: if you target the EEA, add a consent flow (UMP SDK is
  bundled with react-native-google-mobile-ads; not wired yet).

## Backend & content

- 🔶 **Supabase project** configured (README → "Accounts & cloud sync") with
  migrations 0001 + 0002 applied and Auth providers enabled — required for
  accounts, cloud sync, global leaderboards, and photo uploads in production.
- 🔶 Replace the picsum.photos sample images in `server/images/` /your storage
  bucket with content you own the rights to (AI-generated per the design
  brief, or licensed).

## Moderation & policy (required because the app has user uploads + UGC)

- ✅ Pipeline implemented: uploads land `pending` → SafeSearch auto-verdict
  (when key set) or manual review in the in-app **Admin screen** (Settings →
  Moderation queue, visible to `profiles.is_admin` users).
- 🔶 **Vision API key** for automated checks: Google Cloud Console → enable
  the Cloud Vision API (needs billing; ~1.50 USD per 1000 images) → create an
  API key → `supabase secrets set VISION_API_KEY=...` → deploy the function
  (`supabase functions deploy moderate-image`). Skipping this is fine: all
  uploads then wait for your manual approval.
- 🔶 Grant yourself admin: in the Supabase SQL editor,
  `update profiles set is_admin = true where user_id = (select id from auth.users where email = 'you@example.com');`
- 🔶 **Privacy policy URL** — mandatory for Play (ads + accounts + UGC). Host
  a page covering: account data (email), gameplay data, uploaded photos,
  AdMob advertising ids.
- 🔶 Play Console **Data safety form** (declare: email, user content, ad ids)
  and **content rating questionnaire** (declare UGC).
- 🔶 UGC policy strictly requires an in-app way for users to REPORT content
  and block abusers if uploads ever become visible to other players. Today
  uploads are private to their owner (+admins), which keeps you compliant —
  revisit before making shared galleries.

## Suggested order

1. Supabase project + migrations + providers (README steps).
2. Make yourself admin; optionally add the Vision key.
3. AdMob account + real ids.
4. Privacy policy page.
5. `eas build -p android` → Play Console internal testing track.
6. Data safety + content rating + store listing → review → production.
