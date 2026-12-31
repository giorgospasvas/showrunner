import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Cinema } from '@/constants/theme';
import { getShowWithEpisodes } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { TVMazeEpisode } from '@/lib/types';

export default function WatchedEpisodesScreen() {
  const { state, toggleEpisode, removeSeriesFromLibrary } = useStore();
  const [episodesById, setEpisodesById] = useState<Record<number, TVMazeEpisode>>({});

  const showIds = useMemo(
    () =>
      Object.entries(state.episodeProgress)
        .filter(([, eps]) => Object.values(eps).some(Boolean))
        .map(([sid]) => Number(sid)),
    [state.episodeProgress]
  );
  const showIdsKey = showIds.join(',');

  // Fetch episode titles once per show set (labels fall back gracefully offline).
  useEffect(() => {
    let cancelled = false;
    const ids = showIdsKey ? showIdsKey.split(',').map(Number) : [];
    if (ids.length === 0) return;
    (async () => {
      const results = await Promise.allSettled(ids.map((id) => getShowWithEpisodes(id)));
      if (cancelled) return;
      const map: Record<number, TVMazeEpisode> = {};
      for (const r of results) {
        if (r.status === 'fulfilled') {
          for (const ep of r.value._embedded?.episodes ?? []) map[ep.id] = ep;
        }
      }
      setEpisodesById(map);
    })();
    return () => {
      cancelled = true;
    };
  }, [showIdsKey]);

  const total = useMemo(
    () =>
      showIds.reduce(
        (n, id) =>
          n + Object.values(state.episodeProgress[id] ?? {}).filter(Boolean).length,
        0
      ),
    [showIds, state.episodeProgress]
  );

  const confirmRemoveSeries = (showId: number, name: string) => {
    Alert.alert(
      'Remove series from library?',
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
        <Text style={styles.title}>Episodes watched</Text>
        <Text style={styles.count}>{total}</Text>
      </View>

      {total === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No episodes marked yet</Text>
          <Text style={styles.emptySub}>
            Open any series and check off episodes — they will appear here, grouped by show.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {showIds.map((showId) => {
            const entries = state.diary.filter((d) => d.showId === showId);
            const snap = state.showSnapshots[showId];
            const name = entries[0]?.showName ?? snap?.name ?? `Show ${showId}`;
            const poster = entries[0]?.poster ?? snap?.poster ?? null;
            const watchedIds = Object.entries(state.episodeProgress[showId] ?? {})
              .filter(([, v]) => v)
              .map(([eid]) => Number(eid))
              .sort((a, b) => {
                const ea = episodesById[a];
                const eb = episodesById[b];
                const sa = ea ? (ea.season === 0 ? 99 : ea.season) : 50;
                const sb = eb ? (eb.season === 0 ? 99 : eb.season) : 50;
                if (sa !== sb) return sa - sb;
                return (ea?.number ?? 999) - (eb?.number ?? 999) || a - b;
              });

            return (
              <View key={showId} style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Pressable
                    style={styles.sectionMain}
                    onPress={() =>
                      router.push({
                        pathname: '/show/[id]',
                        params: { id: String(showId) },
                      } as never)
                    }>
                    {poster ? (
                      <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" />
                    ) : (
                      <View style={[styles.poster, styles.posterPlaceholder]}>
                        <Text style={styles.posterInitial}>{name.charAt(0).toUpperCase()}</Text>
                      </View>
                    )}
                    <Text style={styles.showName} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={styles.showCount}>
                      {watchedIds.length} watched
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => confirmRemoveSeries(showId, name)}
                    hitSlop={10}
                    style={styles.removeSeriesBtn}
                    accessibilityLabel={`Remove ${name} from library`}>
                    <Text style={styles.removeIcon}>🗑️</Text>
                  </Pressable>
                </View>

                {watchedIds.map((episodeId) => {
                  const ep = episodesById[episodeId];
                  const label = ep
                    ? `S${ep.season} · E${ep.number ?? '?'}`
                    : `Episode #${episodeId}`;
                  return (
                    <View key={episodeId} style={styles.episodeRow}>
                      <Text style={styles.episodeCode}>{label}</Text>
                      <Text style={styles.episodeName} numberOfLines={1}>
                        {ep?.name || '—'}
                      </Text>
                      <Pressable
                        onPress={() => toggleEpisode(showId, episodeId)}
                        hitSlop={10}
                        style={styles.episodeRemoveBtn}
                        accessibilityLabel={`Unmark episode as watched`}>
                        <Text style={styles.episodeRemoveIcon}>✕</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            );
          })}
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
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 18 },
  section: { gap: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  sectionMain: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  poster: { width: 34, height: 50, borderRadius: 6, backgroundColor: Cinema.cardAlt },
  posterPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  posterInitial: { color: Cinema.textSecondary, fontSize: 16, fontWeight: '800' },
  showName: { color: Cinema.text, fontSize: 15, fontWeight: '700', flex: 1 },
  showCount: { color: Cinema.textSecondary, fontSize: 12 },
  removeSeriesBtn: { padding: 6 },
  removeIcon: { fontSize: 16 },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginLeft: 12,
  },
  episodeCode: { color: Cinema.sky, fontSize: 12, fontWeight: '800', minWidth: 74 },
  episodeName: { color: Cinema.text, fontSize: 13, flex: 1 },
  episodeRemoveBtn: { padding: 4 },
  episodeRemoveIcon: { color: Cinema.textSecondary, fontSize: 14, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 },
  emptyTitle: { color: Cinema.text, fontSize: 16, fontWeight: '800' },
  emptySub: { color: Cinema.textSecondary, fontSize: 13, textAlign: 'center' },
});
