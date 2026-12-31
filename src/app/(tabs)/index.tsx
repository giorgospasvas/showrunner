import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClapperLogo } from '@/components/clapper-logo';
import { ShowCard } from '@/components/show-card';
import { Cinema } from '@/constants/theme';
import { SHOW_GENRES, getPopularShows, getShowsByGenre, searchShows } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { TVMazeShow } from '@/lib/types';

export default function DiscoverScreen() {
  const { cacheShow } = useStore();
  const [query, setQuery] = useState('');
  const [shows, setShows] = useState<TVMazeShow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [genre, setGenre] = useState<string>('All');
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);

  const loadCategory = useCallback(
    async (g: string) => {
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      setSearched(false);
      try {
        const data = g === 'All' ? await getPopularShows() : await getShowsByGenre(g);
        if (requestId.current !== id) return;
        setShows(data);
        data.forEach((s) => cacheShow(s));
      } catch {
        if (requestId.current !== id) return;
        setError('Could not load shows. Check your connection and try again.');
      } finally {
        if (requestId.current === id) setLoading(false);
      }
    },
    [cacheShow]
  );

  const loadPopular = useCallback(() => loadCategory(genre), [genre, loadCategory]);

  useEffect(() => {
    // Initial fetch on mount (syncs state with the TVMaze API)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCategory('All');
  }, [loadCategory]);

  const runSearch = useCallback(
    async (q: string) => {
      const id = ++requestId.current;
      if (!q.trim()) {
        // fall back to popular
        loadPopular();
        return;
      }
      setLoading(true);
      setError(null);
      setSearched(true);
      try {
        const data = await searchShows(q);
        if (requestId.current !== id) return;
        setShows(data);
        data.forEach((s) => cacheShow(s));
      } catch {
        if (requestId.current !== id) return;
        setError('Search failed. Check your connection and try again.');
      } finally {
        if (requestId.current === id) setLoading(false);
      }
    },
    [cacheShow, loadPopular]
  );

  const onQueryChange = (text: string) => {
    setQuery(text);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => runSearch(text), 450);
  };

  const clearSearch = () => {
    setQuery('');
    if (debounce.current) clearTimeout(debounce.current);
    loadPopular();
  };

  const selectGenre = (g: string) => {
    setGenre(g);
    setQuery('');
    if (debounce.current) clearTimeout(debounce.current);
    loadCategory(g);
  };

  // Categories + section title live in the grid's scrollable header, so they
  // slide away (get overlapped by the series) while you scroll the grid.
  const listHeader = (
    <>
      <View style={styles.chipsWrap}>
        {SHOW_GENRES.map((g) => {
          const active = genre === g && !searched;
          return (
            <Pressable
              key={g}
              onPress={() => selectGenre(g)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Category ${g}`}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {g === 'Science-Fiction' ? 'Sci-Fi' : g}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>
          {searched
            ? `Results for “${query.trim()}”`
            : genre === 'All'
              ? 'Popular right now'
              : genre}
        </Text>
        {searched && !loading && (
          <Pressable onPress={clearSearch}>
            <Text style={styles.showPopular}>Show popular</Text>
          </Pressable>
        )}
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.logoRow}>
          <ClapperLogo size={40} />
          <Text style={styles.brand}>SHOWRUNNER</Text>
        </View>
        <Text style={styles.subtitle}>Track every series you watch.</Text>

        <View style={styles.searchBar}>
          <SymbolView name="magnifyingglass" size={17} tintColor={Cinema.textMuted} />
          <TextInput
            value={query}
            onChangeText={onQueryChange}
            onSubmitEditing={() => runSearch(query)}
            placeholder="Search TV series…"
            placeholderTextColor={Cinema.textMuted}
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query.length > 0 && (
            <Pressable onPress={clearSearch} hitSlop={8}>
              <SymbolView name="xmark.circle.fill" size={18} tintColor={Cinema.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {loading ? (
        <>
          {listHeader}
          <View style={styles.center}>
            <ActivityIndicator size="large" color={Cinema.blue} />
            <Text style={styles.loadingText}>{searched ? 'Searching…' : 'Loading shows…'}</Text>
          </View>
        </>
      ) : error ? (
        <>
          {listHeader}
          <View style={styles.center}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => (searched ? runSearch(query) : loadPopular())} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        </>
      ) : shows.length === 0 ? (
        <>
          {listHeader}
          <View style={styles.center}>
            <SymbolView name="tv" size={40} tintColor={Cinema.textMuted} />
            <Text style={styles.emptyText}>No shows found.</Text>
            <Text style={styles.emptySub}>Try a different search term.</Text>
          </View>
        </>
      ) : (
        <FlatList
          data={shows}
          keyExtractor={(item) => String(item.id)}
          numColumns={3}
          ListHeaderComponent={listHeader}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <View style={styles.cell}>
              <ShowCard show={item} />
            </View>
          )}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Cinema.background },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  brand: { color: Cinema.text, fontSize: 17, fontWeight: '800', letterSpacing: 1.2, marginLeft: 4 },
  subtitle: { color: Cinema.textSecondary, fontSize: 13, marginTop: 4 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    marginTop: 14,
  },
  searchInput: { flex: 1, color: Cinema.text, fontSize: 15 },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  chip: {
    borderWidth: 1,
    borderColor: Cinema.border,
    backgroundColor: Cinema.cardAlt,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexShrink: 0,
  },
  chipActive: { backgroundColor: Cinema.blue, borderColor: Cinema.blue },
  chipText: { color: Cinema.text, fontSize: 14, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  sectionTitle: { color: Cinema.text, fontSize: 15, fontWeight: '700' },
  showPopular: { color: Cinema.blue, fontSize: 13, fontWeight: '700' },
  grid: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  row: { gap: 12 },
  cell: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  loadingText: { color: Cinema.textSecondary, fontSize: 13, marginTop: 6 },
  errorText: { color: Cinema.textSecondary, fontSize: 14, textAlign: 'center' },
  retryBtn: {
    marginTop: 10,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  retryText: { color: Cinema.blue, fontWeight: '700' },
  emptyText: { color: Cinema.text, fontSize: 15, fontWeight: '700', marginTop: 10 },
  emptySub: { color: Cinema.textSecondary, fontSize: 13 },
});
