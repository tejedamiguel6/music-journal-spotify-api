// Spotify ids are short base-62 strings (22 characters today). Pages check
// the `?id=` from the URL with this before using it in a Spotify or
// Contentful request, so junk (or a path like "../me") never reaches them.
const SPOTIFY_ID = /^[A-Za-z0-9]{1,64}$/;

export default function isSpotifyId(value: unknown): value is string {
  return typeof value === "string" && SPOTIFY_ID.test(value);
}
