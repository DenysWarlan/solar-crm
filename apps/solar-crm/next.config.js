//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next.js options go here
  // See: https://nextjs.org/docs/app/api-reference/config/next-config-js

  // The commercial-offer PDF embeds bundled DejaVu Sans TTFs read from disk at
  // runtime via a dynamic path (src/lib/pdf/fonts). Static tracing can't see
  // that read, so trace the font files explicitly into the standalone output.
  outputFileTracingIncludes: {
    '/projects/[id]/quote/pdf': ['./src/lib/pdf/fonts/**'],
  },

  experimental: {
    // The Excel import advertises and enforces a 10 MB cap (IMPORT_MAX_BYTES).
    // Next.js defaults Server Action bodies to 1 MB, which made valid 1–10 MB
    // uploads fail with an uncaught 500 ("Body exceeded 1 MB limit") and let
    // oversized files bypass the graceful "File exceeds the 10 MB limit."
    // rejection. Raise the framework ceiling just above the app cap so the
    // app's own size gate stays authoritative.
    serverActions: {
      bodySizeLimit: '12mb',
    },
  },
};

module.exports = nextConfig;
