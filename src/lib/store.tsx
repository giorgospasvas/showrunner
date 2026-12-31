import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { DiaryEntry, StoreState, TVMazeShow } from './types';
import { getNetworkName, getPoster, getRating, getYear } from './api';
import { useAuth } from './auth';
import { supabase } from './supabase';

const LEGACY_KEY = 'seriesboxd-store-v1';

function storageKeyFor(userId: string): string {
  return `showrunner-store-${userId}-v1`;
}

const emptyState: StoreState = {
  ratings: {},
  watchlist: [],
  diary: [],
  episodeProgress: {},
  customLists: [],
  showSnapshots: {},
};

type Snapshot = StoreState['showSnapshots'][number];

function snapshotFromShow(show: TVMazeShow): Snapshot {
  return {
    id: show.id,
    name: show.name,
    poster: getPoster(show),
    year: getYear(show.premiered),
    network: getNetworkName(show),
    rating: getRating(show),
    genres: show.genres ?? [],
  };
}

/**
 * Cloud sync helpers (background, fire-and-forget).
 * `uid` is null unless signed in via Supabase — then every helper is a no-op
 * and AsyncStorage remains the source of truth locally.
 */
type SyncResult = { error: { message: string } | null };

function bg(p: PromiseLike<SyncResult>) {
  Promise.resolve(p)
    .then(({ error }) => {
      if (error) console.warn('[supabase sync]', error.message);
    })
    .catch(() => {});
}

function syncRating(
  uid: string | null,
  showId: number,
  rating: number | null,
  snap?: Snapshot
) {
  if (!uid || !supabase) return;
  if (rating == null || rating <= 0) {
    bg(
      supabase
        .from('user_ratings')
        .delete()
        .eq('user_id', uid)
        .eq('show_id', showId)
    );
  } else {
    bg(
      supabase.from('user_ratings').upsert({
        user_id: uid,
        show_id: showId,
        rating,
        show_name: snap?.name ?? null,
        poster: snap?.poster ?? null,
      })
    );
  }
}

function syncWatchlist(uid: string | null, snap: Snapshot, present: boolean) {
  if (!uid || !supabase) return;
  if (!present) {
    bg(supabase.from('watchlist').delete().eq('user_id', uid).eq('show_id', snap.id));
  } else {
    bg(
      supabase.from('watchlist').upsert({
        user_id: uid,
        show_id: snap.id,
        show_name: snap.name,
        poster: snap.poster,
        year: snap.year,
        network: snap.network,
        rating: snap.rating,
        genres: snap.genres,
      })
    );
  }
}

function diaryRow(uid: string, e: DiaryEntry) {
  return {
    id: e.id,
    user_id: uid,
    show_id: e.showId,
    show_name: e.showName,
    poster: e.poster,
    watched_date: e.watchedDate,
    rating: e.rating,
    review: e.review,
    rewatch: e.rewatch,
    created_at: new Date(e.createdAt).toISOString(),
  };
}

function syncDiaryUpsert(uid: string | null, e: DiaryEntry) {
  if (!uid || !supabase) return;
  bg(supabase.from('diary_entries').upsert(diaryRow(uid, e)));
}

function syncDiaryDelete(uid: string | null, id: string) {
  if (!uid || !supabase) return;
  bg(supabase.from('diary_entries').delete().eq('user_id', uid).eq('id', id));
}

function syncEpisode(uid: string | null, showId: number, episodeId: number, watched: boolean) {
  if (!uid || !supabase) return;
  if (!watched) {
    bg(
      supabase
        .from('watched_episodes')
        .delete()
        .eq('user_id', uid)
        .eq('episode_id', episodeId)
    );
  } else {
    bg(
      supabase.from('watched_episodes').upsert({
        user_id: uid,
        show_id: showId,
        episode_id: episodeId,
      })
    );
  }
}

interface StoreContextValue {
  state: StoreState;
  hydrated: boolean;
  // ratings
  getRating: (showId: number) => number | undefined;
  setRating: (showId: number, show: TVMazeShow, rating: number | null) => void;
  // watchlist
  isInWatchlist: (showId: number) => boolean;
  toggleWatchlist: (show: TVMazeShow) => void;
  removeFromWatchlist: (showId: number) => void;
  // diary
  addDiaryEntry: (entry: Omit<DiaryEntry, 'id' | 'createdAt'>, show: TVMazeShow) => boolean;
  deleteDiaryEntry: (id: string) => void;
  removeSeriesFromLibrary: (showId: number) => void;
  // episode progress
  isEpisodeWatched: (showId: number, episodeId: number) => boolean;
  toggleEpisode: (showId: number, episodeId: number) => void;
  markSeason: (showId: number, episodeIds: number[], watched: boolean) => void;
  // custom lists
  createList: (name: string) => string;
  deleteList: (listId: string) => void;
  toggleShowInList: (listId: string, show: TVMazeShow) => void;
  renameList: (listId: string, name: string) => void;
  // misc
  cacheShow: (show: TVMazeShow) => void;
}

/** Keep only the earliest entry per series per day (removes existing duplicates). */
function dedupeDiary(entries: DiaryEntry[]): DiaryEntry[] {
  const seen = new Set<string>();
  const keep: DiaryEntry[] = [];
  const sorted = [...entries].sort((a, b) => a.createdAt - b.createdAt);
  for (const e of sorted) {
    const key = `${e.showId}|${e.watchedDate}`;
    if (!seen.has(key)) {
      seen.add(key);
      keep.push(e);
    }
  }
  return keep;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const { user, cloud } = useAuth();
  const userId = user?.id ?? null;
  /** Non-null only for Supabase sessions — enables background cloud sync. */
  const cloudUserId = cloud && userId ? userId : null;
  const [state, setState] = useState<StoreState>(emptyState);
  const [hydrated, setHydrated] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate: AsyncStorage first (fast local cache), then — for Supabase
  // sessions — fetch cloud rows and merge them in (cloud wins per item,
  // local-only items are pushed up). Falls back to local data on any error.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!userId) {
        await Promise.resolve();
        if (!cancelled) {
          setState(emptyState);
          setHydrated(false);
        }
        return;
      }
      let local: StoreState = emptyState;
      try {
        let raw = await AsyncStorage.getItem(storageKeyFor(userId));
        if (!raw) {
          const legacy = await AsyncStorage.getItem(LEGACY_KEY);
          if (legacy) {
            raw = legacy;
            await AsyncStorage.removeItem(LEGACY_KEY);
          }
        }
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoreState>;
          // Clean up any pre-existing duplicates: each series once per library/list
          local = {
            ...emptyState,
            ...parsed,
            // Drop phantom zero/negative ratings left over from older data
            ratings: Object.fromEntries(
              Object.entries(parsed.ratings ?? {}).filter(([, v]) => Number(v) > 0)
            ),
            watchlist: [...new Set(parsed.watchlist ?? [])],
            diary: dedupeDiary(parsed.diary ?? []),
            customLists: (parsed.customLists ?? []).map((l) => ({
              ...l,
              showIds: [...new Set(l.showIds ?? [])],
            })),
          };
        }
      } catch {
        local = emptyState;
      }

      if (cloud && supabase) {
        try {
          const [ratingsRes, diaryRes, watchRes, epRes] = await Promise.all([
            supabase.from('user_ratings').select('*').eq('user_id', userId),
            supabase.from('diary_entries').select('*').eq('user_id', userId),
            supabase.from('watchlist').select('*').eq('user_id', userId),
            supabase.from('watched_episodes').select('*').eq('user_id', userId),
          ]);
          if (!ratingsRes.error && !diaryRes.error && !watchRes.error && !epRes.error) {
            const merged: StoreState = {
              ...local,
              ratings: { ...local.ratings },
              watchlist: [...local.watchlist],
              diary: [...local.diary],
              episodeProgress: { ...local.episodeProgress },
              showSnapshots: { ...local.showSnapshots },
            };

            // Ratings: cloud wins; push local-only ones up.
            // Non-positive cloud rows are stale phantoms — drop them locally
            // and delete them in the cloud (unless a positive local rating
            // for the same show will overwrite them via the push-up below).
            const cloudRated = new Set<number>();
            const zeroCloud = new Set<number>();
            for (const r of ratingsRes.data ?? []) {
              const sid = Number(r.show_id);
              const val = Number(r.rating);
              if (!(val > 0)) {
                zeroCloud.add(sid);
                continue;
              }
              cloudRated.add(sid);
              merged.ratings[sid] = val;
            }
            for (const sid of zeroCloud) {
              if (!(Number(local.ratings[sid]) > 0)) syncRating(userId, sid, null);
            }
            for (const [sidStr, rating] of Object.entries(local.ratings)) {
              const sid = Number(sidStr);
              if (!cloudRated.has(sid)) syncRating(userId, sid, rating, local.showSnapshots[sid]);
            }

            // Watchlist: union; cloud snapshots fill gaps; push local-only up
            const cloudWatch = new Set<number>();
            for (const w of watchRes.data ?? []) {
              const sid = Number(w.show_id);
              cloudWatch.add(sid);
              if (!merged.watchlist.includes(sid)) merged.watchlist.push(sid);
              if (!merged.showSnapshots[sid]) {
                merged.showSnapshots[sid] = {
                  id: sid,
                  name: w.show_name ?? 'Unknown',
                  poster: w.poster ?? null,
                  year: w.year ?? null,
                  network: w.network ?? null,
                  rating: w.rating != null ? Number(w.rating) : null,
                  genres: Array.isArray(w.genres) ? w.genres : [],
                };
              }
            }
            for (const sid of local.watchlist) {
              const snap = local.showSnapshots[sid];
              if (!cloudWatch.has(sid) && snap) syncWatchlist(userId, snap, true);
            }

            // Diary: union by id (cloud wins); push local-only up
            const cloudDiaryIds = new Set<string>();
            const cloudEntries: DiaryEntry[] = (diaryRes.data ?? []).map((d) => {
              const entry: DiaryEntry = {
                id: String(d.id),
                showId: Number(d.show_id),
                showName: d.show_name ?? 'Unknown',
                poster: d.poster ?? null,
                watchedDate: String(d.watched_date ?? ''),
                rating: d.rating != null ? Number(d.rating) : null,
                review: d.review ?? '',
                rewatch: Boolean(d.rewatch),
                createdAt: d.created_at ? Date.parse(String(d.created_at)) || 0 : 0,
              };
              cloudDiaryIds.add(entry.id);
              return entry;
            });
            const localOnlyDiary = local.diary.filter((d) => !cloudDiaryIds.has(d.id));
            for (const d of localOnlyDiary) syncDiaryUpsert(userId, d);
            merged.diary = dedupeDiary([...cloudEntries, ...localOnlyDiary]).sort(
              (a, b) => b.createdAt - a.createdAt
            );

            // Episodes: cloud watched = true; push local-only up
            const cloudEps = new Set<string>();
            for (const e of epRes.data ?? []) {
              const sid = Number(e.show_id);
              const eid = String(e.episode_id);
              cloudEps.add(`${sid}:${eid}`);
              merged.episodeProgress[sid] = {
                ...(merged.episodeProgress[sid] ?? {}),
                [eid]: true,
              };
            }
            for (const [sidStr, eps] of Object.entries(local.episodeProgress)) {
              for (const [eid, watched] of Object.entries(eps)) {
                if (watched && !cloudEps.has(`${sidStr}:${eid}`))
                  syncEpisode(userId, Number(sidStr), Number(eid), true);
              }
            }

            local = merged;
          }
        } catch {
          // offline / tables missing — keep local cache
        }
      }

      if (!cancelled) {
        setState(local);
        setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, cloud]);

  // Persist (debounced) the current user's data after hydration
  useEffect(() => {
    if (!hydrated || !userId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      AsyncStorage.setItem(storageKeyFor(userId), JSON.stringify(state)).catch(() => {});
    }, 150);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state, hydrated, userId]);

  const cacheShow = useCallback((show: TVMazeShow) => {
    setState((prev) => {
      if (prev.showSnapshots[show.id]) return prev;
      return {
        ...prev,
        showSnapshots: { ...prev.showSnapshots, [show.id]: snapshotFromShow(show) },
      };
    });
  }, []);

  const getRating = useCallback(
    (showId: number) => state.ratings[showId],
    [state.ratings]
  );

  const setRating = useCallback(
    (showId: number, show: TVMazeShow, rating: number | null) => {
      const snap = snapshotFromShow(show);
      syncRating(
        cloudUserId,
        showId,
        rating === null || rating === 0 ? null : rating,
        snap
      );
      setState((prev) => {
        const ratings = { ...prev.ratings };
        if (rating === null || rating === 0) delete ratings[showId];
        else ratings[showId] = rating;
        const showSnapshots = prev.showSnapshots[showId]
          ? prev.showSnapshots
          : { ...prev.showSnapshots, [showId]: snap };
        return { ...prev, ratings, showSnapshots };
      });
    },
    [cloudUserId]
  );

  const isInWatchlist = useCallback(
    (showId: number) => state.watchlist.includes(showId),
    [state.watchlist]
  );

  const toggleWatchlist = useCallback(
    (show: TVMazeShow) => {
      const snap = snapshotFromShow(show);
      const wasIn = state.watchlist.includes(show.id);
      syncWatchlist(cloudUserId, snap, !wasIn);
      setState((prev) => {
        const exists = prev.watchlist.includes(show.id);
        const watchlist = exists
          ? prev.watchlist.filter((id) => id !== show.id)
          : [...new Set([...prev.watchlist, show.id])]; // once per series, never duplicated
        const showSnapshots = prev.showSnapshots[show.id]
          ? prev.showSnapshots
          : { ...prev.showSnapshots, [show.id]: snap };
        return { ...prev, watchlist, showSnapshots };
      });
    },
    [cloudUserId, state.watchlist]
  );

  const removeFromWatchlist = useCallback(
    (showId: number) => {
      const snap = state.showSnapshots[showId];
      if (snap) syncWatchlist(cloudUserId, snap, false);
      setState((prev) => ({
        ...prev,
        watchlist: prev.watchlist.filter((id) => id !== showId),
      }));
    },
    [cloudUserId, state.showSnapshots]
  );

  const addDiaryEntry = useCallback(
    (entry: Omit<DiaryEntry, 'id' | 'createdAt'>, show: TVMazeShow) => {
      // A series can be logged only once per day — never add it twice
      const alreadyLogged = state.diary.some(
        (d) => d.showId === entry.showId && d.watchedDate === entry.watchedDate
      );
      if (alreadyLogged) return false;
      const full: DiaryEntry = {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: Date.now(),
      };
      syncDiaryUpsert(cloudUserId, full);
      if (entry.rating != null && entry.rating > 0)
        syncRating(cloudUserId, show.id, entry.rating, snapshotFromShow(show));
      setState((prev) => {
        const showSnapshots = prev.showSnapshots[show.id]
          ? prev.showSnapshots
          : { ...prev.showSnapshots, [show.id]: snapshotFromShow(show) };
        // also keep the show rating in sync if provided
        const ratings =
          entry.rating != null && entry.rating > 0
            ? { ...prev.ratings, [show.id]: entry.rating }
            : prev.ratings;
        return {
          ...prev,
          diary: [full, ...prev.diary],
          showSnapshots,
          ratings,
        };
      });
      return true;
    },
    [cloudUserId, state.diary]
  );

  const deleteDiaryEntry = useCallback(
    (id: string) => {
      const entry = state.diary.find((d) => d.id === id);
      syncDiaryDelete(cloudUserId, id);
      // If the deleted log carried a rating, the show's rating falls back to
      // the latest remaining rated entry — or is cleared when none remain.
      let nextRating: number | null | undefined;
      if (entry && entry.rating != null) {
        const remaining = state.diary
          .filter((d) => d.id !== id && d.showId === entry.showId && d.rating != null)
          .sort((a, b) => b.createdAt - a.createdAt)[0];
        nextRating = remaining?.rating ?? null;
        syncRating(cloudUserId, entry.showId, nextRating);
      }
      setState((prev) => {
        if (nextRating === undefined || !entry) {
          return { ...prev, diary: prev.diary.filter((d) => d.id !== id) };
        }
        const ratings = { ...prev.ratings };
        if (nextRating === null) delete ratings[entry.showId];
        else ratings[entry.showId] = nextRating;
        return { ...prev, diary: prev.diary.filter((d) => d.id !== id), ratings };
      });
    },
    [cloudUserId, state.diary]
  );

  const removeSeriesFromLibrary = useCallback(
    (showId: number) => {
      for (const d of state.diary) {
        if (d.showId === showId) syncDiaryDelete(cloudUserId, d.id);
      }
      const progress = state.episodeProgress[showId] ?? {};
      for (const eid of Object.keys(progress)) {
        if (progress[eid]) syncEpisode(cloudUserId, showId, Number(eid), false);
      }
      syncRating(cloudUserId, showId, null);
      setState((prev) => {
        const ratings = { ...prev.ratings };
        delete ratings[showId];
        const episodeProgress = { ...prev.episodeProgress };
        delete episodeProgress[showId];
        return {
          ...prev,
          diary: prev.diary.filter((d) => d.showId !== showId),
          ratings,
          episodeProgress,
        };
      });
    },
    [cloudUserId, state.diary, state.episodeProgress]
  );

  const isEpisodeWatched = useCallback(
    (showId: number, episodeId: number) =>
      state.episodeProgress[showId]?.[String(episodeId)] === true,
    [state.episodeProgress]
  );

  const toggleEpisode = useCallback(
    (showId: number, episodeId: number) => {
      const nowWatched = !(state.episodeProgress[showId]?.[String(episodeId)] === true);
      syncEpisode(cloudUserId, showId, episodeId, nowWatched);
      setState((prev) => {
        const forShow = { ...(prev.episodeProgress[showId] ?? {}) };
        const key = String(episodeId);
        if (forShow[key]) delete forShow[key];
        else forShow[key] = true;
        return {
          ...prev,
          episodeProgress: { ...prev.episodeProgress, [showId]: forShow },
        };
      });
    },
    [cloudUserId, state.episodeProgress]
  );

  const markSeason = useCallback(
    (showId: number, episodeIds: number[], watched: boolean) => {
      for (const eid of episodeIds) syncEpisode(cloudUserId, showId, eid, watched);
      setState((prev) => {
        const forShow = { ...(prev.episodeProgress[showId] ?? {}) };
        for (const eid of episodeIds) {
          const key = String(eid);
          if (watched) forShow[key] = true;
          else delete forShow[key];
        }
        return {
          ...prev,
          episodeProgress: { ...prev.episodeProgress, [showId]: forShow },
        };
      });
    },
    [cloudUserId]
  );

  const createList = useCallback((name: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setState((prev) => ({
      ...prev,
      customLists: [
        ...prev.customLists,
        { id, name: name.trim() || 'Untitled list', showIds: [], createdAt: Date.now(), showsSnapshot: {} },
      ],
    }));
    return id;
  }, []);

  const deleteList = useCallback((listId: string) => {
    setState((prev) => ({
      ...prev,
      customLists: prev.customLists.filter((l) => l.id !== listId),
    }));
  }, []);

  const renameList = useCallback((listId: string, name: string) => {
    setState((prev) => ({
      ...prev,
      customLists: prev.customLists.map((l) =>
        l.id === listId ? { ...l, name: name.trim() || l.name } : l
      ),
    }));
  }, []);

  const toggleShowInList = useCallback((listId: string, show: TVMazeShow) => {
    setState((prev) => {
      const snap = snapshotFromShow(show);
      const customLists = prev.customLists.map((list) => {
        if (list.id !== listId) return list;
        const has = list.showIds.includes(show.id);
        const showsSnapshot = { ...(list.showsSnapshot ?? {}) };
        if (has) {
          delete showsSnapshot[show.id];
          return { ...list, showIds: list.showIds.filter((id) => id !== show.id), showsSnapshot };
        }
        showsSnapshot[show.id] = { name: snap.name, poster: snap.poster, year: snap.year };
        // Set guards against ever storing the same series twice in one list
        return { ...list, showIds: [...new Set([...list.showIds, show.id])], showsSnapshot };
      });
      const showSnapshots = prev.showSnapshots[show.id]
        ? prev.showSnapshots
        : { ...prev.showSnapshots, [show.id]: snap };
      return { ...prev, customLists, showSnapshots };
    });
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      hydrated,
      getRating,
      setRating,
      isInWatchlist,
      toggleWatchlist,
      removeFromWatchlist,
      addDiaryEntry,
      deleteDiaryEntry,
      removeSeriesFromLibrary,
      isEpisodeWatched,
      toggleEpisode,
      markSeason,
      createList,
      deleteList,
      toggleShowInList,
      renameList,
      cacheShow,
    }),
    [
      state,
      hydrated,
      getRating,
      setRating,
      isInWatchlist,
      toggleWatchlist,
      removeFromWatchlist,
      addDiaryEntry,
      deleteDiaryEntry,
      removeSeriesFromLibrary,
      isEpisodeWatched,
      toggleEpisode,
      markSeason,
      createList,
      deleteList,
      toggleShowInList,
      renameList,
      cacheShow,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
