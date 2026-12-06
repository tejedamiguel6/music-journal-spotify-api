import { useEffect, useState } from "react";
import useSWR from "swr";
import { BACKEND_API_URL } from "@/app/lib/backend-api";

// How often each open tab asks the Go backend what's playing. Every request
// makes the backend read the database and call Spotify, so this is the
// number that multiplies with visitors. The progress bar doesn't need a
// fast poll: it advances on a local clock between requests (see below).
const PLAYING_REFRESH_MS = 10_000;
/** Nothing playing: check less often */
const IDLE_REFRESH_MS = 30_000;

// Throws on an error status (such as the backend's 429 rate limit), so SWR
// keeps showing the last good data instead of treating the error as
// "nothing playing". `fetchedAt` records when the answer arrived.
const fetcher = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return { ...(await res.json()), fetchedAt: Date.now() };
};

// Defined once, outside the hook: SWR restarts its poll timer whenever this
// function's identity changes, and the hook re-renders every second.
// Before the first answer arrives (`latest` undefined) it assumes a track is
// playing, so the first poll isn't the slow one.
const refreshInterval = (latest?: { data?: RawNowPlaying | null }) =>
  !latest || latest.data?.item ? PLAYING_REFRESH_MS : IDLE_REFRESH_MS;

// When the end-of-track refresh last ran. The homepage mounts this hook
// twice (hero and corner card); only one of them should send the request.
let lastTrackEndRefresh = 0;

/** The current time, updated once a second while `enabled`. 0 until the first tick. */
function useClock(enabled: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [enabled]);
  return now;
}

export interface NowPlayingTrack {
  name: string;
  artists: string[];
  albumName?: string;
  albumImageUrl?: string;
  durationMs: number;
  progressMs: number;
  isPlaying: boolean;
  spotifyUrl?: string;
}

interface SpotifyArtist {
  name: string;
}

// Shape of the Spotify "currently playing" object proxied by the Go backend
interface RawNowPlaying {
  is_playing?: boolean;
  progress_ms?: number;
  item?: {
    name: string;
    duration_ms?: number;
    artists?: SpotifyArtist[];
    external_urls?: { spotify?: string };
    album?: {
      name?: string;
      artists?: SpotifyArtist[];
      images?: Array<{ url: string }>;
    };
  };
}

export default function useNowPlaying() {
  const { data, isLoading, mutate } = useSWR(
    `${BACKEND_API_URL}/now-listening-to`,
    fetcher,
    {
      // SWR pauses this while the tab is hidden or offline (its default)
      refreshInterval,
      keepPreviousData: true,
      // After an error SWR stops polling and retries with a growing delay
      // (10-20s, then doubling), so a struggling backend gets less traffic
      errorRetryInterval: 10_000,
    }
  );

  const raw: RawNowPlaying | null = data?.data ?? null;
  const item = raw?.item;
  const fetchedAt: number = data?.fetchedAt ?? 0;
  const isPlaying = item ? (raw?.is_playing ?? true) : false;
  const durationMs = item?.duration_ms ?? 0;
  const progressAtFetch = raw?.progress_ms ?? 0;

  // Between polls, move the progress forward on a local clock
  const now = useClock(isPlaying);
  const elapsedMs = isPlaying ? Math.max(0, now - fetchedAt) : 0;
  const progressMs = durationMs
    ? Math.min(progressAtFetch + elapsedMs, durationMs)
    : progressAtFetch + elapsedMs;

  // Ask again just after the track should end, so the next one shows up
  // without waiting for the poll. Each new answer resets this timer.
  useEffect(() => {
    if (!isPlaying || !durationMs) return;
    const remainingMs = durationMs - progressAtFetch - (Date.now() - fetchedAt);
    // Already past the end: leave it to the normal poll
    if (remainingMs <= 0) return;
    const id = setTimeout(() => {
      if (Date.now() - lastTrackEndRefresh < 2000) return;
      lastTrackEndRefresh = Date.now();
      mutate();
    }, Math.max(remainingMs + 1000, 3000));
    return () => clearTimeout(id);
  }, [isPlaying, durationMs, progressAtFetch, fetchedAt, mutate]);

  const track: NowPlayingTrack | null = item
    ? {
        name: item.name,
        artists: (item.artists ?? item.album?.artists ?? []).map(
          (artist) => artist.name
        ),
        albumName: item.album?.name,
        albumImageUrl: item.album?.images?.[0]?.url,
        durationMs,
        progressMs,
        isPlaying,
        spotifyUrl: item.external_urls?.spotify,
      }
    : null;

  return { track, isLoading };
}

export interface LastPlayedTrack {
  track_name: string;
  artist_name: string;
  album_name: string;
  album_cover_url: string | null;
  genre: string | null;
  played_at_ms: number;
}

/** Fallback for when nothing is playing: latest row from the Neon DB. */
export function useLastPlayed(enabled: boolean) {
  const { data, isLoading } = useSWR(
    enabled ? "/api/last-played" : null,
    fetcher,
    {
      refreshInterval: 60_000,
      keepPreviousData: true,
    }
  );

  return {
    lastPlayed: (data?.track ?? null) as LastPlayedTrack | null,
    isLoading: enabled && isLoading,
  };
}
