import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Cinema } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';

function PosterThumb({
  poster,
  name,
  onPress,
}: {
  poster: string | null;
  name: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {poster ? (
        <Image source={{ uri: poster }} style={styles.thumb} contentFit="cover" transition={150} />
      ) : (
        <View style={[styles.thumb, styles.thumbFallback]}>
          <SymbolView name="tv" size={18} tintColor={Cinema.textMuted} />
        </View>
      )}
      <Text numberOfLines={2} style={styles.thumbName}>
        {name}
      </Text>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const {
    user,
    signOut,
    friends,
    incomingRequests,
    outgoingRequests,
    searchUsers,
    sendRequest,
    respondRequest,
    removeFriend,
    refreshSocial,
    updateProfile,
  } = useAuth();
  const {
    state,
    createList,
    deleteList,
    renameList,
    removeFromWatchlist,
  } = useStore();
  const [listName, setListName] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [friendResults, setFriendResults] = useState<{ id: string; username: string }[]>([]);
  const [friendMsg, setFriendMsg] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  const [colorDraft, setColorDraft] = useState('#2F7DF6');

  const AVATAR_COLORS = ['#2F7DF6', '#5BC0FF', '#7C5CFF', '#FF5C8A', '#FFB020', '#2FD67B', '#0EA5B7', '#64779C'];

  const openEditor = useCallback(() => {
    setBioDraft(user?.bio ?? '');
    setPhotoDraft(user?.avatarUrl ?? null);
    setColorDraft(user?.avatarColor ?? '#2F7DF6');
    setEditOpen(true);
  }, [user]);

  const pickPhoto = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow access to your photos to set a profile picture.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.35,
      base64: true,
    });
    if (!res.canceled && res.assets[0]?.base64) {
      setPhotoDraft(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  }, []);

  const saveProfile = useCallback(async () => {
    const err = await updateProfile({
      bio: bioDraft.trim(),
      avatarUrl: photoDraft,
      avatarColor: colorDraft,
    });
    if (err) {
      Alert.alert('Could not save', err);
      return;
    }
    setEditOpen(false);
  }, [bioDraft, colorDraft, photoDraft, updateProfile]);

  const handleSearchFriends = useCallback(async () => {
    await refreshSocial();
    const res = await searchUsers(friendQuery);
    setFriendResults(res);
    setFriendMsg(res.length === 0 ? 'No users found with that username.' : '');
  }, [friendQuery, refreshSocial, searchUsers]);

  const handleSendRequest = useCallback(
    async (id: string, username: string) => {
      const err = await sendRequest(id);
      setFriendMsg(err ?? `Friend request sent to @${username}`);
      if (!err) setFriendResults([]);
    },
    [sendRequest]
  );

  const friendRow = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  };
  const friendNameStyle = { color: Cinema.text, fontSize: 14, fontWeight: '700' as const, flex: 1 };
  const smallBlueBtn = {
    backgroundColor: Cinema.blue,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  };
  const smallBlueBtnText = { color: Cinema.background, fontWeight: '800' as const, fontSize: 12 };
  const ghostBtn = {
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  };
  const ghostBtnText = { color: Cinema.textSecondary, fontWeight: '700' as const, fontSize: 12 };
  const pendingTag = { color: Cinema.sky, fontSize: 12, fontWeight: '700' as const };
  const [creating, setCreating] = useState(false);
  const [expandedList, setExpandedList] = useState<string | null>(null);
  const [editingList, setEditingList] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const stats = useMemo(() => {
    const showsWatched = new Set(state.diary.map((d) => d.showId)).size;
    const episodesWatched = Object.values(state.episodeProgress).reduce(
      (sum, eps) => sum + Object.values(eps).filter(Boolean).length,
      0
    );
    // Rough hours: unique rated episodes ~45min each; fallback to diary entries
    const hours = Math.round(episodesWatched * 0.75);
    const ratingVals = Object.values(state.ratings).filter((v) => v > 0);
    const avgRating =
      ratingVals.length === 0 ? null : ratingVals.reduce((a, b) => a + b, 0) / ratingVals.length;
    return { showsWatched, episodesWatched, hours, avgRating, ratedCount: ratingVals.length };
  }, [state.diary, state.episodeProgress, state.ratings]);

  const watchlistShows = useMemo(
    () =>
      // Dedupe defensively: each series appears only once in the Library
      [...new Set(state.watchlist)]
        .map((id) => state.showSnapshots[id])
        .filter(Boolean) as NonNullable<(typeof state.showSnapshots)[number]>[],
    [state]
  );

  const goShow = (id: number) => router.push({ pathname: '/show/[id]', params: { id: String(id) } } as never);
  const goFriendProfile = (userId: string) =>
    router.push({ pathname: '/friend/[id]', params: { id: userId } } as never);

  const handleCreateList = () => {
    const name = listName.trim();
    if (!name) return;
    createList(name);
    setListName('');
    setCreating(false);
  };

  const confirmDeleteList = (listId: string, name: string) => {
    Alert.alert('Delete list?', `Delete "${name}"? This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteList(listId) },
    ]);
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out?', 'Your data stays saved for this account on this device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut() },
    ]);
  };

  const saveRename = () => {
    if (!editingList) return;
    renameList(editingList, editName);
    setEditingList(null);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Library</Text>
        <Text style={styles.subheading}>Your collection, lists and progress.</Text>

        {/* Account */}
        <View style={styles.accountCard}>
          <Pressable onPress={openEditor} accessibilityLabel="Edit profile picture">
            <View
              style={[
                styles.accountAvatar,
                { backgroundColor: user?.avatarColor ?? Cinema.blue, overflow: 'hidden' },
              ]}>
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatarImage} contentFit="cover" />
              ) : user ? (
                <Text style={styles.avatarInitial}>{user.username.charAt(0).toUpperCase()}</Text>
              ) : (
                <SymbolView name="person.fill" size={18} tintColor={Cinema.text} />
              )}
            </View>
          </Pressable>
          <View style={styles.accountInfo}>
            <Text style={styles.accountName}>{user ? `@${user.username}` : 'Guest'}</Text>
            {user?.bio ? <Text style={styles.accountBio}>{user.bio}</Text> : null}
            <Text style={styles.accountHint}>
              {user?.email ? user.email : 'Signed in — your data saves to this account.'}
            </Text>
          </View>
          <View style={{ gap: 8 }}>
            <Pressable
              onPress={openEditor}
              style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}>
              <Text style={styles.signOutText}>Edit</Text>
            </Pressable>
            <Pressable
              onPress={confirmSignOut}
              style={({ pressed }) => [styles.signOutBtn, pressed && styles.pressed]}>
              <Text style={styles.signOutText}>Sign out</Text>
            </Pressable>
          </View>
        </View>

        {/* Edit profile modal */}
        <Modal
          visible={editOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setEditOpen(false)}>
          <View
            style={{
              flex: 1,
              backgroundColor: 'rgba(3,6,12,0.72)',
              justifyContent: 'flex-end',
            }}>
            <View
              style={{
                backgroundColor: Cinema.card,
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                borderTopWidth: 1,
                borderColor: Cinema.border,
                padding: 20,
                paddingBottom: 32,
              }}>
              <Text style={{ color: Cinema.text, fontSize: 18, fontWeight: '800' }}>Edit profile</Text>
              <View style={{ alignItems: 'center', marginVertical: 14 }}>
                <View
                  style={[
                    styles.bigAvatar,
                    { backgroundColor: colorDraft, overflow: 'hidden' },
                  ]}>
                  {photoDraft ? (
                    <Image source={{ uri: photoDraft }} style={styles.avatarImage} contentFit="cover" />
                  ) : (
                    <Text style={styles.bigAvatarInitial}>
                      {(user?.username ?? '?').charAt(0).toUpperCase()}
                    </Text>
                  )}
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'center', marginBottom: 8 }}>
                <Pressable onPress={pickPhoto} style={styles.saveBtn}>
                  <Text style={styles.saveBtnText}>Choose photo</Text>
                </Pressable>
                {photoDraft ? (
                  <Pressable onPress={() => setPhotoDraft(null)} style={styles.cancelBtn}>
                    <Text style={styles.cancelBtnText}>Remove photo</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.fieldLabel}>Avatar color</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                {AVATAR_COLORS.map((c) => (
                  <Pressable key={c} onPress={() => setColorDraft(c)} accessibilityLabel={`Avatar color ${c}`}>
                    <View
                      style={[
                        styles.swatch,
                        { backgroundColor: c, borderColor: colorDraft === c ? Cinema.text : 'transparent' },
                      ]}
                    />
                  </Pressable>
                ))}
              </View>
              <Text style={styles.fieldLabel}>Bio</Text>
              <TextInput
                value={bioDraft}
                onChangeText={setBioDraft}
                placeholder="Tell people about your taste in shows…"
                placeholderTextColor={Cinema.textMuted}
                style={styles.bioInput}
                multiline
                maxLength={160}
              />
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                <Pressable onPress={() => setEditOpen(false)} style={[styles.cancelBtn, { flex: 1 }]}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </Pressable>
                <Pressable onPress={saveProfile} style={[styles.saveBtn, { flex: 1 }]}>
                  <Text style={styles.saveBtnText}>Save</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>

        {/* Stats */}
        <View style={styles.statsCard}>
          <Pressable
            style={styles.statItem}
            onPress={() => router.push('/library/shows' as never)}
            accessibilityLabel="Shows watched — view list">
            <Text style={styles.statValue}>{stats.showsWatched}</Text>
            <Text style={styles.statLabel}>Shows watched</Text>
          </Pressable>
          <View style={styles.statDivider} />
          <Pressable
            style={styles.statItem}
            onPress={() => router.push('/library/episodes' as never)}
            accessibilityLabel="Episodes watched — view list">
            <Text style={styles.statValue}>{stats.episodesWatched}</Text>
            <Text style={styles.statLabel}>Episodes watched</Text>
          </Pressable>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{stats.hours}h</Text>
            <Text style={styles.statLabel}>Hours logged</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.miniStat}>
            <SymbolView name="star.fill" size={13} tintColor={Cinema.blue} />
            <Text style={styles.miniStatText}>
              {stats.avgRating != null ? `${stats.avgRating.toFixed(1)} avg · ${stats.ratedCount} rated` : 'No ratings yet'}
            </Text>
          </View>
          <View style={styles.miniStat}>
            <SymbolView name="bookmark.fill" size={13} tintColor={Cinema.sky} />
            <Text style={styles.miniStatText}>{watchlistShows.length} in watchlist</Text>
          </View>
        </View>

        {/* Watchlist */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Watchlist</Text>
          <Text style={styles.sectionCount}>{watchlistShows.length}</Text>
        </View>
        {watchlistShows.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              Your watchlist is empty. Tap “Add to Watchlist” on any show to save it here.
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {watchlistShows.map((s) => (
              <View key={s.id} style={styles.gridCell}>
                <PosterThumb poster={s.poster} name={s.name} onPress={() => goShow(s.id)} />
                <Pressable
                  onPress={() => removeFromWatchlist(s.id)}
                  hitSlop={8}
                  accessibilityLabel={`Remove ${s.name} from watchlist`}
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: 'rgba(6,10,19,0.82)',
                    borderWidth: 1,
                    borderColor: Cinema.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Text style={{ color: Cinema.sky, fontSize: 12, fontWeight: '800', lineHeight: 13 }}>
                    ✕
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Friends */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Friends</Text>
          <Text style={styles.sectionCount}>{friends.length}</Text>
        </View>
        <View style={styles.createRow}>
          <TextInput
            value={friendQuery}
            onChangeText={setFriendQuery}
            placeholder="Search by username"
            placeholderTextColor={Cinema.textMuted}
            style={styles.createInput}
            autoCapitalize="none"
            autoCorrect={false}
            onSubmitEditing={handleSearchFriends}
          />
          <Pressable onPress={handleSearchFriends} style={styles.createBtn}>
            <Text style={styles.createBtnText}>Search</Text>
          </Pressable>
        </View>
        {friendMsg ? (
          <Text style={{ color: Cinema.textSecondary, fontSize: 12, marginBottom: 8 }}>{friendMsg}</Text>
        ) : null}

        {friendResults.map((u) => {
          const isFriend = friends.some((f) => f.id === u.id);
          const isPending =
            outgoingRequests.some((r) => r.userId === u.id) ||
            incomingRequests.some((r) => r.userId === u.id);
          return (
            <View key={u.id} style={friendRow}>
              <Pressable onPress={() => goFriendProfile(u.id)} hitSlop={6}>
                <Text style={friendNameStyle}>@{u.username}</Text>
              </Pressable>
              {isFriend ? (
                <Text style={pendingTag}>Friends ✓</Text>
              ) : isPending ? (
                <Text style={pendingTag}>Pending</Text>
              ) : (
                <Pressable onPress={() => handleSendRequest(u.id, u.username)} style={smallBlueBtn}>
                  <Text style={smallBlueBtnText}>Add friend</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        {incomingRequests.map((r) => (
          <View key={r.id} style={friendRow}>
            <Pressable
              onPress={() => goFriendProfile(r.userId)}
              hitSlop={6}
              style={{ flexShrink: 1 }}>
              <Text style={friendNameStyle}>@{r.username} wants to be friends</Text>
            </Pressable>
            <Pressable onPress={() => respondRequest(r.id, true)} style={smallBlueBtn}>
              <Text style={smallBlueBtnText}>Accept</Text>
            </Pressable>
            <Pressable onPress={() => respondRequest(r.id, false)} style={ghostBtn}>
              <Text style={ghostBtnText}>Decline</Text>
            </Pressable>
          </View>
        ))}

        {outgoingRequests.length > 0 && (
          <Text style={{ color: Cinema.textMuted, fontSize: 12, marginBottom: 8 }}>
            Requests sent: {outgoingRequests.map((r) => `@${r.username}`).join(', ')}
          </Text>
        )}

        {friends.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              No friends yet. Search for someone by their username above to add them.
            </Text>
          </View>
        ) : (
          friends.map((f) => (
            <View key={f.id} style={friendRow}>
              <Pressable onPress={() => goFriendProfile(f.id)} hitSlop={6}>
                <Text style={friendNameStyle}>@{f.username}</Text>
              </Pressable>
              <Pressable onPress={() => removeFriend(f.id)} hitSlop={8}>
                <Text style={{ color: Cinema.sky, fontSize: 13, fontWeight: '700' }}>Remove</Text>
              </Pressable>
            </View>
          ))
        )}

        {/* Custom lists */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Your lists</Text>
          <Pressable onPress={() => setCreating((v) => !v)} style={styles.newListBtn}>
            <SymbolView name="plus" size={13} tintColor={Cinema.background} />
            <Text style={styles.newListText}>New list</Text>
          </Pressable>
        </View>

        {creating && (
          <View style={styles.createRow}>
            <TextInput
              value={listName}
              onChangeText={setListName}
              placeholder="List name e.g. All-time favorites"
              placeholderTextColor={Cinema.textMuted}
              style={styles.createInput}
              autoFocus
              onSubmitEditing={handleCreateList}
            />
            <Pressable onPress={handleCreateList} style={styles.createBtn}>
              <Text style={styles.createBtnText}>Create</Text>
            </Pressable>
          </View>
        )}

        {state.customLists.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              No custom lists yet. Create one, then add shows to it from a show page.
            </Text>
          </View>
        ) : (
          <View style={styles.listsWrap}>
            {state.customLists.map((list) => {
              const isOpen = expandedList === list.id;
              const posters = list.showIds
                .map((id) => list.showsSnapshot?.[id] ?? state.showSnapshots[id])
                .filter(Boolean)
                .slice(0, 4);
              return (
                <View key={list.id} style={styles.listCard}>
                  <Pressable
                    onPress={() => setExpandedList(isOpen ? null : list.id)}
                    style={styles.listHeader}>
                    <View style={styles.listHeaderLeft}>
                      <Text style={styles.listName}>{list.name}</Text>
                      <Text style={styles.listMeta}>
                        {list.showIds.length} {list.showIds.length === 1 ? 'show' : 'shows'}
                      </Text>
                    </View>
                    <SymbolView
                      name={isOpen ? 'chevron.up' : 'chevron.down'}
                      size={15}
                      tintColor={Cinema.textSecondary}
                    />
                  </Pressable>

                  {posters.length > 0 && (
                    <View style={styles.listPosterRow}>
                      {posters.map((p, i) => (
                        <Image
                          key={`${list.id}-${i}`}
                          source={p?.poster ? { uri: p.poster } : undefined}
                          style={styles.listPoster}
                          contentFit="cover"
                          transition={120}
                        />
                      ))}
                    </View>
                  )}

                  {isOpen && (
                    <View style={styles.listExpanded}>
                      {list.showIds.length === 0 ? (
                        <Text style={styles.emptyText}>
                          No shows yet. Open a show and add it to this list.
                        </Text>
                      ) : (
                        <View style={styles.grid}>
                          {list.showIds.map((sid) => {
                            const snap = list.showsSnapshot?.[sid] ?? state.showSnapshots[sid];
                            if (!snap) return null;
                            return (
                              <View key={sid} style={styles.gridCell}>
                                <PosterThumb
                                  poster={snap.poster ?? null}
                                  name={snap.name}
                                  onPress={() => goShow(sid)}
                                />
                              </View>
                            );
                          })}
                        </View>
                      )}
                      <View style={styles.listActions}>
                        <Pressable
                          onPress={() => {
                            setEditingList(list.id);
                            setEditName(list.name);
                          }}
                          style={styles.actionBtn}>
                          <SymbolView name="pencil" size={13} tintColor={Cinema.text} />
                          <Text style={styles.actionText}>Rename</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => confirmDeleteList(list.id, list.name)}
                          style={styles.actionBtn}>
                          <SymbolView name="trash" size={13} tintColor="#FF6B6B" />
                          <Text style={[styles.actionText, { color: '#FF6B6B' }]}>Delete</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.hint}>Tip: add/remove shows via a show page → “Add to list”.</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.footerNote}>
          Data is stored locally on this device. Hours estimate assumes ~45 min per episode.
        </Text>
      </ScrollView>

      {/* Rename modal */}
      <Modal visible={editingList !== null} transparent animationType="fade" onRequestClose={() => setEditingList(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Rename list</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="List name"
              placeholderTextColor={Cinema.textMuted}
              style={styles.modalInput}
              autoFocus
              onSubmitEditing={saveRename}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditingList(null)} style={styles.modalCancel}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveRename} style={styles.modalSave}>
                <Text style={styles.modalSaveText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Cinema.background },
  content: { padding: 16, paddingBottom: 32 },
  heading: { color: Cinema.text, fontSize: 24, fontWeight: '800' },
  subheading: { color: Cinema.textSecondary, fontSize: 13, marginTop: 2, marginBottom: 16 },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  accountAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Cinema.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarInitial: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  accountBio: { color: Cinema.text, fontSize: 12, marginTop: 1 },
  bigAvatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigAvatarInitial: { color: '#FFFFFF', fontSize: 34, fontWeight: '800' },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2 },
  fieldLabel: { color: Cinema.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 8 },
  bioInput: {
    backgroundColor: Cinema.cardAlt,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    color: Cinema.text,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 56,
    textAlignVertical: 'top',
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
  },
  cancelBtnText: { color: Cinema.textSecondary, fontWeight: '700', fontSize: 14 },
  saveBtn: {
    backgroundColor: Cinema.blue,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
  },
  saveBtnText: { color: Cinema.background, fontWeight: '800', fontSize: 14 },
  accountInfo: { flex: 1, marginLeft: 12 },
  accountName: { color: Cinema.text, fontSize: 16, fontWeight: '800' },
  accountHint: { color: Cinema.textSecondary, fontSize: 12, marginTop: 1 },
  signOutBtn: {
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  signOutText: { color: Cinema.sky, fontSize: 13, fontWeight: '700' },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 8,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { color: Cinema.text, fontSize: 22, fontWeight: '800' },
  statLabel: { color: Cinema.textSecondary, fontSize: 11, textAlign: 'center' },
  statDivider: { width: 1, backgroundColor: Cinema.border, marginVertical: 4 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  miniStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  miniStatText: { color: Cinema.text, fontSize: 12, fontWeight: '600' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: { color: Cinema.text, fontSize: 16, fontWeight: '700' },
  sectionCount: {
    color: Cinema.background,
    backgroundColor: Cinema.blue,
    fontSize: 11,
    fontWeight: '800',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  emptyBox: {
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    padding: 14,
  },
  emptyText: { color: Cinema.textSecondary, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridCell: { width: '30%' },
  thumb: { width: '100%', aspectRatio: 2 / 3, borderRadius: 10, backgroundColor: Cinema.card },
  thumbFallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Cinema.border },
  thumbName: { color: Cinema.text, fontSize: 11, fontWeight: '600', marginTop: 5, lineHeight: 14 },
  pressed: { opacity: 0.75 },
  newListBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
    backgroundColor: Cinema.blue,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  newListText: { color: Cinema.background, fontWeight: '800', fontSize: 12 },
  createRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  createInput: {
    flex: 1,
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 10,
    color: Cinema.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  createBtn: {
    backgroundColor: Cinema.blue,
    borderRadius: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnText: { color: Cinema.background, fontWeight: '800', fontSize: 13 },
  listsWrap: { gap: 12 },
  listCard: {
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  listHeaderLeft: { gap: 1 },
  listName: { color: Cinema.text, fontSize: 15, fontWeight: '700' },
  listMeta: { color: Cinema.textSecondary, fontSize: 12 },
  listPosterRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingBottom: 12 },
  listPoster: { width: 44, height: 66, borderRadius: 6, backgroundColor: Cinema.background },
  listExpanded: { borderTopWidth: 1, borderTopColor: Cinema.border, padding: 14, gap: 12 },
  listActions: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Cinema.background,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  actionText: { color: Cinema.text, fontSize: 12, fontWeight: '700' },
  hint: { color: Cinema.textMuted, fontSize: 11 },
  footerNote: { color: Cinema.textMuted, fontSize: 11, marginTop: 20, textAlign: 'center' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 16,
    padding: 18,
  },
  modalTitle: { color: Cinema.text, fontSize: 16, fontWeight: '700', marginBottom: 12 },
  modalInput: {
    backgroundColor: Cinema.background,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 10,
    color: Cinema.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  modalCancel: { paddingHorizontal: 14, paddingVertical: 9 },
  modalCancelText: { color: Cinema.textSecondary, fontWeight: '700' },
  modalSave: { backgroundColor: Cinema.blue, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 9 },
  modalSaveText: { color: Cinema.background, fontWeight: '800' },
});
