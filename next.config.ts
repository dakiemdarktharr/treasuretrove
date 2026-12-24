import type { NextConfig } from 'next';
// Page Content-Security-Policy carries a per-request nonce and is set in src/proxy.ts.
const config: NextConfig = {
  poweredByHeader: false,
  // Stops `next dev` from rewriting AGENTS.md.
  experimental: { agentUpgrade: false },
  async headers() {
    const picture = [
      { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=2592000' },
    ];
    return [
      { source: '/posters/:path*', headers: picture },
      { source: '/objects/:path*', headers: picture },
      { source: '/cabinet.webp', headers: picture },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
          },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};
export default config;
