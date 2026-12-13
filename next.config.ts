import type { NextConfig } from "next";

// Site photos live in Supabase storage as full-size phone pictures (some are
// 5712x4284 and 4 MB). Letting Next.js resize them means phones download a
// small copy instead, which keeps the portfolio and home page from showing
// blank tiles while huge files load.
const supabaseHost = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return "";
  }
})();

const nextConfig: NextConfig = {
  images: {
    remotePatterns: supabaseHost
      ? [
          {
            protocol: "https",
            hostname: supabaseHost,
            pathname: "/storage/v1/object/public/site-photos/**",
          },
        ]
      : [],
    // Uploaded photos get a new file name every time, so resized copies can
    // be cached for a month without ever going stale.
    minimumCacheTTL: 2678400,
  },
  experimental: {
    // Next.js's default server action body limit is 1MB, which silently
    // rejects almost any real phone photo (site photos, booking inspo
    // photos, rabies vaccine PDF scans all upload via server actions).
    // Raised to comfortably fit real-world file sizes.
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },
};

export default nextConfig;
