import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { isSupabaseConfigured, supabase } from './supabase';

/**
 * Unified auth over two backends:
 * - Cloud: Supabase Auth (when EXPO_PUBLIC_SUPABASE_* keys are set in .env)
 * - Local fallback: on-device accounts in AsyncStorage (no keys configured)
 * The store checks `cloud` to decide whether to sync rows to Supabase.
 */
export interface User {
  id: string;
  username: string;
  email: string;
  bio?: string;
  avatarUrl?: string | null;
  avatarColor?: string;
}

/** True when signed-in users should sync to Supabase. */
export const isCloudAuth = isSupabaseConfigured;

export interface FriendInfo {
  id: string;
  username: string;
}

export interface FriendRequestInfo {
  id: string;
  userId: string;
  username: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
}

export interface FriendDiaryItem {
  showId: number;
  showName: string;
  poster: string | null;
  watchedDate: string;
  rating: number | null;
  review: string;
}

export interface FriendProfileData {
  id: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  avatarColor: string | null;
  ratedCount: number;
  avgRating: number | null;
  showsWatched: number;
  episodesWatched: number;
  recent: FriendDiaryItem[];
}

interface LocalFriendship {
  requester: string;
  addressee: string;
  status: 'pending' | 'accepted';
}

interface AuthContextValue {
  user: User | null;
  hydrated: boolean;
  cloud: boolean;
  signUp: (username: string, email: string, password: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  updateProfile: (patch: {
    bio?: string;
    avatarUrl?: string | null;
    avatarColor?: string;
  }) => Promise<string | null>;
  // Friends (by username)
  friends: FriendInfo[];
  incomingRequests: FriendRequestInfo[];
  outgoingRequests: FriendRequestInfo[];
  searchUsers: (query: string) => Promise<FriendInfo[]>;
  sendRequest: (userId: string) => Promise<string | null>;
  respondRequest: (requestId: string, accept: boolean) => Promise<void>;
  removeFriend: (userId: string) => Promise<void>;
  refreshSocial: () => Promise<void>;
  getFriendProfile: (userId: string) => Promise<FriendProfileData | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function hashPassword(password: string): string {
  // Local fallback only — lightweight obfuscation, not real security.
  const salted = `showrunner:${password}`;
  let hash = 5381;
  for (let i = 0; i < salted.length; i++) {
    hash = ((hash << 5) + hash + salted.charCodeAt(i)) | 0;
  }
  return Math.abs(hash).toString(36);
}

// ---------- Local fallback storage ----------
interface LocalAccount extends User {
  passwordHash: string;
}
const ACCOUNTS_KEY = 'showrunner-accounts-v1';
const SESSION_KEY = 'showrunner-session-v1';
const FRIENDSHIPS_KEY = 'showrunner-friendships-v1';

// ---------- Provider ----------
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (!supabase) {
      let cancelled = false;
      (async () => {
        try {
          const [raw, sessionId] = await Promise.all([
            AsyncStorage.getItem(ACCOUNTS_KEY),
            AsyncStorage.getItem(SESSION_KEY),
          ]);
          if (cancelled) return;
          if (raw && sessionId) {
            const accounts = JSON.parse(raw) as LocalAccount[];
            const found = accounts.find((a) => a.id === sessionId);
            if (found) setUser({
              id: found.id,
              username: found.username,
              email: found.email,
              bio: found.bio,
              avatarUrl: found.avatarUrl ?? null,
              avatarColor: found.avatarColor,
            });
          }
        } catch {
          // start signed out
        } finally {
          if (!cancelled) setHydrated(true);
        }
      })();
      return () => {
        cancelled = true;
      };
    }

    let cancelled = false;
    const resolveUser = async (
      sessionUserId: string | undefined,
      email: string,
      meta: { username?: string } | null | undefined
    ) => {
      if (!sessionUserId) {
        if (!cancelled) {
          setUser(null);
          setHydrated(true);
        }
        return;
      }
      let username: string =
        (meta?.username as string | undefined) ?? email.split('@')[0] ?? 'user';
      let avatarUrl: string | null = null;
      let avatarColor: string | undefined;
      let bio: string | undefined;
      try {
        const { data } = await supabase!
          .from('profiles')
          .select('username, avatar_url, avatar_color, bio')
          .eq('id', sessionUserId)
          .maybeSingle();
        if (data?.username) {
          username = data.username;
          avatarUrl = (data?.avatar_url as string | null) ?? null;
          avatarColor = (data?.avatar_color as string | null) ?? undefined;
          bio = (data?.bio as string | null) ?? undefined;
        }
        else {
          // First sign-in after email confirmation: create the profile row.
          await supabase!
            .from('profiles')
            .upsert({ id: sessionUserId, username, email });
        }
      } catch {
        // profiles table may not exist yet — metadata username still works
      }
      if (!cancelled) {
        setUser({ id: sessionUserId, username, email, avatarUrl, avatarColor, bio });
        setHydrated(true);
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      resolveUser(u?.id, u?.email ?? '', u?.user_metadata);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      resolveUser(u?.id, u?.email ?? '', u?.user_metadata);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const loadLocalAccounts = useCallback(async (): Promise<LocalAccount[]> => {
    try {
      const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
      return raw ? (JSON.parse(raw) as LocalAccount[]) : [];
    } catch {
      return [];
    }
  }, []);

  const signUp = useCallback(
    async (username: string, email: string, password: string): Promise<string | null> => {
      const name = username.trim();
      const mail = email.trim().toLowerCase();
      if (name.length < 3) return 'Username must be at least 3 characters.';
      if (!mail.includes('@')) return 'Enter a valid email address.';
      if (password.length < 4) return 'Password must be at least 4 characters.';

      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: { data: { username: name } },
        });
        if (error) return error.message;
        if (data.user && data.session) {
          await supabase
            .from('profiles')
            .upsert({ id: data.user.id, username: name, email: mail });
          setUser({ id: data.user.id, username: name, email: mail });
          return null;
        }
        return 'Account created — check your email to confirm, then sign in.';
      }

      const accounts = await loadLocalAccounts();
      if (accounts.some((a) => a.email === mail)) return 'An account with that email exists.';
      if (accounts.some((a) => a.username.toLowerCase() === name.toLowerCase()))
        return 'That username is already taken.';
      const newUser: LocalAccount = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        username: name,
        email: mail,
        passwordHash: hashPassword(password),
      };
      await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, newUser]));
      await AsyncStorage.setItem(SESSION_KEY, newUser.id);
      setUser({ id: newUser.id, username: name, email: mail });
      return null;
    },
    [loadLocalAccounts]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<string | null> => {
      const mail = email.trim().toLowerCase();

      if (supabase) {
        const { data, error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) return error.message;
        const u = data.user;
        if (u) {
          // onAuthStateChange will set the user; set immediately too for snappy UX.
          setUser({
            id: u.id,
            username: (u.user_metadata?.username as string) ?? mail.split('@')[0],
            email: mail,
          });
        }
        return null;
      }

      const accounts = await loadLocalAccounts();
      const found = accounts.find((a) => a.email === mail);
      if (!found) return 'No account with that email.';
      if (found.passwordHash !== hashPassword(password)) return 'Incorrect password.';
      await AsyncStorage.setItem(SESSION_KEY, found.id);
      setUser({
              id: found.id,
              username: found.username,
              email: found.email,
              bio: found.bio,
              avatarUrl: found.avatarUrl ?? null,
              avatarColor: found.avatarColor,
            });
      return null;
    },
    [loadLocalAccounts]
  );

  const signOut = useCallback(async () => {
    setUser(null);
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    } else {
      await AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
    }
  }, []);

  // ---------- Friends (by username) ----------
  const [friends, setFriends] = useState<FriendInfo[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestInfo[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestInfo[]>([]);

  const refreshSocial = useCallback(async () => {
    const uid = user?.id;
    if (!uid) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      return;
    }
    try {
      let rels: LocalFriendship[] = [];
      if (supabase) {
        const { data, error } = await supabase
          .from('friendships')
          .select('requester, addressee, status')
          .or(`requester.eq.${uid},addressee.eq.${uid}`);
        if (error || !data) return;
        rels = data as LocalFriendship[];
      } else {
        const raw = await AsyncStorage.getItem(FRIENDSHIPS_KEY);
        const all = raw ? (JSON.parse(raw) as LocalFriendship[]) : [];
        rels = all.filter((r) => r.requester === uid || r.addressee === uid);
      }

      const otherIds = [...new Set(rels.map((r) => (r.requester === uid ? r.addressee : r.requester)))];
      const names = new Map<string, string>();
      if (supabase && otherIds.length > 0) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, username')
          .in('id', otherIds);
        for (const p of profs ?? []) names.set(String(p.id), String(p.username ?? 'user'));
      } else if (!supabase && otherIds.length > 0) {
        const rawAcc = await AsyncStorage.getItem(ACCOUNTS_KEY);
        const accounts = rawAcc ? (JSON.parse(rawAcc) as LocalAccount[]) : [];
        for (const id of otherIds) {
          const found = accounts.find((a) => a.id === id);
          if (found) names.set(id, found.username);
        }
      }

      const fr: FriendInfo[] = [];
      const inc: FriendRequestInfo[] = [];
      const out: FriendRequestInfo[] = [];
      for (const r of rels) {
        const incoming = r.addressee === uid;
        const other = incoming ? r.requester : r.addressee;
        const username = names.get(other) ?? 'user';
        if (r.status === 'accepted') {
          fr.push({ id: other, username });
        } else {
          const info: FriendRequestInfo = {
            id: `${r.requester}:${r.addressee}`,
            userId: other,
            username,
            status: 'pending',
            direction: incoming ? 'incoming' : 'outgoing',
          };
          if (incoming) inc.push(info);
          else out.push(info);
        }
      }
      setFriends(fr);
      setIncomingRequests(inc);
      setOutgoingRequests(out);
    } catch {
      // friendships table may not exist yet — friend lists stay empty
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await refreshSocial();
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshSocial]);

  // Keep friend requests fresh without a manual refresh: poll every 20s
  // while signed in, and refresh immediately when the app comes to the front.
  useEffect(() => {
    if (!user) return;
    const tick = () => {
      void refreshSocial();
    };
    const id = setInterval(tick, 20000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [user, refreshSocial]);

  const getFriendProfile = useCallback(
    async (targetId: string): Promise<FriendProfileData | null> => {
      try {
        if (supabase) {
          const { data: prof, error } = await supabase
            .from('profiles')
            .select('id, username, bio, avatar_url, avatar_color')
            .eq('id', targetId)
            .maybeSingle();
          if (error || !prof) return null;
          const [ratingsRes, diaryRes, epRes] = await Promise.all([
            supabase.from('user_ratings').select('rating').eq('user_id', targetId),
            supabase
              .from('diary_entries')
              .select('show_id, show_name, poster, watched_date, rating, review')
              .eq('user_id', targetId)
              .order('watched_date', { ascending: false })
              .limit(15),
            supabase
              .from('watched_episodes')
              .select('episode_id', { count: 'exact', head: true })
              .eq('user_id', targetId),
          ]);
          const ratings = (ratingsRes.data ?? [])
            .map((r) => Number(r.rating))
            .filter((v) => v > 0);
          const diaryRows = diaryRes.error ? [] : (diaryRes.data ?? []);
          const seen = new Set<number>();
          const recent: FriendDiaryItem[] = diaryRows.map((d) => {
            const sid = Number(d.show_id);
            seen.add(sid);
            return {
              showId: sid,
              showName: String(d.show_name ?? 'Unknown'),
              poster: (d.poster as string | null) ?? null,
              watchedDate: String(d.watched_date ?? ''),
              rating: d.rating != null ? Number(d.rating) : null,
              review: String(d.review ?? ''),
            };
          });
          return {
            id: String(prof.id),
            username: String(prof.username ?? 'user'),
            bio: (prof.bio as string | null) ?? null,
            avatarUrl: (prof.avatar_url as string | null) ?? null,
            avatarColor: (prof.avatar_color as string | null) ?? null,
            ratedCount: ratings.length,
            avgRating:
              ratings.length === 0 ? null : ratings.reduce((a, b) => a + b, 0) / ratings.length,
            showsWatched: seen.size,
            episodesWatched: epRes.error ? 0 : (epRes.count ?? 0),
            recent,
          };
        }
        // Local mode: read the other account's on-device store
        const accounts = await loadLocalAccounts();
        const acc = accounts.find((a) => a.id === targetId);
        if (!acc) return null;
        let ratedCount = 0;
        let avgRating: number | null = null;
        let showsWatched = 0;
        let episodesWatched = 0;
        let recent: FriendDiaryItem[] = [];
        try {
          const raw = await AsyncStorage.getItem(`showrunner-store-${targetId}-v1`);
          if (raw) {
            const parsed = JSON.parse(raw) as {
              ratings?: Record<string, number>;
              diary?: {
                showId: number;
                showName: string;
                poster: string | null;
                watchedDate: string;
                rating: number | null;
                review: string;
              }[];
              episodeProgress?: Record<string, Record<string, boolean>>;
            };
            const vals = Object.values(parsed.ratings ?? {}).filter((v) => Number(v) > 0);
            ratedCount = vals.length;
            avgRating =
              vals.length === 0 ? null : vals.reduce((a, b) => a + Number(b), 0) / vals.length;
            const diary = [...(parsed.diary ?? [])].sort((a, b) =>
              b.watchedDate.localeCompare(a.watchedDate)
            );
            showsWatched = new Set(diary.map((d) => d.showId)).size;
            recent = diary.slice(0, 15).map((d) => ({
              showId: d.showId,
              showName: d.showName,
              poster: d.poster ?? null,
              watchedDate: d.watchedDate,
              rating: d.rating != null ? Number(d.rating) : null,
              review: d.review ?? '',
            }));
            episodesWatched = Object.values(parsed.episodeProgress ?? {}).reduce(
              (sum, eps) => sum + Object.values(eps).filter(Boolean).length,
              0
            );
          }
        } catch {
          // no local store for this account yet
        }
        return {
          id: acc.id,
          username: acc.username,
          bio: acc.bio ?? null,
          avatarUrl: acc.avatarUrl ?? null,
          avatarColor: acc.avatarColor ?? null,
          ratedCount,
          avgRating,
          showsWatched,
          episodesWatched,
          recent,
        };
      } catch {
        return null;
      }
    },
    [loadLocalAccounts]
  );

  const searchUsers = useCallback(
    async (query: string): Promise<FriendInfo[]> => {
      const q = query.trim();
      if (!q || !user) return [];
      try {
        if (supabase) {
          const { data } = await supabase
            .from('profiles')
            .select('id, username')
            .ilike('username', `%${q}%`)
            .limit(10);
          return (data ?? [])
            .filter((p: { id: unknown }) => String(p.id) !== user.id)
            .map((p: { id: unknown; username: unknown }) => ({
              id: String(p.id),
              username: String(p.username ?? 'user'),
            }));
        }
        const raw = await AsyncStorage.getItem(ACCOUNTS_KEY);
        const accounts = raw ? (JSON.parse(raw) as LocalAccount[]) : [];
        const needle = q.toLowerCase();
        return accounts
          .filter((a) => a.id !== user.id && a.username.toLowerCase().includes(needle))
          .map((a) => ({ id: a.id, username: a.username }));
      } catch {
        return [];
      }
    },
    [user]
  );

  const sendRequest = useCallback(
    async (targetId: string): Promise<string | null> => {
      const uid = user?.id;
      if (!uid) return 'You need to be signed in.';
      try {
        if (supabase) {
          const { error } = await supabase
            .from('friendships')
            .insert({ requester: uid, addressee: targetId, status: 'pending' });
          if (error) {
            return error.code === '23505'
              ? 'Request already sent, or you are already friends.'
              : 'Could not send the request.';
          }
        } else {
          const raw = await AsyncStorage.getItem(FRIENDSHIPS_KEY);
          const rels = raw ? (JSON.parse(raw) as LocalFriendship[]) : [];
          const exists = rels.some(
            (r) =>
              (r.requester === uid && r.addressee === targetId) ||
              (r.requester === targetId && r.addressee === uid)
          );
          if (exists) return 'Request already sent, or you are already friends.';
          rels.push({ requester: uid, addressee: targetId, status: 'pending' });
          await AsyncStorage.setItem(FRIENDSHIPS_KEY, JSON.stringify(rels));
        }
        await refreshSocial();
        return null;
      } catch {
        return 'Could not send the request.';
      }
    },
    [user, refreshSocial]
  );

  const respondRequest = useCallback(
    async (requestId: string, accept: boolean) => {
      const [requester, addressee] = requestId.split(':');
      if (!requester || !addressee) return;
      try {
        if (supabase) {
          if (accept) {
            await supabase
              .from('friendships')
              .update({ status: 'accepted' })
              .eq('requester', requester)
              .eq('addressee', addressee);
          } else {
            await supabase
              .from('friendships')
              .delete()
              .eq('requester', requester)
              .eq('addressee', addressee);
          }
        } else {
          const raw = await AsyncStorage.getItem(FRIENDSHIPS_KEY);
          const rels = raw ? (JSON.parse(raw) as LocalFriendship[]) : [];
          const next = accept
            ? rels.map((r) =>
                r.requester === requester && r.addressee === addressee
                  ? { ...r, status: 'accepted' as const }
                  : r
              )
            : rels.filter((r) => !(r.requester === requester && r.addressee === addressee));
          await AsyncStorage.setItem(FRIENDSHIPS_KEY, JSON.stringify(next));
        }
        await refreshSocial();
      } catch {
        // ignore — lists refresh on next load
      }
    },
    [refreshSocial]
  );

  const removeFriend = useCallback(
    async (targetId: string) => {
      const uid = user?.id;
      if (!uid) return;
      try {
        if (supabase) {
          await supabase
            .from('friendships')
            .delete()
            .or(
              `and(requester.eq.${uid},addressee.eq.${targetId}),and(requester.eq.${targetId},addressee.eq.${uid})`
            );
        } else {
          const raw = await AsyncStorage.getItem(FRIENDSHIPS_KEY);
          const rels = raw ? (JSON.parse(raw) as LocalFriendship[]) : [];
          const next = rels.filter(
            (r) =>
              !(
                (r.requester === uid && r.addressee === targetId) ||
                (r.requester === targetId && r.addressee === uid)
              )
          );
          await AsyncStorage.setItem(FRIENDSHIPS_KEY, JSON.stringify(next));
        }
        await refreshSocial();
      } catch {
        // ignore
      }
    },
    [user, refreshSocial]
  );

  const updateProfile = useCallback(
    async (patch: {
      bio?: string;
      avatarUrl?: string | null;
      avatarColor?: string;
    }): Promise<string | null> => {
      if (!user) return 'Not signed in.';
      try {
        if (supabase) {
          const row: Record<string, unknown> = {};
          if (patch.bio !== undefined) row.bio = patch.bio;
          if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl;
          if (patch.avatarColor !== undefined) row.avatar_color = patch.avatarColor;
          const { error } = await supabase.from('profiles').update(row).eq('id', user.id);
          if (error) return 'Could not save your profile.';
        } else {
          const accounts = await loadLocalAccounts();
          const updated = accounts.map((a) => (a.id === user.id ? { ...a, ...patch } : a));
          await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(updated));
        }
        setUser({ ...user, ...patch });
        return null;
      } catch {
        return 'Could not save your profile.';
      }
    },
    [loadLocalAccounts, user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      hydrated,
      cloud: isCloudAuth,
      signUp,
      signIn,
      signOut,
      updateProfile,
      friends,
      incomingRequests,
      outgoingRequests,
      searchUsers,
      sendRequest,
      respondRequest,
      removeFriend,
      refreshSocial,
      getFriendProfile,
    }),
    [
      user,
      hydrated,
      signUp,
      signIn,
      signOut,
      updateProfile,
      friends,
      incomingRequests,
      outgoingRequests,
      searchUsers,
      sendRequest,
      respondRequest,
      removeFriend,
      refreshSocial,
      getFriendProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
