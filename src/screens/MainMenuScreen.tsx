import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, fontSize, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useAuthStore } from '../state/useAuthStore';
import { Button } from '../components/common/Button';
import { CoinBalance } from '../components/common/CoinBalance';
import { Screen } from '../components/common/Screen';

type Props = NativeStackScreenProps<RootStackParamList, 'MainMenu'>;

export function MainMenuScreen({ navigation }: Props) {
  const profile = useAuthStore((s) => s.profile);

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.accountChip}
          onPress={() => navigation.navigate('Account')}
          activeOpacity={0.7}
        >
          <Text style={styles.avatar}>{profile.displayName.charAt(0).toUpperCase()}</Text>
          <View>
            <Text style={styles.accountName}>{profile.displayName}</Text>
            <Text style={styles.accountHint}>
              {profile.isAnonymous ? 'Guest — tap to sign in' : (profile.email ?? 'Signed in')}
            </Text>
          </View>
        </TouchableOpacity>
        <CoinBalance />
      </View>

      <View style={styles.center}>
        {/* PLACEHOLDER game title — replace with final branding/logo art. */}
        <Text style={styles.title}>JIGSAW</Text>
        <Text style={styles.subtitle}>Puzzles</Text>
      </View>

      <View style={styles.menu}>
        <Button label="Play" onPress={() => navigation.navigate('CategorySelect')} />
        <Button label="Settings" variant="secondary" onPress={() => navigation.navigate('Settings')} />
        <Button label="Credits" variant="ghost" onPress={() => navigation.navigate('Credits')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  accountChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    color: colors.text,
    textAlign: 'center',
    lineHeight: 36,
    fontWeight: '800',
    overflow: 'hidden',
  },
  accountName: { color: colors.text, fontSize: fontSize.sm, fontWeight: '700' },
  accountHint: { color: colors.textDim, fontSize: fontSize.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: {
    color: colors.text,
    fontSize: fontSize.title + 16,
    fontWeight: '900',
    letterSpacing: 8,
  },
  subtitle: { color: colors.primary, fontSize: fontSize.xl, fontWeight: '600', letterSpacing: 4 },
  menu: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
    gap: spacing.sm + 2,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
});
