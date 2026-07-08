import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, fontSize, radius, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { getBackendMode } from '../services/backend';
import { useAuthStore } from '../state/useAuthStore';
import { useSettingsStore } from '../state/useSettingsStore';
import { Button } from '../components/common/Button';
import { Screen } from '../components/common/Screen';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export function SettingsScreen({ navigation }: Props) {
  const settings = useSettingsStore();
  const profile = useAuthStore((s) => s.profile);

  const rows: Array<{
    key: 'showGhostPreview' | 'soundEnabled' | 'musicEnabled' | 'hapticsEnabled';
    label: string;
    hint?: string;
  }> = [
    { key: 'showGhostPreview', label: 'Ghost preview on board', hint: 'Faint image guide inside the frame' },
    { key: 'soundEnabled', label: 'Sound effects', hint: 'Snap, hint and completion sounds' },
    { key: 'musicEnabled', label: 'Music', hint: 'Subtle background music while solving' },
    { key: 'hapticsEnabled', label: 'Haptics', hint: 'Vibration on snap and completion' },
  ];

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Settings</Text>
        <View style={styles.backSpacer} />
      </View>

      <View style={styles.section}>
        {rows.map((row) => (
          <View key={row.key} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{row.label}</Text>
              {row.hint && <Text style={styles.rowHint}>{row.hint}</Text>}
            </View>
            <Switch
              value={settings[row.key]}
              onValueChange={() => settings.toggle(row.key)}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor={colors.text}
            />
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Text style={styles.accountText}>
          {getBackendMode() === 'supabase'
            ? profile.isAnonymous
              ? `Signed in anonymously as ${profile.displayName}. Progress syncs across devices once you link an account.`
              : `Signed in as ${profile.email ?? profile.displayName}. Progress syncs across devices.`
            : getBackendMode() === 'local'
              ? 'Connected to the local dev server. Progress and coins sync to it (server/data/db.json).'
              : 'Playing as a local guest (no backend reachable). Progress is saved on this device.'}
        </Text>
        <Button
          label={profile.isAnonymous ? 'Sign in / create account' : 'Manage account'}
          variant="secondary"
          onPress={() => navigation.navigate('Account')}
        />
        {profile.isAdmin && (
          <Button
            label="Moderation queue (admin)"
            variant="secondary"
            onPress={() => navigation.navigate('Admin')}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  back: { color: colors.primary, fontSize: fontSize.md, fontWeight: '700', width: 72 },
  backSpacer: { width: 72 },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '800' },
  section: {
    margin: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  sectionTitle: { color: colors.textDim, fontSize: fontSize.sm, fontWeight: '700', textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowText: { flex: 1, paddingRight: spacing.md },
  rowLabel: { color: colors.text, fontSize: fontSize.md },
  rowHint: { color: colors.textDim, fontSize: fontSize.xs },
  accountText: { color: colors.textDim, fontSize: fontSize.sm, lineHeight: 20 },
});
