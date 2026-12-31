import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { Cinema } from '@/constants/theme';
import { stripHtml } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { TVMazeEpisode } from '@/lib/types';

interface SeasonsListProps {
  showId: number;
  episodes: TVMazeEpisode[];
}

interface SeasonGroup {
  season: number;
  episodes: TVMazeEpisode[];
}

export function SeasonsList({ showId, episodes }: SeasonsListProps) {
  const { isEpisodeWatched, toggleEpisode, markSeason } = useStore();
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});

  const groups = useMemo<SeasonGroup[]>(() => {
    const map = new Map<number, TVMazeEpisode[]>();
    for (const ep of episodes) {
      const s = ep.season ?? 0;
      if (!map.has(s)) map.set(s, []);
      map.get(s)!.push(ep);
    }
    const sorted = [...map.entries()].sort((a, b) => a[0] - b[0]);
    return sorted.map(([season, eps]) => ({
      season,
      episodes: eps.sort((a, b) => (a.number ?? 0) - (b.number ?? 0)),
    }));
  }, [episodes]);

  if (groups.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No episodes available.</Text>
      </View>
    );
  }

  const toggleSeason = (season: number) =>
    setExpanded((prev) => ({ ...prev, [season]: !prev[season] }));

  return (
    <View style={styles.container}>
      {groups.map((group) => {
        const isOpen = expanded[group.season] ?? group.season === 1;
        const watchedCount = group.episodes.filter((ep) => isEpisodeWatched(showId, ep.id)).length;
        const allWatched = watchedCount === group.episodes.length && group.episodes.length > 0;
        const label = group.season === 0 ? 'Specials' : `Season ${group.season}`;

        return (
          <View key={group.season} style={styles.seasonCard}>
            <Pressable onPress={() => toggleSeason(group.season)} style={styles.seasonHeader}>
              <View style={styles.seasonHeaderLeft}>
                <Text style={styles.seasonTitle}>{label}</Text>
                <Text style={styles.seasonMeta}>
                  {watchedCount}/{group.episodes.length} watched
                </Text>
              </View>
              <SymbolView
                name={isOpen ? 'chevron.up' : 'chevron.down'}
                size={16}
                tintColor={Cinema.textSecondary}
              />
            </Pressable>

            {isOpen && (
              <View style={styles.episodeList}>
                <Pressable
                  onPress={() =>
                    markSeason(
                      showId,
                      group.episodes.map((e) => e.id),
                      !allWatched
                    )
                  }
                  style={styles.markAllBtn}>
                  <Text style={styles.markAllText}>
                    {allWatched ? 'Mark season unwatched' : 'Mark season watched'}
                  </Text>
                </Pressable>

                {group.episodes.map((ep) => {
                  const watched = isEpisodeWatched(showId, ep.id);
                  const summary = stripHtml(ep.summary);
                  return (
                    <Pressable
                      key={ep.id}
                      onPress={() => toggleEpisode(showId, ep.id)}
                      style={({ pressed }) => [styles.episodeRow, pressed && styles.pressed]}>
                      <View style={[styles.checkbox, watched && styles.checkboxChecked]}>
                        {watched && <SymbolView name="checkmark" size={13} tintColor={Cinema.background} />}
                      </View>
                      <View style={styles.episodeText}>
                        <Text style={[styles.episodeTitle, watched && styles.episodeTitleWatched]} numberOfLines={2}>
                          {ep.number ? `${ep.number}. ` : ''}
                          {ep.name || `Episode ${ep.number ?? ''}`}
                        </Text>
                        {ep.airdate ? <Text style={styles.episodeDate}>{ep.airdate}</Text> : null}
                        {summary ? (
                          <Text style={styles.episodeSummary} numberOfLines={2}>
                            {summary}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  empty: {
    backgroundColor: Cinema.card,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: Cinema.border,
  },
  emptyText: { color: Cinema.textSecondary, fontSize: 14 },
  seasonCard: {
    backgroundColor: Cinema.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Cinema.border,
    overflow: 'hidden',
  },
  seasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  seasonHeaderLeft: { gap: 2 },
  seasonTitle: { color: Cinema.text, fontSize: 15, fontWeight: '700' },
  seasonMeta: { color: Cinema.textSecondary, fontSize: 12 },
  episodeList: { borderTopWidth: 1, borderTopColor: Cinema.border, paddingBottom: 8 },
  markAllBtn: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: Cinema.background,
    borderWidth: 1,
    borderColor: Cinema.border,
  },
  markAllText: { color: Cinema.blue, fontSize: 12, fontWeight: '700' },
  episodeRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'flex-start',
  },
  pressed: { opacity: 0.7 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#2A3A5C',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: { backgroundColor: Cinema.blue, borderColor: Cinema.blue },
  episodeText: { flex: 1, gap: 2 },
  episodeTitle: { color: Cinema.text, fontSize: 14, fontWeight: '600', lineHeight: 19 },
  episodeTitleWatched: { color: Cinema.textSecondary },
  episodeDate: { color: Cinema.textMuted, fontSize: 11 },
  episodeSummary: { color: Cinema.textSecondary, fontSize: 12, lineHeight: 16 },
});
