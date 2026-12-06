import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Don't advertise the framework in an `X-Powered-By` header
  poweredByHeader: false,

  images: {
    // Browsers load images straight from Spotify's and Contentful's CDNs.
    // On Cloudflare there is no image optimizer unless a paid-by-use Images
    // binding is added, so /_next/image would only pass the original file
    // through the Worker: one Worker request per image (dozens per page
    // view) for no gain, and a public proxy anyone could call.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.ctfassets.net", // Contentful
      },
      {
        protocol: "https",
        hostname: "i.scdn.co", // Spotify
      },
      {
        protocol: "https",
        hostname: "assets.ctfassets.net", // mp3
      },
    ],
  },

  // Baseline security headers on every response
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Browsers must not guess a different content type
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Other sites can't put these pages in a frame (clickjacking)
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Other sites see only this site's origin, not the full URL
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Always HTTPS for a year (ignored on http://localhost)
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          // The site uses none of these device features
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
