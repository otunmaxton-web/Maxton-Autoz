/* next.config.mjs */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "images.pexels.com" },
      { protocol: "https", hostname: "customer-assets.emergentagent.com" },
    ],
  },
  // Local-dev only: proxy /api/* to the standalone Netlify Functions server so
  // `next dev` / `next start` can exercise the API. In production on Netlify,
  // `netlify.toml` redirects handle this — these rewrites are a no-op there.
  async rewrites() {
    if (process.env.NEXT_PUBLIC_API_PROXY) {
      const upstream = process.env.NEXT_PUBLIC_API_PROXY.replace(/\/$/, "");
      return [
        { source: "/api/auth/:fn", destination: `${upstream}/auth-:fn` },
        // /api/auth/seed-admin -> auth-seed-admin (already matched above as :fn=seed-admin)
        { source: "/api/admin/:fn", destination: `${upstream}/admin-:fn` },
        { source: "/api/bookings/mine", destination: `${upstream}/bookings-mine` },
        { source: "/api/quotes/mine", destination: `${upstream}/quotes-mine` },
        { source: "/api/vehicles", destination: `${upstream}/vehicles` },
        { source: "/api/booking", destination: `${upstream}/booking` },
        { source: "/api/quote", destination: `${upstream}/quote` },
        { source: "/api/contact", destination: `${upstream}/contact` },
      ];
    }
    return [];
  },
};
export default nextConfig;
