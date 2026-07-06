import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { absoluteFill, colors, fontSize, radius, spacing } from '../../config/theme';
import { Button } from '../common/Button';

interface Props {
  onResume: () => void;
  onRestart: () => void;
  onGiveUp: () => void;
  onSettings: () => void;
}

export function PauseMenu({ onResume, onRestart, onGiveUp, onSettings }: Props) {
  return (
    <View style={styles.backdrop}>
      <View style={styles.panel}>
        <Text style={styles.title}>Paused</Text>
        <Button label="Resume" onPress={onResume} />
        <Button label="Restart" variant="secondary" onPress={onRestart} />
        <Button label="Settings" variant="secondary" onPress={onSettings} />
        <Button label="Give Up" variant="danger" onPress={onGiveUp} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...absoluteFill,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    width: 300,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm + 2,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
});
