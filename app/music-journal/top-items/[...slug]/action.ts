import { getArtistFirstPlay, getArtistTopTracks, getArtistStats } from "@/app/lib/db/queries";
import { cached } from "@/app/lib/short-cache";

// Not a Server Action (no "use server"): only Server Components call this.
// Marking it "use server" would publish it as an endpoint that anyone could
// POST an artist name to, and that name goes into an ILIKE pattern.

/** 1 hour, so play counts and dates stay current */
const ARTIST_HISTORY_TTL = 60 * 60;

async function loadArtistHistory(artistName: string) {
  const [tracks, stats, firstPlay] = await Promise.all([
    getArtistTopTracks(artistName),
    getArtistStats(artistName),
    getArtistFirstPlay(artistName),
  ]);

  return {
    artist: artistName,
    tracks: tracks.map((t) => ({
      track: t.track_name,
      album: t.album_name,
      album_cover_url: t.album_cover_url,
      played_at: t.played_at,
      play_count: t.play_count,
    })),
    totalPlays: stats.total_plays,
    uniqueTracks: stats.unique_tracks,
    uniqueAlbums: stats.unique_albums,
    dateRange: {
      from: stats.first_play,
      to: stats.last_play,
    },
    firstTrack: firstPlay
      ? { track: firstPlay.track_name, album: firstPlay.album_name }
      : null,
  };
}

export async function fetchArtistHistory(artistName: string) {
  try {
    // Artist names come from Contentful (not the URL), so the keys are a small set
    return await cached(
      `artist-history:${artistName.toLowerCase()}`,
      ARTIST_HISTORY_TTL,
      () => loadArtistHistory(artistName)
    );
  } catch (err) {
    console.error("Error in fetchArtistHistory:", err);
    return {
      error:
        err instanceof Error ? err.message : "Failed to fetch artist history",
    };
  }
}
