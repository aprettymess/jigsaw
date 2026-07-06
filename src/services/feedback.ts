import { createAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { useSettingsStore } from '../state/useSettingsStore';

/**
 * Sound + haptic feedback, gated by the Settings toggles. WAVs are generated
 * by scripts/generateSounds.js. Everything here is fire-and-forget: feedback
 * must never break gameplay, so all failures are swallowed.
 */

const players = {
  snap: createAudioPlayer(require('../../assets/sounds/snap.wav')),
  hint: createAudioPlayer(require('../../assets/sounds/hint.wav')),
  complete: createAudioPlayer(require('../../assets/sounds/complete.wav')),
};

function play(name: keyof typeof players): void {
  if (!useSettingsStore.getState().soundEnabled) return;
  try {
    const player = players[name];
    player.seekTo(0);
    player.play();
  } catch {
    // Audio unavailable (e.g. silent failure on some emulators) — ignore.
  }
}

function haptic(fn: () => Promise<void>): void {
  if (!useSettingsStore.getState().hapticsEnabled) return;
  fn().catch(() => {});
}

/** A piece locked into its slot. */
export function snapFeedback(): void {
  play('snap');
  haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

/** A hint auto-placed a piece. */
export function hintFeedback(): void {
  play('hint');
  haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
}

/** Puzzle completed. */
export function completeFeedback(): void {
  play('complete');
  haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}
