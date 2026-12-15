/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',          // ← ADD THIS
  async rewrites() {
    const apiBase =
      process.env.HUB_API_INTERNAL_URL || "http://127.0.0.1:8085";
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiBase}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;