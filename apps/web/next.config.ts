import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@mindloop/shared", "@mindloop/game-engine"],
};

export default nextConfig;
