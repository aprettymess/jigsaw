import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { colors, fontSize, radius, spacing } from '../config/theme';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { getSupabase } from '../services/supabase';
import { useAuthStore } from '../state/useAuthStore';
import { Button } from '../components/common/Button';
import { Screen } from '../components/common/Screen';

/**
 * Admin moderation queue (CLAUDE.md §11 admin UI, now in scope): lists
 * pending user uploads with a signed preview; approve/reject in place.
 * Reachable from Settings only when profiles.is_admin is true; every write
 * is additionally enforced server-side by the RLS admin policies.
 */

interface PendingUpload {
  id: string;
  name: string;
  imagePath: string;
  signedUrl: string | null;
  ownerUserId: string;
  createdAt: string;
}

type Props = NativeStackScreenProps<RootStackParamList, 'Admin'>;

export function AdminScreen({ navigation }: Props) {
  const isAdmin = useAuthStore((s) => s.profile.isAdmin);
  const [items, setItems] = useState<PendingUpload[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('puzzles')
      .select('id, name, image_url, owner_user_id, created_at')
      .eq('source', 'user_upload')
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    if (error || !data) {
      console.warn('admin: queue fetch failed', error);
      setItems([]);
      setLoading(false);
      return;
    }
    const paths = data.map((r: any) => r.image_url).filter((p: string) => !p.startsWith('http'));
    const { data: signed } = paths.length
      ? await supabase.storage.from('user-uploads').createSignedUrls(paths, 3600)
      : { data: [] as Array<{ path: string | null; signedUrl: string }> };
    const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
    setItems(
      data.map((r: any) => ({
        id: String(r.id),
        name: r.name,
        imagePath: r.image_url,
        signedUrl: r.image_url.startsWith('http') ? r.image_url : (byPath.get(r.image_url) ?? null),
        ownerUserId: String(r.owner_user_id),
        createdAt: r.created_at,
      })),
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const moderate = async (id: string, status: 'approved' | 'rejected') => {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusyId(id);
    const { error } = await supabase
      .from('puzzles')
      .update({ status, moderation_notes: `manual ${status} by admin` })
      .eq('id', id);
    if (error) console.warn('admin: moderation update failed', error);
    setBusyId(null);
    await load();
  };

  if (!isAdmin) {
    return (
      <Screen>
        <Text style={styles.empty}>Admin access required.</Text>
        <Button label="Back" variant="secondary" onPress={() => navigation.goBack()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Moderation Queue</Text>
        <TouchableOpacity onPress={() => void load()}>
          <Text style={styles.refresh}>↻</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} size="large" color={colors.primary} />
      ) : items.length === 0 ? (
        <Text style={styles.empty}>No uploads waiting for review. 🎉</Text>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.card}>
              {item.signedUrl ? (
                <Image source={{ uri: item.signedUrl }} style={styles.preview} resizeMode="cover" />
              ) : (
                <View style={[styles.preview, styles.previewMissing]}>
                  <Text style={styles.empty}>preview unavailable</Text>
                </View>
              )}
              <Text style={styles.meta}>
                {item.name} — uploader {item.ownerUserId.slice(0, 8)}… —{' '}
                {new Date(item.createdAt).toLocaleString()}
              </Text>
              <View style={styles.actions}>
                <Button
                  label="Approve"
                  onPress={() => void moderate(item.id, 'approved')}
                  disabled={busyId === item.id}
                  style={styles.actionButton}
                />
                <Button
                  label="Reject"
                  variant="danger"
                  onPress={() => void moderate(item.id, 'rejected')}
                  disabled={busyId === item.id}
                  style={styles.actionButton}
                />
              </View>
            </View>
          )}
        />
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
  refresh: { color: colors.primary, fontSize: fontSize.xl, width: 72, textAlign: 'right' },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '800' },
  empty: { color: colors.textDim, textAlign: 'center', margin: spacing.lg },
  list: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  preview: { width: '100%', aspectRatio: 4 / 3 },
  previewMissing: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  meta: { color: colors.textDim, fontSize: fontSize.xs, padding: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, padding: spacing.sm },
  actionButton: { flex: 1 },
});
