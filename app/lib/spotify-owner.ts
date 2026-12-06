// Only the journal's owner may log in with Spotify.
//
// /api/spotify/login is a public URL, so anyone can start the login. Without
// this check, a stranger who finished it would have their refresh token sent
// to the Go backend, replacing the owner's: the journal would stop recording
// (or start recording someone else's listening).
//
// SPOTIFY_OWNER_ID (server-only) is the owner's Spotify user id, the last
// part of their profile link: open.spotify.com/user/<id>. Without it every
// login is refused, except under `next dev` so local setup still works.

let warnedMissingOwner = false;

/** True when the access token belongs to the journal owner's Spotify account. */
export async function isJournalOwner(accessToken: string): Promise<boolean> {
  const ownerId = process.env.SPOTIFY_OWNER_ID;

  if (!ownerId) {
    if (process.env.NODE_ENV === "development") {
      if (!warnedMissingOwner) {
        warnedMissingOwner = true;
        console.warn(
          "SPOTIFY_OWNER_ID is not set: any Spotify account can log in, in development only."
        );
      }
      return true;
    }
    console.error("SPOTIFY_OWNER_ID is not set; refusing Spotify login");
    return false;
  }

  const response = await fetch("https://api.spotify.com/v1/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return false;

  const profile = await response.json();
  return profile.id === ownerId;
}
