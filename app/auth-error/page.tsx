import Link from "next/link";
import { typewriter } from "@/app/lib/fonts";

// Where /api/spotify/callback sends a login that didn't work.

const MESSAGES: Record<string, string> = {
  not_owner: "Only the journal's owner can log in here.",
  state_mismatch: "The login took too long or was started somewhere else. Try again.",
  token_exchange_failed: "Spotify didn't accept the login. Try again.",
  server_error: "Something went wrong while logging in. Try again.",
};

export const metadata = {
  title: "Login problem",
  robots: { index: false },
};

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  // Only known codes are shown; the query string is never echoed back
  const message = (error && MESSAGES[error]) || MESSAGES.server_error;

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-[1120px] flex-col items-center justify-center px-4 text-center">
      <p
        className={`${typewriter.className} text-sm uppercase tracking-[0.2em]`}
        style={{ color: "var(--accent-olive)" }}
      >
        Spotify login
      </p>
      <h1
        className="mt-4 text-4xl leading-tight sm:text-5xl"
        style={{ color: "var(--ink-cream)" }}
      >
        {message}
      </h1>
      <Link
        href="/"
        className={`${typewriter.className} mt-8 border-b border-current text-sm uppercase tracking-[0.2em]`}
        style={{ color: "var(--accent-olive)" }}
      >
        ← Back to the front page
      </Link>
    </main>
  );
}
