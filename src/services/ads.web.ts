/**
 * Web twin of ads.ts — Metro resolves this file on web builds, keeping the
 * native-only react-native-google-mobile-ads module out of the web bundle
 * entirely. Every export is a graceful no-op.
 */

export function adsAvailable(): boolean {
  return false;
}

export async function initAds(): Promise<void> {}

export function getBannerConfig(): { BannerAd: unknown; unitId: string; size: unknown } | null {
  return null;
}

export function maybeShowInterstitialAfterCompletion(): void {}

export function showRewardedForHint(_onReward: () => void, onUnavailable: () => void): void {
  onUnavailable();
}
