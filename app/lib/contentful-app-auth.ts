import { NextResponse } from "next/server";
import { verifyRequest } from "@contentful/node-apps-toolkit/requests";
import { CORS_HEADERS } from "@/app/lib/cors";

// Only the Contentful app may call the /api/contentful/* routes.
//
// The app asks Contentful to sign each request (sdk.cma.appSignedRequest)
// with the app's signing secret, which only Contentful and this server know.
// We recompute the signature here, so a request typed into curl or sent
// from another site is rejected, even though the URLs are public.
//
// CONTENTFUL_APP_SIGNING_SECRET (server-only, 64 characters) must match
// the secret set on the app definition in Contentful. Without it the
// routes refuse every request, except under `next dev` so the app still
// works locally before the secret is set up.

/** How old a signature may be, in seconds */
const MAX_AGE_SECONDS = 60;

let warnedMissingSecret = false;

function deny(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: CORS_HEADERS });
}

/**
 * Returns a response to send back when the request did not come from the
 * Contentful app, or null when it did and the route may continue.
 */
export function requireContentfulApp(request: Request): NextResponse | null {
  const secret = process.env.CONTENTFUL_APP_SIGNING_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === "development") {
      if (!warnedMissingSecret) {
        warnedMissingSecret = true;
        console.warn(
          "CONTENTFUL_APP_SIGNING_SECRET is not set: /api/contentful/* accepts unsigned requests in development only."
        );
      }
      return null;
    }
    console.error("CONTENTFUL_APP_SIGNING_SECRET is not set; refusing Contentful app request");
    return deny(503, "This endpoint is not configured");
  }

  if (!request.headers.get("x-contentful-signature")) {
    return deny(401, "Unauthorized");
  }

  const url = new URL(request.url);
  let valid = false;
  try {
    valid = verifyRequest(
      secret,
      {
        method: request.method as "GET",
        path: `${url.pathname}${url.search}`,
        headers: Object.fromEntries(request.headers),
        body: "",
      },
      MAX_AGE_SECONDS
    );
  } catch {
    // Expired timestamp, malformed headers or a bad secret
    valid = false;
  }
  if (!valid) return deny(401, "Unauthorized");

  // The signature also covers the space it was made in: only accept ours.
  const spaceId = process.env.CONTENTFUL_SPACE_ID;
  if (spaceId && request.headers.get("x-contentful-space-id") !== spaceId) {
    return deny(403, "Forbidden");
  }

  return null;
}
