import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { DIFFICULTY_LABELS } from '../config/constants';
import { colors, fontSize, radius, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { fetchLeaderboard, LeaderboardResult } from '../services/leaderboardService';
import { getBackendMode } from '../services/backend';
import { useCatalogStore } from '../state/useCatalogStore';
import { formatTime } from '../utils/format';
import { Screen } from '../components/common/Screen';
import { StarRating } from '../components/common/StarRating';

type Props = NativeStackScreenProps<RootStackParamList, 'Leaderboard'>;

export function LeaderboardScreen({ navigation, route }: Props) {
  const { puzzleId, difficulty } = route.params;
  const puzzle = useCatalogStore((s) => s.catalog.puzzles.find((p) => p.id === puzzleId));
  const [result, setResult] = useState<LeaderboardResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    void fetchLeaderboard(puzzleId, difficulty).then((r) => {
      if (mounted) {
        setResult(r);
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, [puzzleId, difficulty]);

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>
            {puzzle?.name ?? 'Leaderboard'}
          </Text>
          <Text style={styles.subtitle}>{DIFFICULTY_LABELS[difficulty]} — fastest times</Text>
        </View>
        <View style={styles.backSpacer} />
      </View>

      {loading ? (
        <ActivityIndicator style={styles.spinner} size="large" color={colors.primary} />
      ) : !result || result.entries.length === 0 ? (
        <Text style={styles.empty}>
          {getBackendMode() === 'guest'
            ? 'Leaderboards need a backend (local server or Supabase).'
            : 'No completions yet — set the first time!'}
        </Text>
      ) : (
        <>
          {result.myRank != null && (
            <Text style={styles.myRank}>Your global rank: #{result.myRank}</Text>
          )}
          <FlatList
            data={result.entries}
            keyExtractor={(e) => `${e.rank}`}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <View style={[styles.row, item.isMe && styles.rowMe]}>
                <Text style={[styles.rank, item.rank <= 3 && styles.rankTop]}>#{item.rank}</Text>
                <Text style={styles.name} numberOfLines={1}>
                  {item.displayName}
                  {item.isMe ? ' (you)' : ''}
                </Text>
                <StarRating stars={item.bestStars} size={12} />
                {item.bestMoves != null && <Text style={styles.moves}>{item.bestMoves} mv</Text>}
                <Text style={styles.time}>{formatTime(item.bestTimeSeconds)}</Text>
              </View>
            )}
          />
        </>
      )}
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
  titleWrap: { flex: 1, alignItems: 'center' },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '800' },
  subtitle: { color: colors.textDim, fontSize: fontSize.xs },
  spinner: { marginTop: spacing.xl },
  empty: { color: colors.textDim, textAlign: 'center', margin: spacing.xl, fontSize: fontSize.md },
  myRank: { color: colors.accent, textAlign: 'center', fontWeight: '700', marginBottom: spacing.sm },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl, gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowMe: { borderColor: colors.primary, backgroundColor: colors.surfaceAlt },
  rank: { color: colors.textDim, fontWeight: '800', width: 44 },
  rankTop: { color: colors.accent },
  name: { color: colors.text, flex: 1, fontSize: fontSize.sm, fontWeight: '600' },
  moves: { color: colors.textDim, fontSize: fontSize.xs, fontVariant: ['tabular-nums'] },
  time: { color: colors.text, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
