import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@mindloop/shared", "@mindloop/game-engine"],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "utfs.io" },
      { protocol: "https", hostname: "**.ufs.sh" },
    ],
  },
};

export default nextConfig;
