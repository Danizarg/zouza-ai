import type { NextConfig } from "next";
import path from "node:path";

/**
 * Listing photos live in a Cloudflare R2 bucket and are shown from our own
 * address, www.zouza.ai/photos/..., so the address saved in the database
 * never depends on where the files are kept. Vercel's network keeps a copy near
 * each viewer: the files are stored with a year of caching (lib/r2.ts).
 */
const R2_PUBLIC_URL = (
  process.env.R2_PUBLIC_URL || "https://pub-eb7245932d484a24aa77c4fc603a3e64.r2.dev"
).replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/photos/:path*", destination: `${R2_PUBLIC_URL}/:path*` }];
  },
  turbopack: {
    // Turbopack infers the workspace root from the nearest lockfile, and a
    // stray ~/package-lock.json made it pick the home directory. Pin it here.
    root: path.resolve(__dirname),
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        // Listing photos, served through the /photos rewrite above.
        protocol: "https",
        hostname: "www.zouza.ai",
        pathname: "/photos/**",
      },
      {
        // Supabase Storage (the `listing-photos` bucket): public, signed and
        // transformed object URLs all live under /storage/v1/.
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/**",
      },
    ],
  },
};

export default nextConfig;
