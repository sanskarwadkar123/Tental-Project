import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    if (process.env.NEXT_PUBLIC_MARKETPLACE !== "true") return [];
    return ["/", "/login", "/create-workspace"].map(source => ({
      source, destination: source === "/login" ? "/offices?login=1" : "/offices", permanent:false
    }));
  }
};

export default nextConfig;
