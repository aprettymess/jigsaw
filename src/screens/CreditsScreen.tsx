import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, fontSize, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { Screen } from '../components/common/Screen';

type Props = NativeStackScreenProps<RootStackParamList, 'Credits'>;

export function CreditsScreen({ navigation }: Props) {
  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Credits</Text>
        <View style={styles.backSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {/* PLACEHOLDER credits — replace with real studio/team/licensing info. */}
        <Text style={styles.heading}>Jigsaw Puzzles</Text>
        <Text style={styles.text}>Version 0.1.0 (development build)</Text>
        <Text style={styles.text}>
          Development-build placeholder images are served by picsum.photos and are not part of the
          final product. Production imagery will be AI-generated content hosted in the game's own
          catalog.
        </Text>
        <Text style={styles.text}>
          Built with React Native, Expo, React Native Skia, Reanimated, Gesture Handler, Zustand
          and Supabase.
        </Text>
      </ScrollView>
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
  body: { padding: spacing.lg, gap: spacing.md },
  heading: { color: colors.text, fontSize: fontSize.xl, fontWeight: '800' },
  text: { color: colors.textDim, fontSize: fontSize.sm, lineHeight: 22 },
});
