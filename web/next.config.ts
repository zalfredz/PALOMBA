import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: di-host sebagai Render static site (tanpa server, tanpa cold start).
  // Data diambil di browser lewat anon key + RLS read-only, jadi tidak butuh server Next.
  // cacheComponents & partialPrefetching dari template dimatikan: belum didukung static export.
  output: "export",
  images: {
    // Optimasi gambar bawaan butuh server; poster sudah dikecilkan scraper ke lebar maks 1080 px.
    unoptimized: true,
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
