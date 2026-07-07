import { Platform } from 'react-native';

/**
 * AdMob integration (react-native-google-mobile-ads), active ONLY in native
 * dev/release builds — the native module does not exist in Expo Go or on
 * web, so everything here degrades to a silent no-op there. Until real ad
 * unit ids are supplied via .env, Google's official TEST ids are used
 * (safe: clicking test ads never violates AdMob policy).
 *
 * EXPO_PUBLIC_ADS=off disables ads entirely.
 * Real ids (per platform, from your AdMob console):
 *   EXPO_PUBLIC_ADMOB_BANNER / _INTERSTITIAL / _REWARDED
 *   plus the app id in app.json ("react-native-google-mobile-ads" key).
 */

// Lazy-required so merely importing this file is safe everywhere.
let ads: typeof import('react-native-google-mobile-ads') | null = null;
let initialized = false;

function loadModule(): typeof import('react-native-google-mobile-ads') | null {
  if (process.env.EXPO_PUBLIC_ADS === 'off' || Platform.OS === 'web') return null;
  if (ads) return ads;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    ads = require('react-native-google-mobile-ads');
    return ads;
  } catch {
    return null; // Expo Go: JS module resolves but no native module — or vice versa
  }
}

export function adsAvailable(): boolean {
  return loadModule() != null && initialized;
}

export async function initAds(): Promise<void> {
  const mod = loadModule();
  if (!mod) return;
  try {
    await mod.default().initialize();
    initialized = true;
  } catch (err) {
    console.warn('ads: initialize failed (disabled)', err);
  }
}

function unitId(kind: 'banner' | 'interstitial' | 'rewarded'): string {
  const mod = loadModule();
  const fromEnv = {
    banner: process.env.EXPO_PUBLIC_ADMOB_BANNER,
    interstitial: process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL,
    rewarded: process.env.EXPO_PUBLIC_ADMOB_REWARDED,
  }[kind];
  if (fromEnv) return fromEnv;
  const t = mod!.TestIds;
  return { banner: t.BANNER, interstitial: t.INTERSTITIAL, rewarded: t.REWARDED }[kind];
}

export function getBannerConfig(): { BannerAd: any; unitId: string; size: any } | null {
  const mod = loadModule();
  if (!mod || !initialized) return null;
  return { BannerAd: mod.BannerAd, unitId: unitId('banner'), size: mod.BannerAdSize.ANCHORED_ADAPTIVE_BANNER };
}

let completionsSinceAd = 0;

/** Interstitial at natural breaks: every 2nd puzzle completion. */
export function maybeShowInterstitialAfterCompletion(): void {
  const mod = loadModule();
  if (!mod || !initialized) return;
  completionsSinceAd += 1;
  if (completionsSinceAd < 2) return;
  try {
    const interstitial = mod.InterstitialAd.createForAdRequest(unitId('interstitial'));
    const unsubscribe = interstitial.addAdEventListener(mod.AdEventType.LOADED, () => {
      completionsSinceAd = 0;
      void interstitial.show().catch(() => {});
      unsubscribe();
    });
    interstitial.load();
  } catch (err) {
    console.warn('ads: interstitial failed', err);
  }
}

/**
 * Rewarded ad: watch-to-earn one extra hint. onReward fires only after the
 * ad is actually earned; onUnavailable when ads cannot be shown here.
 */
export function showRewardedForHint(onReward: () => void, onUnavailable: () => void): void {
  const mod = loadModule();
  if (!mod || !initialized) {
    onUnavailable();
    return;
  }
  try {
    const rewarded = mod.RewardedAd.createForAdRequest(unitId('rewarded'));
    const subs: Array<() => void> = [];
    const cleanup = () => subs.forEach((u) => u());
    subs.push(
      rewarded.addAdEventListener(mod.RewardedAdEventType.LOADED, () => {
        void rewarded.show().catch(() => {
          cleanup();
          onUnavailable();
        });
      }),
      rewarded.addAdEventListener(mod.RewardedAdEventType.EARNED_REWARD, () => {
        cleanup();
        onReward();
      }),
      rewarded.addAdEventListener(mod.AdEventType.ERROR, () => {
        cleanup();
        onUnavailable();
      }),
    );
    rewarded.load();
  } catch {
    onUnavailable();
  }
}
