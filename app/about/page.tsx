import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getGenrePlayCounts, getJournalTotals, type JournalTotals } from "@/app/lib/db/queries";
import createSlug from "@/app/lib/utils/create-slug";
import { typewriter } from "@/app/lib/fonts";
import { aboutMe, aboutProject, isDraft } from "./content";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "About · Music Journal",
  description: "Who keeps this music journal, and how it works.",
};

const TIME_ZONE = "America/Denver";
const numberFormat = new Intl.NumberFormat("en-US");
const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: TIME_ZONE,
});

/** 17 → "5–6 PM" */
function hourRange(hour: number) {
  const label = (h: number) => {
    const twelve = h % 12 === 0 ? 12 : h % 12;
    return { n: twelve, period: h < 12 || h === 24 ? "AM" : "PM" };
  };
  const from = label(hour);
  const to = label((hour + 1) % 24 || 24);
  return from.period === to.period
    ? `${from.n}–${to.n} ${to.period}`
    : `${from.n} ${from.period}–${to.n} ${to.period}`;
}

function Fact({
  label,
  wide = false,
  children,
}: {
  label: string;
  /** Span the full width (for longer values like a song title) */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`${styles.fact} ${wide ? styles.wide : ""}`}>
      <dt className={`${styles.factLabel} ${typewriter.className}`}>{label}</dt>
      <dd className={styles.factValue}>{children}</dd>
    </div>
  );
}

function ByTheNumbers({ totals, genres }: { totals: JournalTotals; genres: string[] }) {
  return (
    <aside className={styles.numbers} aria-label="The journal by the numbers">
      <h3 className={`${styles.label} ${typewriter.className}`}>By the numbers</h3>
      <dl className={styles.facts}>
        <Fact label="Plays logged">{numberFormat.format(totals.plays)}</Fact>
        <Fact label="Artists">{numberFormat.format(totals.artists)}</Fact>
        <Fact label="Songs">{numberFormat.format(totals.tracks)}</Fact>
        <Fact label="Hours of music">≈{numberFormat.format(totals.hours)}</Fact>
        {totals.since && <Fact label="Logging since">{monthFormat.format(totals.since)}</Fact>}
        {totals.peakHour !== null && (
          <Fact label="Busiest hour">{hourRange(totals.peakHour)}</Fact>
        )}
        {totals.topArtist && (
          <Fact label="Most played artist" wide>
            {totals.topArtist.name}{" "}
            <span className={styles.muted}>· {numberFormat.format(totals.topArtist.plays)}</span>
          </Fact>
        )}
        {totals.topTrack && (
          <Fact label="Most played song" wide>
            “{totals.topTrack.name}”{" "}
            <span className={styles.muted}>
              {totals.topTrack.artist} · {numberFormat.format(totals.topTrack.plays)}
            </span>
          </Fact>
        )}
      </dl>
      {genres.length > 0 && (
        <p className={styles.genres}>
          <span className={`${styles.factLabel} ${typewriter.className}`}>Top genres</span>{" "}
          {genres.map((genre, i) => (
            <span key={genre}>
              {i > 0 && " · "}
              <Link href={`/music-journal/my-collection/${createSlug(genre)}?genre=${encodeURIComponent(genre)}`}>
                {genre}
              </Link>
            </span>
          ))}
        </p>
      )}
    </aside>
  );
}

export default async function AboutPage() {
  // The numbers are live, so render per request
  await connection();

  // The page still renders (without the numbers) if the database is down
  let totals: JournalTotals | null = null;
  let topGenres: string[] = [];
  try {
    const [journal, genrePlays] = await Promise.all([getJournalTotals(), getGenrePlayCounts()]);
    totals = journal.plays > 0 ? journal : null;
    topGenres = [...genrePlays.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([genre]) => genre);
  } catch (error) {
    console.error("Couldn't load journal totals", error);
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={`${styles.kicker} ${typewriter.className}`}>The back page</p>
        <h1 className={styles.title}>About</h1>
        {isDraft && process.env.NODE_ENV === "development" && (
          <p className={`${styles.draft} ${typewriter.className}`}>
            Draft · edit app/about/content.ts, then set isDraft to false
          </p>
        )}
      </header>

      <section className={styles.section} aria-labelledby="about-me">
        <h2 id="about-me" className={`${styles.label} ${typewriter.className}`}>
          {aboutMe.heading}
        </h2>
        <div className={styles.meGrid}>
          <div className={styles.prose}>
            {aboutMe.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          {totals && <ByTheNumbers totals={totals} genres={topGenres} />}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="about-project">
        <h2 id="about-project" className={`${styles.label} ${typewriter.className}`}>
          {aboutProject.heading}
        </h2>
        <p className={styles.lede}>{aboutProject.intro}</p>

        <ol className={styles.steps}>
          {aboutProject.steps.map((step, i) => (
            <li key={step.title} className={styles.step}>
              <span className={`${styles.stepNumber} ${typewriter.className}`}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.text}</p>
            </li>
          ))}
        </ol>

        <div className={styles.footerRow}>
          <ul className={styles.stack} aria-label="Built with">
            {aboutProject.stack.map((tool) => (
              <li key={tool} className={`${styles.chip} ${typewriter.className}`}>
                {tool}
              </li>
            ))}
          </ul>
          <ul className={styles.links}>
            {aboutProject.links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className={`${styles.link} ${typewriter.className}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {link.label} ↗
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
