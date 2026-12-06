// All the words on the About page live here, so you can edit them without
// touching the layout. Numbers (plays, top artist, genres…) are NOT written
// here: the page reads them live from the database.
//
// DRAFT: the "aboutMe" paragraphs were drafted by Claude from what's known
// (your name, the things you've built, your listening data). Rewrite them
// in your own words, then set `isDraft` to false. While it's true, a small
// "Draft" note shows on the page in local development only, never in
// production.

export const isDraft = true;

export const aboutMe = {
  heading: "About me",
  paragraphs: [
    "I'm Miguel. I build things for the web, and lately for the physical world too: small Raspberry Pi and Arduino projects that light up with whatever I'm listening to.",
    "This journal started as a way to keep an honest record of it. Not a year-end recap or an algorithm's guess, just every song, as it happens.",
    "The artist pages are where I write about the bands that stick: first impressions, the mood they put me in, sometimes what I was wearing when they did.",
  ],
};

export const aboutProject = {
  heading: "About this project",
  intro:
    "Music Journal is a personal site that logs everything I play on Spotify and turns it into something worth looking at. Every page here is built from that log.",
  steps: [
    {
      title: "Listen",
      text: "I play music on Spotify like anyone else. Nothing to press, nothing to remember.",
    },
    {
      title: "Log",
      text: "A small Go service checks Spotify every few minutes and saves each play: track, artist, album, genre and time.",
    },
    {
      title: "Store",
      text: "The plays go into a Postgres database. That history powers the calendar, the rankings, the genre index and the discovery stories.",
    },
    {
      title: "Write",
      text: "The words and photos come from Contentful, with a custom Contentful app that pulls in Spotify data and my listening stats while I write.",
    },
    {
      title: "Publish",
      text: "This site, built with Next.js, puts it all together. “Now spinning” comes straight from Spotify, live.",
    },
  ],
  stack: [
    "Next.js",
    "React",
    "TypeScript",
    "Go",
    "PostgreSQL",
    "Contentful",
    "Spotify Web API",
    "Forma 36",
  ],
  links: [
    {
      label: "Website source",
      href: "https://github.com/tejedamiguel6/music-journal-spotify-api",
    },
    {
      label: "Listening log (Go)",
      href: "https://github.com/tejedamiguel6/spotify-db-GO",
    },
    {
      label: "Contentful app",
      href: "https://github.com/tejedamiguel6/contentful-spotify-appframework",
    },
  ],
};
