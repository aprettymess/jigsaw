import React from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, fontSize, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useCatalogStore } from '../state/useCatalogStore';
import { useProgressStore } from '../state/useProgressStore';
import { isPuzzleGateUnlocked } from '../utils/progressSelectors';
import { PuzzleCard } from '../components/catalog/PuzzleCard';
import { AdBanner } from '../components/common/AdBanner';
import { Screen } from '../components/common/Screen';

type Props = NativeStackScreenProps<RootStackParamList, 'LevelSelect'>;

export function LevelSelectScreen({ navigation, route }: Props) {
  const catalog = useCatalogStore((s) => s.catalog);
  const progress = useProgressStore((s) => s.progress);
  const mockUnlockedIds = useProgressStore((s) => s.mockUnlockedIds);
  const mockUnlock = useProgressStore((s) => s.mockUnlock);

  const category = catalog.categories.find((c) => c.id === route.params.categoryId);
  const puzzles = catalog.puzzles
    .filter((p) => p.categoryId === route.params.categoryId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{category?.name ?? 'Puzzles'}</Text>
        <View style={styles.backSpacer} />
      </View>
      <FlatList
        data={puzzles}
        numColumns={2}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          // User uploads ("My Photos") are never sequentially gated.
          const gateLocked =
            item.source !== 'user_upload' && !isPuzzleGateUnlocked(puzzles, progress, index);
          const coinLocked = item.locked && !mockUnlockedIds.includes(item.id);
          return (
            <PuzzleCard
              puzzle={item}
              index={index}
              progress={progress}
              gateLocked={gateLocked}
              coinLocked={coinLocked}
              onPress={() => {
                if (item.status === 'rejected') {
                  Alert.alert(
                    'Not available',
                    'This photo was rejected by content moderation and cannot be played.',
                  );
                  return;
                }
                if (gateLocked) {
                  Alert.alert('Locked', 'Complete the previous puzzle (at any difficulty) to unlock this one.');
                  return;
                }
                if (coinLocked) {
                  // §9: stubbed unlock, no real transaction.
                  Alert.alert(
                    item.name,
                    `Unlock this puzzle for ${item.coinPrice ?? 0} coins?\n\nPurchases are coming soon.`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Mock unlock (dev)', onPress: () => mockUnlock(item.id) },
                    ],
                  );
                  return;
                }
                navigation.navigate('DifficultyPicker', { puzzleId: item.id });
              }}
            />
          );
        }}
      />
      <AdBanner />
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
  list: { padding: spacing.sm },
});
