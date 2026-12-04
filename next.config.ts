import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The English version became the Australian one: old /en links keep working.
  async redirects() {
    return [
      { source: "/en", destination: "/au", permanent: true },
      { source: "/en/illustrated", destination: "/au/illustrated", permanent: true },
    ];
  },
};

export default nextConfig;
