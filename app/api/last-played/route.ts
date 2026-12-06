import { NextResponse } from "next/server";
import { getLastPlayed } from "@/app/lib/db/queries";

export const dynamic = "force-dynamic";

// Public, and polled once a minute by every tab with nothing playing.
// getLastPlayed() answers from a 30-second cache (short-cache.ts), and the
// header below lets the browser reuse the response for a minute, so this
// doesn't open a database connection per visitor.
export async function GET() {
  try {
    const track = await getLastPlayed();
    return NextResponse.json(
      { track },
      { headers: { "Cache-Control": "public, max-age=60" } }
    );
  } catch (error) {
    console.error("Error fetching last played track:", error);
    return NextResponse.json({ track: null }, { status: 500 });
  }
}
