import type { NextConfig } from 'next';

// Even if someone slipped a script into a page, it could load nothing from outside and send nothing out.
const policy = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self'", "media-src 'self' blob: mediastream:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'nodemailer'],
  reactStrictMode: true,
  poweredByHeader: false,
  // One ready-made page for every link, served from near the student. Built per link, it kept a phone waiting on a blank screen while a far server woke up.
  async rewrites() {
    return [{ source: '/consent/:token', destination: '/consent' }, { source: '/join/:token', destination: '/join' }];
  },
  async headers() {
    return [{
      source: '/(.*)',
      headers: [
        ...(process.env.NODE_ENV === 'production' ? [{ key: 'Content-Security-Policy', value: policy }] : []),
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=()' },
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      ],
    }];
  },
};

export default nextConfig;
