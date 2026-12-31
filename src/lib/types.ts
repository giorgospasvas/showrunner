// TVMaze API types
export interface TVMazeImage {
  medium: string;
  original: string;
}

export interface TVMazeNetwork {
  id: number;
  name: string;
  country: { name: string; code: string; timezone: string } | null;
}

export interface TVMazeShow {
  id: number;
  url: string;
  name: string;
  type: string;
  language: string;
  genres: string[];
  status: string;
  runtime: number | null;
  averageRuntime: number | null;
  premiered: string | null;
  ended: string | null;
  schedule: { time: string; days: string[] };
  rating: { average: number | null };
  weight: number;
  network: TVMazeNetwork | null;
  webChannel: TVMazeNetwork | null;
  dvdCountry: string | null;
  externals: { tvrage: number | null; thetvdb: number | null; imdb: string | null } | null;
  image: TVMazeImage | null;
  summary: string | null;
  updated: number;
  _embedded?: {
    episodes?: TVMazeEpisode[];
  };
}

export interface TVMazeEpisode {
  id: number;
  url: string;
  name: string;
  season: number;
  number: number | null;
  type: string;
  airdate: string | null;
  airtime: string;
  airstamp: string | null;
  runtime: number | null;
  rating: { average: number | null };
  image: TVMazeImage | null;
  summary: string | null;
}

export interface TVMazeSearchResult {
  score: number;
  show: TVMazeShow;
}

// App storage types
export interface DiaryEntry {
  id: string;
  showId: number;
  showName: string;
  poster: string | null;
  watchedDate: string; // ISO date string YYYY-MM-DD
  rating: number | null; // 0.5 - 10.0
  review: string;
  rewatch: boolean;
  createdAt: number;
}

export interface EpisodeProgress {
  [episodeId: string]: boolean; // true = watched
}

export interface CustomList {
  id: string;
  name: string;
  showIds: number[];
  createdAt: number;
  // snapshot info for offline display
  showsSnapshot?: Record<number, { name: string; poster: string | null; year: string | null }>;
}

export interface StoreState {
  ratings: Record<number, number>; // showId -> rating 0.5-10.0
  watchlist: number[]; // showIds
  diary: DiaryEntry[];
  episodeProgress: Record<number, EpisodeProgress>; // showId -> {episodeId: watched}
  customLists: CustomList[];
  // Cached show snapshots for watchlist/diary/profile offline rendering
  showSnapshots: Record<number, { id: number; name: string; poster: string | null; year: string | null; network: string | null; rating: number | null; genres: string[] }>;
}
