// CORS headers for API routes consumed by the Contentful app.
// CORS only controls which browser pages may read the responses; the real
// check that a request came from the app is requireContentfulApp().
const ALLOWED_ORIGIN =
  process.env.CONTENTFUL_APP_URL || "http://localhost:8000";

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  // The signed-request headers the app adds (see contentful-app-auth.ts)
  "Access-Control-Allow-Headers": [
    "Content-Type",
    "x-contentful-signature",
    "x-contentful-signed-headers",
    "x-contentful-timestamp",
    "x-contentful-space-id",
    "x-contentful-environment-id",
    "x-contentful-user-id",
    "x-contentful-app-id",
    "x-contentful-crn",
  ].join(", "),
  Vary: "Origin",
};
