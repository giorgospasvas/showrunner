import type { TVMazeSearchResult, TVMazeShow } from './types';

const BASE = 'https://api.tvmaze.com';

// Popular shows to show on load (by TVMaze search terms / curated ids)
// We fetch a handful of well-known series via search to keep to few requests,
// but to stay within limits we fetch a few searches in parallel once.
const POPULAR_QUERIES = ['Breaking Bad', 'Game of Thrones', 'Stranger Things', 'The Office', 'Dark'];

function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export { stripHtml };

export function getYear(premiered: string | null): string {
  if (!premiered) return '—';
  return premiered.slice(0, 4);
}

export function getNetworkName(show: TVMazeShow): string | null {
  return show.network?.name ?? show.webChannel?.name ?? null;
}

export function getPoster(show: TVMazeShow): string | null {
  return show.image?.medium ?? show.image?.original ?? null;
}

export function getRating(show: TVMazeShow): number | null {
  return show.rating?.average ?? null;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TVMaze request failed: ${res.status} ${url}`);
  return res.json() as Promise<T>;
}

export async function searchShows(query: string): Promise<TVMazeShow[]> {
  const q = query.trim();
  if (!q) return [];
  const data = await fetchJson<TVMazeSearchResult[]>(
    `${BASE}/search/shows?q=${encodeURIComponent(q)}`
  );
  return data.map((r) => r.show);
}

export async function getPopularShows(): Promise<TVMazeShow[]> {
  // Fetch a few curated searches in parallel; dedupe by id.
  const results = await Promise.allSettled(
    POPULAR_QUERIES.map((q) =>
      fetchJson<TVMazeSearchResult[]>(`${BASE}/search/shows?q=${encodeURIComponent(q)}`)
    )
  );
  const seen = new Set<number>();
  const shows: TVMazeShow[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled') {
      for (const item of r.value) {
        const show = item.show;
        if (!seen.has(show.id)) {
          seen.add(show.id);
          shows.push(show);
        }
      }
    }
  }
  // Prefer high-rated / high-weight first, keep list concise
  shows.sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
  return shows.slice(0, 30);
}

export async function getShowWithEpisodes(id: number): Promise<TVMazeShow> {
  return fetchJson<TVMazeShow>(`${BASE}/shows/${id}?embed=episodes`);
}

/** Categories shown as chips on Discover (TVMaze genre names). */
export const SHOW_GENRES = [
  'All',
  'Drama',
  'Comedy',
  'Crime',
  'Science-Fiction',
  'Horror',
  'Animation',
  'Romance',
  'Action',
  'Mystery',
  'Fantasy',
  'Thriller',
  'Adventure',
  'Documentary',
] as const;

// Broad keyword searches build one shared pool that genre filters run against
// (TVMaze has no genre endpoint). Fetched once per app session, then cached.
const GENRE_POOL_QUERIES = [
  'the',
  'love',
  'star',
  'life',
  'world',
  'night',
  'war',
  'city',
  'doctor',
  'school',
  'house',
  'game',
  'dark',
  'dead',
  'fire',
];

let genrePoolPromise: Promise<TVMazeShow[]> | null = null;

function fetchGenrePool(): Promise<TVMazeShow[]> {
  if (!genrePoolPromise) {
    genrePoolPromise = (async () => {
      const results = await Promise.allSettled(
        GENRE_POOL_QUERIES.map((q) =>
          fetchJson<TVMazeSearchResult[]>(`${BASE}/search/shows?q=${encodeURIComponent(q)}`)
        )
      );
      const seen = new Set<number>();
      const shows: TVMazeShow[] = [];
      for (const r of results) {
        if (r.status === 'fulfilled') {
          for (const item of r.value) {
            const show = item.show;
            if (!seen.has(show.id)) {
              seen.add(show.id);
              shows.push(show);
            }
          }
        }
      }
      shows.sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
      return shows.slice(0, 160);
    })();
    genrePoolPromise.catch(() => {
      genrePoolPromise = null;
    });
  }
  return genrePoolPromise;
}

export async function getShowsByGenre(genre: string): Promise<TVMazeShow[]> {
  if (genre === 'All') return getPopularShows();
  const pool = await fetchGenrePool();
  let filtered = pool.filter((s) => s.genres?.includes(genre));
  if (filtered.length < 8) {
    // Supplement with a direct search for the category name.
    const extra = await searchShows(genre).catch(() => [] as TVMazeShow[]);
    const seen = new Set(filtered.map((s) => s.id));
    filtered = [...filtered, ...extra.filter((s) => !seen.has(s.id))];
  }
  return filtered.slice(0, 30);
}
