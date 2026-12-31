import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Cinema } from '@/constants/theme';
import { MiniClapper } from '@/components/star-rating';
import { useStore } from '@/lib/store';
import type { DiaryEntry } from '@/lib/types';

function formatDate(iso: string) {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function Stars({ rating }: { rating: number }) {
  return (
    <View style={styles.stars}>
      <MiniClapper size={15} filled />
      <Text style={styles.ratingNum}>{rating.toFixed(1)}/10</Text>
    </View>
  );
}

type RatingFilter = 'all' | 'rated' | 'high' | 'mid' | 'unrated';
type SortBy = 'newest' | 'oldest' | 'rating-desc' | 'rating-asc' | 'title';

const RATING_FILTERS: { key: RatingFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'rated', label: 'Rated' },
  { key: 'high', label: '8+' },
  { key: 'mid', label: '5+' },
  { key: 'unrated', label: 'Unrated' },
];

const SORTS: { key: SortBy; label: string }[] = [
  { key: 'newest', label: 'Newest' },
  { key: 'oldest', label: 'Oldest' },
  { key: 'rating-desc', label: 'Top rated' },
  { key: 'rating-asc', label: 'Lowest rated' },
  { key: 'title', label: 'Title A–Z' },
];

export default function DiaryScreen() {
  const { state, deleteDiaryEntry } = useStore();

  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('newest');

  const totalCount = state.diary.length;

  const entries = useMemo(() => {
    const isRated = (e: DiaryEntry) => e.rating != null && e.rating > 0;
    const byDateDesc = (a: DiaryEntry, b: DiaryEntry) => {
      const d = b.watchedDate.localeCompare(a.watchedDate);
      return d !== 0 ? d : b.createdAt - a.createdAt;
    };
    let list = state.diary.filter((e) => {
      switch (ratingFilter) {
        case 'rated':
          return isRated(e);
        case 'high':
          return isRated(e) && (e.rating as number) >= 8;
        case 'mid':
          return isRated(e) && (e.rating as number) >= 5;
        case 'unrated':
          return !isRated(e);
        default:
          return true;
      }
    });
    switch (sortBy) {
      case 'oldest':
        list = [...list].sort((a, b) => -byDateDesc(a, b));
        break;
      case 'rating-desc':
      case 'rating-asc': {
        const dir = sortBy === 'rating-desc' ? -1 : 1;
        list = [...list].sort((a, b) => {
          const ra = isRated(a) ? (a.rating as number) : null;
          const rb = isRated(b) ? (b.rating as number) : null;
          if (ra == null && rb == null) return byDateDesc(a, b);
          if (ra == null) return 1; // unrated always last
          if (rb == null) return -1;
          const d = (ra - rb) * dir;
          return d !== 0 ? d : byDateDesc(a, b);
        });
        break;
      }
      case 'title':
        list = [...list].sort((a, b) => a.showName.localeCompare(b.showName) || byDateDesc(a, b));
        break;
      default:
        list = [...list].sort(byDateDesc);
    }
    return list;
  }, [state.diary, ratingFilter, sortBy]);

  const onDelete = (entry: DiaryEntry) => {
    Alert.alert('Delete entry?', `Remove "${entry.showName}" from your diary?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteDiaryEntry(entry.id),
      },
    ]);
  };

  const renderItem = ({ item }: { item: DiaryEntry }) => (
    <View style={styles.card}>
      <Pressable
        onPress={() => router.push({ pathname: '/show/[id]', params: { id: String(item.showId) } } as never)}
        style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}>
        {item.poster ? (
          <Image source={{ uri: item.poster }} style={styles.poster} contentFit="cover" transition={150} />
        ) : (
          <View style={[styles.poster, styles.posterFallback]}>
            <SymbolView name="tv" size={20} tintColor={Cinema.textMuted} />
          </View>
        )}
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text numberOfLines={1} style={styles.showName}>
              {item.showName}
            </Text>
            {item.rewatch && (
              <View style={styles.rewatchBadge}>
                <Text style={styles.rewatchIcon}>🔁</Text>
                <Text style={styles.rewatchText}>REWATCH</Text>
              </View>
            )}
          </View>
          <Text style={styles.date}>{formatDate(item.watchedDate)}</Text>
          {item.rating != null && <Stars rating={item.rating} />}
          {item.review ? (
            <Text numberOfLines={3} style={styles.review}>
              {item.review}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        onPress={() => onDelete(item)}
        hitSlop={10}
        style={styles.deleteBtn}
        accessibilityLabel={`Delete ${item.showName} from diary`}>
        <Text style={styles.deleteIcon}>🗑️</Text>
      </Pressable>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.heading}>Diary</Text>
        <Text style={styles.subheading}>
          {totalCount === 0
            ? 'Your activity will appear here.'
            : entries.length === totalCount
              ? `${totalCount} ${totalCount === 1 ? 'entry' : 'entries'} logged`
              : `Showing ${entries.length} of ${totalCount} ${totalCount === 1 ? 'entry' : 'entries'}`}
        </Text>
      </View>

      {totalCount === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <SymbolView name="book.closed" size={30} tintColor={Cinema.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>Nothing logged yet</Text>
          <Text style={styles.emptySub}>
            Open a show and tap “Log / Review” to add it to your diary.
          </Text>
          <Pressable
            onPress={() => router.push('/(tabs)' as never)}
            style={styles.emptyBtn}>
            <Text style={styles.emptyBtnText}>Browse shows</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.filterBlock}>
            <View style={styles.filterRow}>
              <Text style={styles.filterLabel}>Filter</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}>
                {RATING_FILTERS.map((f) => {
                  const active = ratingFilter === f.key;
                  return (
                    <Pressable
                      key={f.key}
                      onPress={() => setRatingFilter(f.key)}
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Filter: ${f.label}`}
                      style={[styles.chip, active && styles.chipActive]}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {f.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
            <View style={styles.filterRow}>
              <Text style={styles.filterLabel}>Sort</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}>
                {SORTS.map((s) => {
                  const active = sortBy === s.key;
                  return (
                    <Pressable
                      key={s.key}
                      onPress={() => setSortBy(s.key)}
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Sort by: ${s.label}`}
                      style={[styles.chip, active && styles.chipActive]}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {s.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          {entries.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>No entries match</Text>
              <Text style={styles.emptySub}>Try a different rating filter.</Text>
              <Pressable
                onPress={() => {
                  setRatingFilter('all');
                  setSortBy('newest');
                }}
                style={styles.emptyBtn}>
                <Text style={styles.emptyBtnText}>Clear filters</Text>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={entries}
              keyExtractor={(item) => item.id}
              renderItem={renderItem}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
            />
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Cinema.background },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  heading: { color: Cinema.text, fontSize: 24, fontWeight: '800' },
  subheading: { color: Cinema.textSecondary, fontSize: 13, marginTop: 2 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    padding: 12,
  },
  cardMain: { flexDirection: 'row', gap: 12, flex: 1 },
  pressed: { opacity: 0.8 },
  poster: { width: 54, height: 81, borderRadius: 8, backgroundColor: Cinema.background },
  posterFallback: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  showName: { color: Cinema.text, fontSize: 15, fontWeight: '700', flexShrink: 1 },
  date: { color: Cinema.textSecondary, fontSize: 12 },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  ratingNum: { color: Cinema.blue, fontSize: 12, fontWeight: '700', marginLeft: 4 },
  review: { color: '#C4D3EA', fontSize: 13, lineHeight: 18, marginTop: 2 },
  rewatchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Cinema.sky,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  rewatchText: { color: Cinema.background, fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  deleteBtn: { padding: 6, alignSelf: 'flex-start' },
  deleteIcon: { fontSize: 16 },
  rewatchIcon: { fontSize: 10 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 8 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { color: Cinema.text, fontSize: 17, fontWeight: '700' },
  emptySub: { color: Cinema.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  emptyBtn: {
    marginTop: 12,
    backgroundColor: Cinema.blue,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  emptyBtnText: { color: Cinema.background, fontWeight: '800', fontSize: 13 },
  filterBlock: { gap: 8, paddingBottom: 10 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  filterLabel: { color: Cinema.textMuted, fontSize: 12, fontWeight: '700', width: 38 },
  chipRow: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  chip: {
    borderWidth: 1,
    borderColor: Cinema.border,
    backgroundColor: Cinema.cardAlt,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: Cinema.blue, borderColor: Cinema.blue },
  chipText: { color: Cinema.text, fontSize: 13, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
});
