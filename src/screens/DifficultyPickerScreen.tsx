import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { DEFAULT_TAB_STYLE, TAB_STYLE_LABELS } from '../config/constants';
import { colors, fontSize, radius, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { loadSavedSession } from '../services/storage';
import { progressKey } from '../services/progressService';
import { useCatalogStore } from '../state/useCatalogStore';
import { useProgressStore } from '../state/useProgressStore';
import { useSettingsStore } from '../state/useSettingsStore';
import { DIFFICULTIES, TAB_STYLES } from '../types';
import type { Difficulty, SavedSession, TabStyle } from '../types';
import { getEffectiveGrid, getTargetPieceCount } from '../utils/difficulty';
import { DifficultyCard } from '../components/catalog/DifficultyCard';
import { Button } from '../components/common/Button';
import { Screen } from '../components/common/Screen';
import { PieceShapePreview } from '../components/game/PieceShapePreview';

type Props = NativeStackScreenProps<RootStackParamList, 'DifficultyPicker'>;

export function DifficultyPickerScreen({ navigation, route }: Props) {
  const catalog = useCatalogStore((s) => s.catalog);
  const progress = useProgressStore((s) => s.progress);
  const hardRotationEnabled = useSettingsStore((s) => s.hardRotationEnabled);
  const toggleSetting = useSettingsStore((s) => s.toggle);

  const puzzle = catalog.puzzles.find((p) => p.id === route.params.puzzleId);
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [tabStyle, setTabStyle] = useState<TabStyle>(DEFAULT_TAB_STYLE);
  const [saved, setSaved] = useState<SavedSession | null>(null);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      void loadSavedSession().then((s) => {
        if (mounted) setSaved(s && s.puzzleId === route.params.puzzleId ? s : null);
      });
    };
    refresh();
    // Re-check on focus: the save is consumed/cleared while the Game screen
    // is on top, and this screen stays mounted beneath it.
    const unsubscribe = navigation.addListener('focus', refresh);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [route.params.puzzleId, navigation]);

  if (!puzzle) {
    return (
      <Screen>
        <Text style={styles.missing}>Puzzle not found.</Text>
        <Button label="Back" variant="secondary" onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.back}>‹ Back</Text>
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>
            {puzzle.name}
          </Text>
          <View style={styles.backSpacer} />
        </View>

        <Image source={{ uri: puzzle.imageUrl }} style={styles.preview} resizeMode="cover" />

        <Text style={styles.sectionLabel}>Difficulty</Text>
        <View style={styles.difficultyRow}>
          {DIFFICULTIES.map((d) => (
            <DifficultyCard
              key={d}
              difficulty={d}
              grid={getEffectiveGrid(puzzle, getTargetPieceCount(catalog, puzzle.id, d))}
              best={progress[progressKey(puzzle.id, d)]}
              selected={difficulty === d}
              onPress={() => setDifficulty(d)}
            />
          ))}
        </View>

        <Text style={styles.sectionLabel}>Piece Style</Text>
        <View style={styles.styleRow}>
          {TAB_STYLES.map((style) => (
            <TouchableOpacity
              key={style}
              style={[styles.styleCard, tabStyle === style && styles.styleCardSelected]}
              onPress={() => setTabStyle(style)}
              activeOpacity={0.8}
            >
              <PieceShapePreview tabStyle={style} selected={tabStyle === style} />
              <Text style={[styles.styleLabel, tabStyle === style && { color: colors.primary }]}>
                {TAB_STYLE_LABELS[style]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Rotation is a hard-only mechanic; easy/medium always spawn upright. */}
        {difficulty === 'hard' && (
          <View style={styles.rotationRow}>
            <View style={styles.rotationText}>
              <Text style={styles.rotationLabel}>Piece rotation</Text>
              <Text style={styles.rotationHint}>
                Pieces spawn turned — double-tap or use ⟳ to straighten them
              </Text>
            </View>
            <Switch
              value={hardRotationEnabled}
              onValueChange={() => toggleSetting('hardRotationEnabled')}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor={colors.text}
            />
          </View>
        )}

        {saved && saved.difficulty === difficulty && (
          <Text style={styles.resumeHint}>
            An in-progress {saved.difficulty} game will be resumed automatically.
          </Text>
        )}

        <Button
          label="Start Puzzle"
          onPress={() =>
            navigation.navigate('Game', {
              puzzleId: puzzle.id,
              difficulty,
              tabStyle,
              rotationEnabled: difficulty === 'hard' && hardRotationEnabled,
            })
          }
          style={styles.startButton}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { color: colors.primary, fontSize: fontSize.md, fontWeight: '700', width: 72 },
  backSpacer: { width: 72 },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '800', flex: 1, textAlign: 'center' },
  preview: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
  },
  sectionLabel: {
    color: colors.textDim,
    fontSize: fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  difficultyRow: { flexDirection: 'row', gap: spacing.sm },
  styleRow: { flexDirection: 'row', gap: spacing.sm },
  styleCard: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  styleCardSelected: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  styleLabel: { color: colors.textDim, fontSize: fontSize.xs, fontWeight: '700' },
  rotationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  rotationText: { flex: 1 },
  rotationLabel: { color: colors.text, fontSize: fontSize.md, fontWeight: '700' },
  rotationHint: { color: colors.textDim, fontSize: fontSize.xs, marginTop: 2 },
  resumeHint: { color: colors.accent, fontSize: fontSize.sm, textAlign: 'center' },
  startButton: { marginTop: spacing.sm },
  missing: { color: colors.text, textAlign: 'center', margin: spacing.xl },
});
