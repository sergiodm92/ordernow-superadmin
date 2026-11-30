/** @type {import('next').NextConfig} */

// Conservative response headers for every route. There is deliberately no Content-Security-Policy:
// Next injects inline scripts and styles, and a policy that blocks them can only be tuned by
// running the app.
const securityHeaders = [
  // The panel is never meant to be framed (clickjacking)
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

module.exports = nextConfig;
