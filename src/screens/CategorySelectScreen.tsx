import React from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, fontSize, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useCatalogStore } from '../state/useCatalogStore';
import { useProgressStore } from '../state/useProgressStore';
import { categoryCompletion } from '../utils/progressSelectors';
import { CategoryCard } from '../components/catalog/CategoryCard';
import { Screen } from '../components/common/Screen';

type Props = NativeStackScreenProps<RootStackParamList, 'CategorySelect'>;

export function CategorySelectScreen({ navigation }: Props) {
  const catalog = useCatalogStore((s) => s.catalog);
  const progress = useProgressStore((s) => s.progress);
  const mockUnlockedIds = useProgressStore((s) => s.mockUnlockedIds);
  const mockUnlock = useProgressStore((s) => s.mockUnlock);

  const categories = [...catalog.categories].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Categories</Text>
        <View style={styles.backSpacer} />
      </View>
      <FlatList
        data={categories}
        numColumns={2}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const categoryPuzzles = catalog.puzzles.filter((p) => p.categoryId === item.id);
          const { completed, total } = categoryCompletion(categoryPuzzles, progress);
          const coinLocked = item.locked && !mockUnlockedIds.includes(item.id);
          return (
            <CategoryCard
              category={{ ...item, locked: coinLocked }}
              completed={completed}
              total={total}
              onPress={() => {
                if (coinLocked) {
                  // Monetization is design-only (§9): the unlock button is a
                  // stub with an optional mocked local unlock for testing.
                  Alert.alert(
                    item.name,
                    `Unlock this collection for ${item.coinPrice ?? 0} coins?\n\nPurchases are coming soon.`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Mock unlock (dev)', onPress: () => mockUnlock(item.id) },
                    ],
                  );
                  return;
                }
                navigation.navigate('LevelSelect', { categoryId: item.id });
              }}
            />
          );
        }}
      />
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
