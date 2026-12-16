import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Health data is personal and always rendered per request; nothing is
  // cached on the server, so Cache Components stays off.
  transpilePackages: [
    "@lifeos/business-logic",
    "@lifeos/database",
    "@lifeos/shared-ui",
    "@lifeos/types",
    "@lifeos/validation",
  ],
  poweredByHeader: false,
  experimental: {
    // Health record uploads (up to 25 MB) go through a server action.
    serverActions: { bodySizeLimit: "26mb" },
    proxyClientMaxBodySize: "26mb",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // No page may be framed, except a health record's file inside its own record page.
      { source: "/((?!api/records/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
      { source: "/api/records/:id/file", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
