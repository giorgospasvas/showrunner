import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Cinema } from '@/constants/theme';
import { MiniClapper } from '@/components/star-rating';
import { useStore } from '@/lib/store';

export default function WatchedShowsScreen() {
  const { state, removeSeriesFromLibrary } = useStore();

  const shows = useMemo(() => {
    const ids = new Set<number>();
    for (const d of state.diary) ids.add(d.showId);
    for (const [sid, eps] of Object.entries(state.episodeProgress)) {
      if (Object.values(eps).some(Boolean)) ids.add(Number(sid));
    }
    const list = [...ids].map((showId) => {
      const entries = state.diary.filter((d) => d.showId === showId);
      const snap = state.showSnapshots[showId];
      const lastWatched = entries.reduce(
        (m, d) => (d.watchedDate > m ? d.watchedDate : m),
        ''
      );
      const epCount = Object.values(state.episodeProgress[showId] ?? {}).filter(Boolean).length;
      return {
        showId,
        name: entries[0]?.showName ?? snap?.name ?? `Show ${showId}`,
        poster: entries[0]?.poster ?? snap?.poster ?? null,
        lastWatched,
        epCount,
        rating: state.ratings[showId] ?? null,
      };
    });
    list.sort(
      (a, b) => b.lastWatched.localeCompare(a.lastWatched) || a.name.localeCompare(b.name)
    );
    return list;
  }, [state]);

  const confirmRemove = (showId: number, name: string) => {
    Alert.alert(
      'Remove from library?',
      `This removes "${name}" together with all its diary logs, watched episodes and your rating.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => removeSeriesFromLibrary(showId),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Go back">
          <SymbolView name="chevron.left" size={20} tintColor={Cinema.text} />
        </Pressable>
        <Text style={styles.title}>Shows watched</Text>
        <Text style={styles.count}>{shows.length}</Text>
      </View>

      {shows.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Nothing here yet</Text>
          <Text style={styles.emptySub}>
            Log a show in your diary or mark episodes as watched and it will show up here.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {shows.map((s) => (
            <View key={s.showId} style={styles.rowCard}>
              <Pressable
                style={styles.rowMain}
                onPress={() =>
                  router.push({ pathname: '/show/[id]', params: { id: String(s.showId) } } as never)
                }>
                {s.poster ? (
                  <Image source={{ uri: s.poster }} style={styles.poster} contentFit="cover" />
                ) : (
                  <View style={[styles.poster, styles.posterPlaceholder]}>
                    <Text style={styles.posterInitial}>{s.name.charAt(0).toUpperCase()}</Text>
                  </View>
                )}
                <View style={styles.rowInfo}>
                  <Text style={styles.showName} numberOfLines={2}>
                    {s.name}
                  </Text>
                  <View style={styles.metaRow}>
                    {s.epCount > 0 && (
                      <Text style={styles.meta}>
                        {s.epCount} episode{s.epCount === 1 ? '' : 's'}
                      </Text>
                    )}
                    {s.rating != null && (
                      <>
                        {s.epCount > 0 && <Text style={styles.meta}>·</Text>}
                        <MiniClapper size={12} filled />
                        <Text style={styles.meta}>{s.rating.toFixed(1)}/10</Text>
                      </>
                    )}
                    {s.lastWatched ? (
                      <Text style={styles.meta}>
                        {(s.epCount > 0 || s.rating != null) && '· '}
                        last watched {s.lastWatched}
                      </Text>
                    ) : s.epCount === 0 && s.rating == null ? (
                      <Text style={styles.meta}>Watched</Text>
                    ) : null}
                  </View>
                </View>
              </Pressable>
              <Pressable
                onPress={() => confirmRemove(s.showId, s.name)}
                hitSlop={10}
                style={styles.removeBtn}
                accessibilityLabel={`Remove ${s.name} from library`}>
                <Text style={styles.removeIcon}>🗑️</Text>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Cinema.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  title: { color: Cinema.text, fontSize: 20, fontWeight: '800', flex: 1 },
  count: { color: Cinema.sky, fontSize: 15, fontWeight: '800' },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  poster: { width: 44, height: 64, borderRadius: 8, backgroundColor: Cinema.cardAlt },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  posterInitial: { color: Cinema.textSecondary, fontSize: 20, fontWeight: '800' },
  rowInfo: { flex: 1, gap: 3 },
  showName: { color: Cinema.text, fontSize: 15, fontWeight: '700' },
  meta: { color: Cinema.textSecondary, fontSize: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  removeBtn: { padding: 6 },
  removeIcon: { fontSize: 17 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 },
  emptyTitle: { color: Cinema.text, fontSize: 16, fontWeight: '800' },
  emptySub: { color: Cinema.textSecondary, fontSize: 13, textAlign: 'center' },
});
