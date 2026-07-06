import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { absoluteFill, colors, fontSize, spacing } from '../../config/theme';
import { formatCoins } from '../../utils/format';

interface Props {
  /** Coin price ("Get This Collection — 1,500" pattern); null = plain lock. */
  coinPrice?: number | null;
  caption?: string;
}

export function LockedOverlay({ coinPrice, caption }: Props) {
  return (
    <View style={styles.overlay}>
      <Text style={styles.lockGlyph}>🔒</Text>
      {coinPrice != null && (
        <View style={styles.priceRow}>
          <Text style={styles.coin}>●</Text>
          <Text style={styles.price}>{formatCoins(coinPrice)}</Text>
        </View>
      )}
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  lockGlyph: { fontSize: 26 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  coin: { color: colors.accent, fontSize: fontSize.sm },
  price: { color: colors.text, fontSize: fontSize.md, fontWeight: '800' },
  caption: { color: colors.textDim, fontSize: fontSize.xs, textAlign: 'center', paddingHorizontal: spacing.sm },
});
