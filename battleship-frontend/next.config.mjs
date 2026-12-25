/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // These file names carry no hash: they stay a day in the browser, and the old copy is used while it checks again.
  headers: async () => [
    { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
  ],
};

export default nextConfig;
