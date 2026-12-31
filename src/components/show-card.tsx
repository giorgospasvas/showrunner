import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Cinema } from '@/constants/theme';
import { MiniClapper } from '@/components/star-rating';
import { getNetworkName, getPoster, getRating, getYear } from '@/lib/api';
import type { TVMazeShow } from '@/lib/types';
import { useStore } from '@/lib/store';

interface ShowCardProps {
  show: TVMazeShow;
}

export function ShowCard({ show }: ShowCardProps) {
  const { getRating: getUserRating, isInWatchlist } = useStore();
  const poster = getPoster(show);
  const year = getYear(show.premiered);
  const network = getNetworkName(show);
  const rating = getRating(show);
  const userRating = getUserRating(show.id);
  const inWatchlist = isInWatchlist(show.id);

  const onPress = () => {
    router.push({ pathname: '/show/[id]', params: { id: String(show.id) } } as never);
  };

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.posterWrap}>
        {poster ? (
          <Image source={{ uri: poster }} style={styles.poster} contentFit="cover" transition={150} />
        ) : (
          <View style={[styles.poster, styles.posterFallback]}>
            <SymbolView name="tv" size={28} tintColor={Cinema.textMuted} />
          </View>
        )}
        {userRating != null && (
          <View style={styles.userRatingBadge}>
            <MiniClapper size={12} filled />
            <Text style={styles.userRatingText}>{userRating.toFixed(1)}</Text>
          </View>
        )}
        {inWatchlist && (
          <View style={styles.watchlistBadge}>
            <SymbolView name="bookmark.fill" size={10} tintColor={Cinema.background} />
          </View>
        )}
      </View>
      <Text numberOfLines={2} style={styles.title}>
        {show.name}
      </Text>
      <Text numberOfLines={1} style={styles.meta}>
        {year}
        {network ? ` • ${network}` : ''}
      </Text>
      <View style={styles.ratingRow}>
        {rating != null && (
          <>
            <MiniClapper size={13} filled />
            <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
  },
  pressed: {
    opacity: 0.75,
  },
  posterWrap: {
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  posterFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Cinema.card,
  },
  title: {
    color: Cinema.text,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
    lineHeight: 17,
    height: 34,
  },
  meta: {
    color: Cinema.textSecondary,
    fontSize: 11,
    marginTop: 2,
    height: 16,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 3,
    minHeight: 13,
  },
  ratingText: {
    color: Cinema.sky,
    fontSize: 11,
    fontWeight: '700',
  },
  userRatingBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: Cinema.blue,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  userRatingText: {
    color: Cinema.background,
    fontSize: 10,
    fontWeight: '800',
  },
  watchlistBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: Cinema.blue,
    borderRadius: 999,
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
