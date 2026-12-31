import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';

import { LogModal } from '@/components/log-modal';
import { SeasonsList } from '@/components/seasons-list';
import { MiniClapper, StarRating } from '@/components/star-rating';
import { Cinema } from '@/constants/theme';
import { getNetworkName, getPopularShows, getRating, getShowWithEpisodes, getYear, stripHtml } from '@/lib/api';
import { useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import type { TVMazeShow } from '@/lib/types';

function FallbackShow(id: number): TVMazeShow {
  return {
    id,
    url: '',
    name: 'Unknown show',
    type: '',
    language: '',
    genres: [],
    status: '',
    runtime: null,
    averageRuntime: null,
    premiered: null,
    ended: null,
    schedule: { time: '', days: [] },
    rating: { average: null },
    weight: 0,
    network: null,
    webChannel: null,
    dvdCountry: null,
    externals: null,
    image: null,
    summary: null,
    updated: 0,
  };
}

export default function ShowDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const showId = Number(id);
  const {
    getRating: getUserRating,
    setRating,
    isInWatchlist,
    toggleWatchlist,
    cacheShow,
    state,
    toggleShowInList,
    isEpisodeWatched,
    deleteDiaryEntry,
  } = useStore();

  const [show, setShow] = useState<TVMazeShow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logVisible, setLogVisible] = useState(false);
  const [community, setCommunity] = useState<{ avg: number; count: number } | null>(null);

  // Community average from Supabase user_ratings for this show
  useEffect(() => {
    if (!supabase || !Number.isFinite(showId)) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('user_ratings')
          .select('rating')
          .eq('show_id', showId);
        if (cancelled || error || !data || data.length === 0) return;
        const vals = data
          .map((r) => Number(r.rating))
          .filter((v) => Number.isFinite(v) && v > 0);
        if (vals.length > 0) {
          setCommunity({ avg: vals.reduce((a, b) => a + b, 0) / vals.length, count: vals.length });
        }
      } catch {
        // community ratings are optional — stay silent offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showId]);

  const load = useCallback(async () => {
    if (!Number.isFinite(showId)) {
      setError('Invalid show id.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getShowWithEpisodes(showId);
      setShow(data);
      cacheShow(data);
    } catch {
      // Offline fallback: try snapshot from store, else try popular cache
      const snap = state.showSnapshots[showId];
      if (snap) {
        setShow({
          ...FallbackShow(showId),
          name: snap.name,
          image: snap.poster ? { medium: snap.poster, original: snap.poster } : null,
          genres: snap.genres,
          rating: { average: snap.rating },
          premiered: snap.year && snap.year !== '—' ? `${snap.year}-01-01` : null,
          network: snap.network
            ? { id: 0, name: snap.network, country: null }
            : null,
          _embedded: { episodes: [] },
        });
        setError('You are offline — showing saved info. Episodes unavailable offline.');
      } else {
        // Last resort: search popular list for this id (still network, but cached by API layer? no) -> just error
        try {
          const popular = await getPopularShows();
          const found = popular.find((s) => s.id === showId);
          if (found) {
            setShow({ ...found, _embedded: { episodes: [] } });
            setError('Showing basic info. Could not load episodes.');
          } else {
            setError('Could not load this show. Check your connection and try again.');
          }
        } catch {
          setError('Could not load this show. Check your connection and try again.');
        }
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showId]);

  useEffect(() => {
    // Fetch show details on mount / when the id changes
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const userRating = Number.isFinite(showId) ? getUserRating(showId) : undefined;
  const inWatchlist = Number.isFinite(showId) ? isInWatchlist(showId) : false;

  const episodes = useMemo(
    () => show?._embedded?.episodes ?? [],
    [show]
  );

  const watchedEpisodeCount = useMemo(
    () => episodes.filter((ep) => isEpisodeWatched(showId, ep.id)).length,
    [episodes, isEpisodeWatched, showId]
  );

  const diaryForShow = useMemo(
    () => state.diary.filter((d) => d.showId === showId),
    [state.diary, showId]
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Cinema.blue} />
          <Text style={styles.loadingText}>Loading show…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!show) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.errorText}>{error ?? 'Show not found.'}</Text>
          <Pressable onPress={load} style={styles.retryBtn}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
          <Pressable onPress={() => router.back()} style={styles.backLink}>
            <Text style={styles.backLinkText}>Go back</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const poster = show.image?.medium ?? show.image?.original ?? null;
  const backdrop = show.image?.original ?? show.image?.medium ?? null;
  const year = getYear(show.premiered);
  const endedYear = show.ended ? getYear(show.ended) : null;
  const yearLabel = endedYear && endedYear !== year ? `${year} – ${endedYear}` : year;
  const network = getNetworkName(show);
  const rating = getRating(show);
  const summary = stripHtml(show.summary);
  const runtime = show.averageRuntime ?? show.runtime;

  const onRate = (value: number) => {
    setRating(show.id, show, value === 0 ? null : value);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Banner */}
        <View style={styles.bannerWrap}>
          {backdrop ? (
            <Image source={{ uri: backdrop }} style={styles.banner} contentFit="cover" transition={200} />
          ) : (
            <View style={[styles.banner, styles.bannerFallback]}>
              <SymbolView name="tv" size={44} tintColor={Cinema.textMuted} />
            </View>
          )}
          <View style={styles.bannerGradient} />
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <SymbolView name="chevron.left" size={18} tintColor={Cinema.text} />
            <Text style={styles.backBtnText}>Back</Text>
          </Pressable>
          {poster && (
            <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" transition={200} />
          )}
        </View>

        <View style={styles.body}>
          <Text style={styles.title}>{show.name}</Text>
          <Text style={styles.metaLine}>
            {yearLabel}
            {network ? ` • ${network}` : ''}
            {runtime ? ` • ${runtime} min` : ''}
            {show.status ? ` • ${show.status}` : ''}
          </Text>

          {show.genres.length > 0 && (
            <View style={styles.genreRow}>
              {show.genres.map((g) => (
                <View key={g} style={styles.genreChip}>
                  <Text style={styles.genreText}>{g}</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.ratingRow}>
            {rating != null && (
              <View style={styles.imdbBox}>
                <StarRating value={rating} editable={false} size={13} />
                <Text style={styles.imdbValue}>{rating.toFixed(1)}</Text>
                <Text style={styles.imdbLabel}>TVMaze</Text>
              </View>
            )}
            {community && (
              <View style={styles.imdbBox}>
                <StarRating value={community.avg} editable={false} size={13} />
                <Text style={styles.imdbValue}>{community.avg.toFixed(1)}</Text>
                <Text style={styles.imdbLabel}>
                  Community · {community.count} {community.count === 1 ? 'rating' : 'ratings'}
                </Text>
              </View>
            )}
            <View style={styles.yourRating}>
              <Text style={styles.yourRatingLabel}>
                Your rating {userRating != null ? `· ${userRating.toFixed(1)}/10` : ''}
              </Text>
              <StarRating value={userRating ?? 0} onChange={onRate} size={21} />
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={() => toggleWatchlist(show)}
              style={({ pressed }) => [
                styles.actionBtn,
                inWatchlist ? styles.actionBtnActive : styles.actionBtnIdle,
                pressed && styles.pressed,
              ]}>
              <SymbolView
                name={inWatchlist ? 'bookmark.fill' : 'bookmark'}
                size={16}
                tintColor={inWatchlist ? Cinema.background : Cinema.text}
              />
              <Text style={[styles.actionText, inWatchlist && styles.actionTextActive]}>
                {inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setLogVisible(true)}
              style={({ pressed }) => [styles.logBtn, pressed && styles.pressed]}>
              <SymbolView name="plus.circle.fill" size={16} tintColor={Cinema.background} />
              <Text style={styles.logBtnText}>Log / Review</Text>
            </Pressable>
          </View>

          {summary ? <Text style={styles.summary}>{summary}</Text> : null}
          {error && <Text style={styles.offlineNote}>{error}</Text>}

          {/* Your activity */}
          {(diaryForShow.length > 0 || watchedEpisodeCount > 0) && (
            <View style={styles.activityCard}>
              <Text style={styles.activityTitle}>Your activity</Text>
              <Text style={styles.activityText}>
                {episodes.length > 0
                  ? `${watchedEpisodeCount}/${episodes.length} episodes watched`
                  : `${watchedEpisodeCount} episodes watched`}
                {diaryForShow.length > 0
                  ? ` • ${diaryForShow.length} diary ${diaryForShow.length === 1 ? 'entry' : 'entries'}`
                  : ''}
              </Text>
              {diaryForShow.slice(0, 2).map((d) => (
                <View key={d.id} style={styles.diaryRow}>
                  <View style={styles.diarySnippet}>
                    <Text style={styles.diaryDate}>{d.watchedDate}</Text>
                    {d.rewatch && <Text style={styles.rewatchTag}>REWATCH</Text>}
                    {d.rating != null && (
                      <View style={styles.diaryRatingRow}>
                        <MiniClapper size={14} filled />
                        <Text style={styles.diaryRating}>{d.rating.toFixed(1)}</Text>
                      </View>
                    )}
                    {d.review ? (
                      <Text numberOfLines={2} style={styles.diaryReview}>
                        {d.review}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    hitSlop={10}
                    accessibilityLabel="Delete this diary entry"
                    onPress={() =>
                      Alert.alert('Delete entry?', `Remove this log of "${show?.name ?? 'this show'}" from your diary?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: () => deleteDiaryEntry(d.id),
                        },
                      ])
                    }
                    style={styles.diaryDeleteBtn}>
                    <Text style={styles.diaryDeleteIcon}>🗑️</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {/* Custom lists */}
          {state.customLists.length > 0 && (
            <View style={styles.listsCard}>
              <Text style={styles.activityTitle}>Add to list</Text>
              <View style={styles.listChips}>
                {state.customLists.map((list) => {
                  const active = list.showIds.includes(show.id);
                  return (
                    <Pressable
                      key={list.id}
                      onPress={() => toggleShowInList(list.id, show)}
                      style={[styles.listChip, active && styles.listChipActive]}>
                      <Text style={[styles.listChipText, active && styles.listChipTextActive]}>
                        {active ? '✓ ' : '+ '}
                        {list.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.listsHint}>Create lists in the Library tab.</Text>
            </View>
          )}

          {/* Seasons & Episodes */}
          <Text style={styles.sectionTitle}>Seasons & Episodes</Text>
          {episodes.length > 0 ? (
            <SeasonsList showId={show.id} episodes={episodes} />
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {error ? 'Episodes unavailable offline.' : 'No episode data for this show.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <LogModal visible={logVisible} show={show} onClose={() => setLogVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Cinema.background },
  scrollContent: { paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  loadingText: { color: Cinema.textSecondary, fontSize: 13 },
  errorText: { color: Cinema.textSecondary, fontSize: 14, textAlign: 'center' },
  retryBtn: {
    marginTop: 8,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  retryText: { color: Cinema.blue, fontWeight: '700' },
  backLink: { marginTop: 8 },
  backLinkText: { color: Cinema.blue, fontWeight: '600' },
  bannerWrap: { height: 260, position: 'relative' },
  banner: { width: '100%', height: '100%' },
  bannerFallback: { backgroundColor: Cinema.card, alignItems: 'center', justifyContent: 'center' },
  bannerGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
    backgroundColor: 'rgba(6,10,19,0.55)',
  },
  backBtn: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(6,10,19,0.7)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  backBtnText: { color: Cinema.text, fontSize: 13, fontWeight: '700' },
  poster: {
    position: 'absolute',
    left: 16,
    bottom: -28,
    width: 92,
    height: 138,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Cinema.background,
    backgroundColor: Cinema.card,
  },
  body: { paddingHorizontal: 16, paddingTop: 40 },
  title: { color: Cinema.text, fontSize: 24, fontWeight: '800', lineHeight: 30 },
  metaLine: { color: Cinema.textSecondary, fontSize: 13, marginTop: 4 },
  genreRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  genreChip: {
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  genreText: { color: Cinema.text, fontSize: 12, fontWeight: '600' },
  ratingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 16, alignItems: 'flex-start' },
  boxIcon: { fontSize: 14 },
  imdbBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  imdbValue: { color: Cinema.sky, fontSize: 15, fontWeight: '800' },
  imdbLabel: { color: Cinema.textSecondary, fontSize: 11 },
  yourRating: { gap: 6, marginLeft: 2 },
  yourRatingLabel: { color: Cinema.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11,
    borderWidth: 1,
  },
  actionBtnIdle: { backgroundColor: Cinema.card, borderColor: Cinema.border },
  actionBtnActive: { backgroundColor: Cinema.blue, borderColor: Cinema.blue },
  actionText: { color: Cinema.text, fontSize: 13, fontWeight: '700' },
  actionTextActive: { color: Cinema.background },
  logBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11,
    backgroundColor: Cinema.sky,
  },
  logBtnText: { color: Cinema.background, fontSize: 13, fontWeight: '800' },
  pressed: { opacity: 0.8 },
  summary: { color: '#C4D3EA', fontSize: 14, lineHeight: 21, marginTop: 16 },
  offlineNote: { color: Cinema.sky, fontSize: 12, marginTop: 10 },
  activityCard: {
    marginTop: 18,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  activityTitle: { color: Cinema.text, fontSize: 14, fontWeight: '700' },
  activityText: { color: Cinema.textSecondary, fontSize: 13 },
  diarySnippet: { marginTop: 6, gap: 2, flex: 1 },
  diaryRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  diaryDeleteBtn: { padding: 6, marginTop: 4 },
  diaryDeleteIcon: { fontSize: 15 },
  diaryDate: { color: Cinema.textSecondary, fontSize: 11 },
  rewatchTag: { color: Cinema.sky, fontSize: 10, fontWeight: '800' },
  diaryRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  diaryRating: { color: Cinema.blue, fontSize: 12, fontWeight: '700' },
  diaryReview: { color: '#C4D3EA', fontSize: 13, lineHeight: 18 },
  listsCard: {
    marginTop: 14,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  listChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  listChip: {
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: Cinema.background,
  },
  listChipActive: { backgroundColor: Cinema.blue, borderColor: Cinema.blue },
  listChipText: { color: Cinema.text, fontSize: 12, fontWeight: '700' },
  listChipTextActive: { color: Cinema.background },
  listsHint: { color: Cinema.textMuted, fontSize: 11 },
  sectionTitle: { color: Cinema.text, fontSize: 17, fontWeight: '800', marginTop: 22, marginBottom: 12 },
  emptyCard: {
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    padding: 16,
  },
  emptyText: { color: Cinema.textSecondary, fontSize: 13 },
});
