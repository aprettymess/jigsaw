import React from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SharedValue } from 'react-native-reanimated';

import { colors, fontSize, radius, spacing } from '../../config/theme';
import { showRewardedForHint } from '../../services/ads';
import { useSessionStore } from '../../state/useSessionStore';
import { formatTime } from '../../utils/format';

interface Props {
  zoom: SharedValue<number>;
  onRecenter: () => void;
}

export function GameHUD({ zoom, onRecenter }: Props) {
  const insets = useSafeAreaInsets();
  const elapsedSeconds = useSessionStore((s) => s.elapsedSeconds);
  const moveCount = useSessionStore((s) => s.moveCount);
  const lockedCount = useSessionStore((s) => s.lockedCount);
  const pieceCount = useSessionStore((s) => s.geometry?.pieceCount ?? 0);
  const selectedPieceId = useSessionStore((s) => s.selectedPieceId);
  const hintsRemaining = useSessionStore((s) => s.hintsRemaining);
  const rotationEnabled = useSessionStore((s) => s.rotationEnabled);
  const pause = useSessionStore((s) => s.pause);

  const onHint = () => {
    if (useSessionStore.getState().hintsRemaining <= 0) {
      // Out of hints: offer a rewarded ad for one more (no-op in Expo Go/web,
      // where the AdMob native module is unavailable).
      Alert.alert('Out of hints', 'Watch a short ad to earn one more hint?', [
        { text: 'No thanks', style: 'cancel' },
        {
          text: 'Watch ad',
          onPress: () =>
            showRewardedForHint(
              () => useSessionStore.getState().addBonusHint(),
              () => Alert.alert('Hints', 'No ad is available right now.'),
            ),
        },
      ]);
      return;
    }
    // Auto-places one random piece; limited per game (HINTS_PER_GAME).
    useSessionStore.getState().useHint();
  };

  const onRotate = () => {
    const id = useSessionStore.getState().selectedPieceId;
    if (id) useSessionStore.getState().rotatePiece(id, zoom.value);
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View pointerEvents="box-none" style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity style={styles.chipButton} onPress={pause}>
          <Text style={styles.chipButtonText}>❚❚</Text>
        </TouchableOpacity>
        <View style={styles.statChip}>
          <Text style={styles.statValue}>{formatTime(elapsedSeconds)}</Text>
          <Text style={styles.statLabel}>time</Text>
        </View>
        <View style={styles.statChip}>
          <Text style={styles.statValue}>{moveCount}</Text>
          <Text style={styles.statLabel}>moves · min {pieceCount}</Text>
        </View>
        <View style={styles.statChip}>
          <Text style={styles.statValue}>
            {lockedCount}/{pieceCount}
          </Text>
          <Text style={styles.statLabel}>placed</Text>
        </View>
      </View>

      <View
        pointerEvents="box-none"
        style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md }]}
      >
        <TouchableOpacity
          style={[styles.roundButton, hintsRemaining <= 0 && styles.roundButtonDisabled]}
          onPress={onHint}
        >
          <Text style={styles.roundButtonText}>💡</Text>
          <View style={styles.hintBadge}>
            <Text style={styles.hintBadgeText}>{hintsRemaining}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.roundButton} onPress={onRecenter}>
          <Text style={styles.roundButtonText}>⌖</Text>
        </TouchableOpacity>
        {/* Rotation is a hard-only mechanic (toggleable); no button otherwise. */}
        {rotationEnabled ? (
          <TouchableOpacity
            style={[styles.roundButton, styles.rotateButton, !selectedPieceId && styles.roundButtonDisabled]}
            onPress={onRotate}
            disabled={!selectedPieceId}
          >
            <Text style={styles.roundButtonText}>⟳</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.roundButtonSpacer} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  chipButton: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipButtonText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '800' },
  statChip: {
    backgroundColor: 'rgba(27, 34, 43, 0.85)',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    minWidth: 72,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: { color: colors.text, fontSize: fontSize.md, fontWeight: '800' },
  statLabel: { color: colors.textDim, fontSize: 10, textTransform: 'uppercase' },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  roundButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  rotateButton: { backgroundColor: colors.primary, borderColor: colors.primaryDark },
  /** Keeps hint/re-center in place when the rotate button is hidden. */
  roundButtonSpacer: { width: 60, height: 60 },
  roundButtonDisabled: { opacity: 0.35 },
  roundButtonText: { fontSize: 26, color: colors.text },
  hintBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  hintBadgeText: { color: '#20242B', fontSize: 12, fontWeight: '800' },
});
