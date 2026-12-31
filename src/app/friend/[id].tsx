import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniClapper } from '@/components/star-rating';
import { Cinema } from '@/constants/theme';
import { useAuth, type FriendProfileData } from '@/lib/auth';

export default function FriendProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { getFriendProfile } = useAuth();
  const [profile, setProfile] = useState<FriendProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const data = id ? await getFriendProfile(id) : null;
      if (!cancelled) {
        setProfile(data);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getFriendProfile, id]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const data = id ? await getFriendProfile(id) : null;
    setProfile(data);
    setRefreshing(false);
    setLoading(false);
  }, [getFriendProfile, id]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Go back">
          <SymbolView name="chevron.left" size={20} tintColor={Cinema.text} />
        </Pressable>
        <Text style={styles.title}>Profile</Text>
        <View style={styles.headerSpacer} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Cinema.blue} />
          <Text style={styles.loadingText}>Loading profile…</Text>
        </View>
      ) : !profile ? (
        <View style={styles.center}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyText}>Profile not found.</Text>
          <Text style={styles.emptySub}>This user may have removed their account.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: 24 + insets.bottom }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Cinema.blue}
              colors={[Cinema.blue]}
            />
          }
          showsVerticalScrollIndicator={false}>
          <View style={styles.profileHead}>
            <View
              style={[styles.bigAvatar, { backgroundColor: profile.avatarColor ?? Cinema.blue }]}>
              {profile.avatarUrl ? (
                <Image
                  source={{ uri: profile.avatarUrl }}
                  style={styles.bigAvatarImage}
                  contentFit="cover"
                />
              ) : (
                <Text style={styles.bigAvatarInitial}>
                  {profile.username.slice(0, 1).toUpperCase()}
                </Text>
              )}
            </View>
            <Text style={styles.username}>@{profile.username}</Text>
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile.showsWatched}</Text>
              <Text style={styles.statLabel}>Shows watched</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile.episodesWatched}</Text>
              <Text style={styles.statLabel}>Episodes watched</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile.ratedCount}</Text>
              <Text style={styles.statLabel}>Rated</Text>
            </View>
          </View>
          {profile.avgRating != null && (
            <View style={styles.avgRow}>
              <MiniClapper size={14} filled />
              <Text style={styles.avgText}>{profile.avgRating.toFixed(1)} average rating</Text>
            </View>
          )}

          <Text style={styles.sectionTitle}>Recent activity</Text>
          {profile.recent.length === 0 ? (
            <Text style={styles.emptySub}>No recent activity yet.</Text>
          ) : (
            profile.recent.map((d, i) => (
              <Pressable
                key={`${d.showId}-${d.watchedDate}-${i}`}
                style={styles.rowCard}
                onPress={() =>
                  router.push({ pathname: '/show/[id]', params: { id: String(d.showId) } } as never)
                }
                accessibilityLabel={`Open ${d.showName}`}>
                {d.poster ? (
                  <Image source={{ uri: d.poster }} style={styles.poster} contentFit="cover" />
                ) : (
                  <View style={[styles.poster, styles.posterFallback]}>
                    <Text style={styles.posterInitial}>{d.showName.slice(0, 1).toUpperCase()}</Text>
                  </View>
                )}
                <View style={styles.rowInfo}>
                  <Text style={styles.showName} numberOfLines={1}>
                    {d.showName}
                  </Text>
                  <View style={styles.metaRow}>
                    <Text style={styles.meta}>{d.watchedDate}</Text>
                    {d.rating != null && (
                      <>
                        <Text style={styles.meta}>·</Text>
                        <MiniClapper size={12} filled />
                        <Text style={styles.meta}>{d.rating.toFixed(1)}/10</Text>
                      </>
                    )}
                  </View>
                  {!!d.review && (
                    <Text style={styles.review} numberOfLines={2}>
                      {d.review}
                    </Text>
                  )}
                </View>
              </Pressable>
            ))
          )}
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
  headerSpacer: { width: 20 },
  title: { color: Cinema.text, fontSize: 20, fontWeight: '800', flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 8 },
  loadingText: { color: Cinema.textSecondary, fontSize: 13, marginTop: 8 },
  emptyIcon: { fontSize: 40 },
  emptyText: { color: Cinema.text, fontSize: 16, fontWeight: '700' },
  emptySub: { color: Cinema.textSecondary, fontSize: 13, textAlign: 'center' },
  content: { paddingHorizontal: 16, gap: 14 },
  profileHead: { alignItems: 'center', gap: 8, paddingTop: 8 },
  bigAvatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bigAvatarImage: { width: 84, height: 84 },
  bigAvatarInitial: { color: '#FFFFFF', fontSize: 34, fontWeight: '800' },
  username: { color: Cinema.text, fontSize: 20, fontWeight: '800' },
  bio: { color: Cinema.textSecondary, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    paddingVertical: 12,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1, height: 32, backgroundColor: Cinema.border },
  statValue: { color: Cinema.text, fontSize: 17, fontWeight: '800' },
  statLabel: { color: Cinema.textMuted, fontSize: 11 },
  avgRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  avgText: { color: Cinema.textSecondary, fontSize: 13, fontWeight: '600' },
  sectionTitle: { color: Cinema.text, fontSize: 16, fontWeight: '800', marginTop: 4 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    padding: 10,
  },
  poster: { width: 40, height: 58, borderRadius: 8, backgroundColor: Cinema.cardAlt },
  posterFallback: { alignItems: 'center', justifyContent: 'center' },
  posterInitial: { color: Cinema.textSecondary, fontSize: 18, fontWeight: '800' },
  rowInfo: { flex: 1, gap: 3 },
  showName: { color: Cinema.text, fontSize: 15, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' },
  meta: { color: Cinema.textSecondary, fontSize: 12 },
  review: { color: Cinema.textSecondary, fontSize: 12 },
});
