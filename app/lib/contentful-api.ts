import { cached } from "@/app/lib/short-cache";

/** Seconds a Contentful answer is reused before asking again */
const CONTENTFUL_TTL = 60;

export async function fetchGraphQL(query: string, variables: Record<string, unknown> = {}) {
  // Cached in memory as well as with `next.revalidate`: on Cloudflare the
  // latter does nothing without an incremental cache (see short-cache.ts),
  // and every page view would count against Contentful's API limits.
  // Callers must validate anything from the URL before passing it as a
  // variable, since each distinct value is a new request to Contentful.
  const key = `contentful:${query}:${JSON.stringify(variables)}`;

  const result = await cached(
    key,
    CONTENTFUL_TTL,
    async () => {
      const url = `https://graphql.contentful.com/content/v1/spaces/${process.env.CONTENTFUL_SPACE_ID}/environments/${process.env.CONTENTFUL_ENVIRONMENT}`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.CONTENTFUL_ACCESS_TOKEN}`,
        },
        next: { revalidate: CONTENTFUL_TTL },
        body: JSON.stringify({ query, variables }),
      });
      return { ok: response.ok, body: await response.json() };
    },
    // An error answer isn't kept, so the next request tries again
    (answer) => answer.ok
  );

  return result.body;
}
