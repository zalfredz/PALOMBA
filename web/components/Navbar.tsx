"use client";

import Link from "next/link";
import { formatSynced } from "@/lib/competitions";
import type { DataSourceMode } from "@/lib/data-source";

export function Navbar({
  syncedAt,
  status,
  mode,
  onHome,
}: {
  syncedAt: string | null;
  status: "loading" | "error" | "ready";
  mode?: DataSourceMode;
  onHome: () => void;
}) {
  const synced =
    status === "loading" ? "memuat…" : status === "error" ? "gagal memuat" : syncedAt ? formatSynced(syncedAt) : "belum ada";

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/92 backdrop-blur-md">
      <nav className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onHome();
            }}
            className="inline-flex min-h-11 items-center rounded-lg pr-1 text-base font-extrabold tracking-tight uppercase transition-opacity hover:opacity-85"
          >
            PALOMBA
          </Link>
          {mode === "demo" && (
            <span
              className="rounded-md border border-accent/40 bg-tint px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-accent-text uppercase"
              title="Menampilkan data contoh bawaan tanpa perlu Supabase atau API key"
            >
              Demo
            </span>
          )}
        </div>

        <p
          className="inline-flex min-w-0 items-center gap-2 truncate font-mono text-[11px] text-muted"
          title="Pembaruan terakhir lomba aktif"
        >
          <span
            aria-hidden="true"
            className={`size-1.5 shrink-0 rounded-full ${
              status === "error" ? "bg-red" : status === "ready" ? "bg-accent-text" : "bg-muted motion-safe:animate-pulse"
            }`}
          />
          <span className="truncate">Last Update {synced}</span>
        </p>
      </nav>
    </header>
  );
}
