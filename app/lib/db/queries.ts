import { Client, type QueryResultRow } from "pg";
import { parseDbTimestamp } from "@/app/lib/utils/db-date";
import { cached } from "@/app/lib/short-cache";

// How long the public pages reuse a result before asking Neon again (see
// short-cache.ts). The numbers only change as plays are logged, so a few
// minutes of delay is invisible, and it stops page views from turning
// one-for-one into database connections.
const LAST_PLAYED_TTL = 30;
const STATS_TTL = 5 * 60;
/** The first recorded play is in the past: it doesn't change */
const FIRST_PLAY_TTL = 60 * 60;

// One connection per query. Cloudflare Workers can't reuse a socket opened
// during a different request, so a shared module-level Pool works for the
// first request and then hangs. A short-lived Client avoids that and behaves
// the same under `next dev`.
async function query<T extends QueryResultRow>(
  text: string,
  values?: unknown[]
): Promise<{ rows: T[] }> {
  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: { rejectUnauthorized: false },
    // Fail fast instead of hanging the request if Neon is slow or unreachable
    connectionTimeoutMillis: 5_000,
    query_timeout: 10_000,
  });
  try {
    await client.connect();
    return await client.query<T>(text, values);
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * The Spotify refresh token the Go backend keeps in `spotify_auth` (row id 1).
 * Read-only: the backend owns this row and is the only thing that writes it
 * (see save-refresh-token.ts). Returns null if the row is missing.
 */
export async function getSpotifyRefreshToken(): Promise<string | null> {
  const { rows } = await query<{ refresh_token: string }>(
    "SELECT refresh_token FROM spotify_auth WHERE id = 1"
  );
  return rows[0]?.refresh_token ?? null;
}

export interface ArtistTrackRow {
  track_name: string;
  album_name: string;
  album_cover_url: string | null;
  played_at: string;
  play_count: number;
}

export interface ArtistStatsRow {
  total_plays: number;
  unique_tracks: number;
  unique_albums: number;
  first_play: string;
  last_play: string;
}

export interface LastPlayedRow {
  track_name: string;
  artist_name: string;
  album_name: string;
  album_cover_url: string | null;
  genre: string | null;
  played_at_ms: number;
}

export function getLastPlayed(): Promise<LastPlayedRow | null> {
  return cached("last-played", LAST_PLAYED_TTL, loadLastPlayed);
}

async function loadLastPlayed(): Promise<LastPlayedRow | null> {
  // album_cover_url is often null in recently_played, so fall back to any
  // cover recorded for the same track (recently_played first, then
  // recently_liked, which reliably has covers).
  const { rows } = await query<LastPlayedRow>(
    `SELECT
      rp.track_name,
      rp.artist_name,
      rp.album_name,
      rp.genre,
      EXTRACT(EPOCH FROM rp.played_at)::float8 * 1000 AS played_at_ms,
      COALESCE(
        rp.album_cover_url,
        (SELECT album_cover_url FROM recently_played
          WHERE track_name = rp.track_name AND album_cover_url IS NOT NULL
          ORDER BY played_at DESC LIMIT 1),
        (SELECT album_cover_url FROM recently_liked
          WHERE track_name = rp.track_name AND album_cover_url IS NOT NULL
          LIMIT 1)
      ) AS album_cover_url
    FROM recently_played rp
    ORDER BY rp.played_at DESC
    LIMIT 1`
  );
  return rows[0] ?? null;
}

export async function getArtistTopTracks(
  artistName: string,
  limit = 13
): Promise<ArtistTrackRow[]> {
  const { rows } = await query<ArtistTrackRow>(
    `SELECT
      track_name,
      album_name,
      MAX(album_cover_url) as album_cover_url,
      MAX(played_at)::text as played_at,
      COUNT(*)::int as play_count
    FROM recently_played
    WHERE artist_name ILIKE $1
    GROUP BY track_name, album_name
    ORDER BY play_count DESC
    LIMIT $2`,
    [artistName, limit]
  );
  return rows;
}

export interface ArtistFirstPlayRow {
  track_name: string;
  album_name: string;
  played_at: string;
}

/** The first recorded play of an artist: which track, and when. */
export async function getArtistFirstPlay(
  artistName: string
): Promise<ArtistFirstPlayRow | null> {
  const { rows } = await query<ArtistFirstPlayRow>(
    `SELECT track_name, album_name, played_at::text AS played_at
    FROM recently_played
    WHERE artist_name ILIKE $1
    ORDER BY played_at ASC
    LIMIT 1`,
    [artistName]
  );
  return rows[0] ?? null;
}

export async function getArtistStats(
  artistName: string
): Promise<ArtistStatsRow> {
  const { rows } = await query<ArtistStatsRow>(
    `SELECT
      COUNT(*)::int as total_plays,
      COUNT(DISTINCT track_name)::int as unique_tracks,
      COUNT(DISTINCT album_name)::int as unique_albums,
      MIN(played_at)::text as first_play,
      MAX(played_at)::text as last_play
    FROM recently_played
    WHERE artist_name ILIKE $1`,
    [artistName]
  );
  return rows[0];
}

/**
 * All-time recorded plays per artist, for a list of artist names.
 * Keys are lowercased names. Artists with no recorded plays are absent.
 */
export async function getArtistPlayCounts(
  artistNames: string[]
): Promise<Map<string, number>> {
  if (artistNames.length === 0) return new Map();
  // Sorted so the same list in a different order shares one cache entry
  const names = artistNames.map((name) => name.toLowerCase()).sort();
  return cached(`artist-plays:${names.join("|")}`, STATS_TTL, async () => {
    const { rows } = await query<{ name: string; plays: number }>(
      `SELECT LOWER(artist_name) AS name, COUNT(*)::int AS plays
      FROM recently_played
      WHERE LOWER(artist_name) = ANY($1)
      GROUP BY LOWER(artist_name)`,
      [names]
    );
    return new Map(rows.map((row) => [row.name, row.plays]));
  });
}

/** When listening history starts: the earliest recorded play, or null if none. */
export function getFirstRecordedPlay(): Promise<Date | null> {
  return cached("first-recorded-play", FIRST_PLAY_TTL, async () => {
    const { rows } = await query<{ first_play: Date | null }>(
      "SELECT MIN(played_at) AS first_play FROM recently_played"
    );
    return rows[0]?.first_play ?? null;
  });
}

/**
 * All-time recorded plays per genre. A play tagged "darkwave, post-punk"
 * counts once for each genre. Keys are lowercased, trimmed genre names.
 */
export function getGenrePlayCounts(): Promise<Map<string, number>> {
  return cached("genre-plays", STATS_TTL, async () => {
    const { rows } = await query<{ genre: string; plays: number }>(
      `SELECT LOWER(TRIM(g)) AS genre, COUNT(*)::int AS plays
      FROM recently_played, UNNEST(STRING_TO_ARRAY(genre, ',')) AS g
      WHERE genre IS NOT NULL AND genre <> ''
      GROUP BY LOWER(TRIM(g))`
    );
    return new Map(rows.map((row) => [row.genre, row.plays]));
  });
}

export interface JournalTotals {
  plays: number;
  artists: number;
  tracks: number;
  /** Sum of the logged tracks' lengths, in hours (approximate listening time) */
  hours: number;
  since: Date | null;
  topArtist: { name: string; plays: number } | null;
  topTrack: { name: string; artist: string; plays: number } | null;
  /** Hour of day (0–23, America/Denver) with the most plays */
  peakHour: number | null;
}

/** Whole-journal numbers for the About page. Read-only. */
export function getJournalTotals(): Promise<JournalTotals> {
  return cached("journal-totals", STATS_TTL, loadJournalTotals);
}

async function loadJournalTotals(): Promise<JournalTotals> {
  const [totals, topArtist, topTrack, peak] = await Promise.all([
    query<{ plays: number; artists: number; tracks: number; hours: number; since: string | null }>(
      `SELECT COUNT(*)::int AS plays,
        COUNT(DISTINCT LOWER(artist_name))::int AS artists,
        COUNT(DISTINCT LOWER(track_name) || '|' || LOWER(artist_name))::int AS tracks,
        ROUND(SUM(COALESCE(duration_ms, 0)) / 3600000.0)::int AS hours,
        MIN(played_at)::text AS since
      FROM recently_played`
    ),
    query<{ name: string; plays: number }>(
      `SELECT artist_name AS name, COUNT(*)::int AS plays
      FROM recently_played
      GROUP BY artist_name
      ORDER BY plays DESC
      LIMIT 1`
    ),
    query<{ name: string; artist: string; plays: number }>(
      `SELECT track_name AS name, artist_name AS artist, COUNT(*)::int AS plays
      FROM recently_played
      GROUP BY track_name, artist_name
      ORDER BY plays DESC
      LIMIT 1`
    ),
    // played_at is stored as UTC without a zone
    query<{ hour: number }>(
      `SELECT EXTRACT(HOUR FROM played_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Denver')::int AS hour
      FROM recently_played
      GROUP BY hour
      ORDER BY COUNT(*) DESC
      LIMIT 1`
    ),
  ]);

  const row = totals.rows[0];
  return {
    plays: row?.plays ?? 0,
    artists: row?.artists ?? 0,
    tracks: row?.tracks ?? 0,
    hours: row?.hours ?? 0,
    since: parseDbTimestamp(row?.since),
    topArtist: topArtist.rows[0] ?? null,
    topTrack: topTrack.rows[0] ?? null,
    peakHour: peak.rows[0]?.hour ?? null,
  };
}
