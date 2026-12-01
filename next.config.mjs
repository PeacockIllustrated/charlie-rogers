/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The schools proposal for Brian is a self-contained static page in
  // public/step-inside (it runs its own three.js scenes), served at /step-inside.
  // The December social media plan for Brian is static too, in public/social,
  // behind a shared password (see middleware.ts and lib/social-access.ts).
  async rewrites() {
    return [
      { source: '/step-inside', destination: '/step-inside/index.html' },
      { source: '/social', destination: '/social/index.html' },
      { source: '/social/gallery', destination: '/social/gallery/index.html' },
      { source: '/social/teaser', destination: '/social/teaser/index.html' },
    ]
  },
  async headers() {
    return [
      { source: '/step-inside/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      { source: '/social/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ]
  },
};

export default nextConfig;
