import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as WebBrowser from 'expo-web-browser';

import { colors, fontSize, radius, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { isSupabaseConfigured } from '../services/supabase';
import { useAuthStore } from '../state/useAuthStore';
import { formatCoins } from '../utils/format';
import { Button } from '../components/common/Button';
import { Screen } from '../components/common/Screen';

// Closes the OAuth popup on web; harmless no-op on native.
WebBrowser.maybeCompleteAuthSession();

type Props = NativeStackScreenProps<RootStackParamList, 'Account'>;

export function AccountScreen({ navigation }: Props) {
  const profile = useAuthStore((s) => s.profile);
  const userId = useAuthStore((s) => s.userId);
  const authBusy = useAuthStore((s) => s.authBusy);
  const authError = useAuthStore((s) => s.authError);
  const authNotice = useAuthStore((s) => s.authNotice);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const configured = isSupabaseConfigured();
  const signedIn = configured && userId != null && !profile.isAnonymous;

  useEffect(() => {
    return () => useAuthStore.getState().clearAuthMessages();
  }, []);

  const validate = (): boolean => {
    if (!/.+@.+\..+/.test(email.trim())) {
      useAuthStore.setState({ authError: 'Enter a valid email address.', authNotice: null });
      return false;
    }
    if (password.length < 6) {
      useAuthStore.setState({ authError: 'Password must be at least 6 characters.', authNotice: null });
      return false;
    }
    return true;
  };

  const onSignIn = async () => {
    if (!validate()) return;
    if (await useAuthStore.getState().signInEmail(email.trim(), password)) setPassword('');
  };

  const onSignUp = async () => {
    if (!validate()) return;
    if (await useAuthStore.getState().signUpEmail(email.trim(), password)) setPassword('');
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Text style={styles.back}>‹ Back</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Account</Text>
            <View style={styles.backSpacer} />
          </View>

          {/* Current state */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {signedIn ? 'Signed in' : configured ? 'Playing as guest' : 'Cloud accounts unavailable'}
            </Text>
            <Text style={styles.cardText}>
              {signedIn
                ? `${profile.email ?? profile.displayName} — progress and ${formatCoins(profile.coinBalance)} coins sync across devices.`
                : configured
                  ? 'Create an account (or sign in) to keep your progress and coins across devices. Your current progress carries over.'
                  : 'Supabase is not configured. Fill in .env (see README “Accounts & cloud sync”) and restart to enable email/Google accounts. Local play works fine without it.'}
            </Text>
          </View>

          {authError && <Text style={styles.error}>{authError}</Text>}
          {authNotice && <Text style={styles.notice}>{authNotice}</Text>}
          {authBusy && <ActivityIndicator color={colors.primary} />}

          {configured && !signedIn && (
            <>
              {/* Google */}
              <Button
                label="Continue with Google"
                onPress={() => void useAuthStore.getState().signInGoogle()}
                disabled={authBusy}
              />

              <View style={styles.dividerRow}>
                <View style={styles.divider} />
                <Text style={styles.dividerText}>or use email</Text>
                <View style={styles.divider} />
              </View>

              {/* Email + password */}
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor={colors.textDim}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                editable={!authBusy}
              />
              <TextInput
                style={styles.input}
                placeholder="Password (min 6 characters)"
                placeholderTextColor={colors.textDim}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="password"
                value={password}
                onChangeText={setPassword}
                editable={!authBusy}
              />
              <Button label="Create Account" onPress={() => void onSignUp()} disabled={authBusy} />
              <Button
                label="Sign In"
                variant="secondary"
                onPress={() => void onSignIn()}
                disabled={authBusy}
              />
            </>
          )}

          {signedIn && (
            <Button
              label="Sign Out (this device)"
              variant="danger"
              onPress={() => void useAuthStore.getState().signOutAccount()}
              disabled={authBusy}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { padding: spacing.md, gap: spacing.md, maxWidth: 460, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { color: colors.primary, fontSize: fontSize.md, fontWeight: '700', width: 72 },
  backSpacer: { width: 72 },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '800' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cardTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: '800' },
  cardText: { color: colors.textDim, fontSize: fontSize.sm, lineHeight: 20 },
  error: { color: colors.danger, fontSize: fontSize.sm, textAlign: 'center' },
  notice: { color: colors.accent, fontSize: fontSize.sm, textAlign: 'center' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  divider: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { color: colors.textDim, fontSize: fontSize.xs },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: fontSize.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
});
