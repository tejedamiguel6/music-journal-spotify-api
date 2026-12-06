// A small in-memory cache for server-side reads (database, Contentful).
//
// Why not Next's own cache (`unstable_cache`, `fetch` revalidate)? On
// Cloudflare, OpenNext only keeps those if an incremental cache (KV or R2)
// is set up in open-next.config.ts. This project has none, so there they
// run the read again on every request: every page view would open new Neon
// connections and call Contentful, and a burst of traffic (or one bot)
// would multiply straight into those services.
//
// This cache lives in the memory of one Worker instance. Instances come
// and go and each has its own copy, so it is not shared worldwide, but
// under load the busy instances answer from memory and the services behind
// them see about one read per key per TTL, however many visitors there are.
//
// Only finished values are stored, never a promise still in flight: on
// Workers, awaiting a promise that another request started can hang.

type Entry = { value: unknown; expiresAt: number };

/** Oldest entries are dropped past this, so keys built from input can't grow memory without limit */
const MAX_ENTRIES = 200;

const store = new Map<string, Entry>();

/**
 * Returns the cached value for `key` if it is younger than `ttlSeconds`,
 * otherwise runs `load` and caches its result. A `load` that throws is not
 * cached, nor is a result that `keep` (optional) returns false for.
 * Callers share the returned object: treat it as read-only.
 */
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
  keep?: (value: T) => boolean
): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() < hit.expiresAt) return hit.value as T;

  const value = await load();
  if (keep && !keep(value)) return value;

  // Delete first so the key moves to the end: the Map stays ordered oldest-first
  store.delete(key);
  store.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  if (store.size > MAX_ENTRIES) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
  }

  return value;
}
