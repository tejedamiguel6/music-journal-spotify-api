import { NextResponse } from "next/server";
import { CORS_HEADERS } from "@/app/lib/cors";
import { requireContentfulApp } from "@/app/lib/contentful-app-auth";
import { getSpotifyAccessToken } from "@/app/lib/spotify-token-store";

export async function GET(request: Request) {
  const denied = requireContentfulApp(request);
  if (denied) return denied;

  try {
    const accessToken = await getSpotifyAccessToken();

    if (!accessToken) {
      return new NextResponse(
        JSON.stringify({
          error: "No Spotify token found. Please log in at /api/spotify/login",
        }),
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const response = await fetch("https://api.spotify.com/v1/me", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await response.json();
    if (!response.ok) {
      return new NextResponse(JSON.stringify({ error: `Spotify API error: ${response.status}` }), {
        status: response.status,
        headers: CORS_HEADERS,
      });
    }

    // Only public profile fields. This JSON is saved into a Contentful
    // entry, so leave out private ones like email, country and plan.
    const profile = {
      id: data.id,
      display_name: data.display_name,
      uri: data.uri,
      external_urls: data.external_urls,
      images: data.images,
      followers: data.followers,
    };
    return new NextResponse(JSON.stringify(profile), {
      status: 200,
      headers: CORS_HEADERS,
    });
  } catch (error: unknown) {
    console.error("Error at profile route:", error);
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    return new NextResponse(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: CORS_HEADERS,
    });
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
