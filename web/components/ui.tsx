"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { countdownLabel, daysLeft, URGENT_DAYS } from "@/lib/competitions";

// Aturan bentuk: pill = sesuatu yang bisa ditekan/diketik (search, chip, tombol);
// sudut kecil = info statis (badge), supaya badge tidak disangka bisa diklik.

const RED = "bg-red text-white border-red";
const BLUE_TINT = "bg-tint text-accent-text border-tint";
const NEUTRAL = "bg-surface text-text border-line";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "blue" }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${children === "Luar Negeri" ? "border-emerald-400 bg-emerald-400 text-zinc-950" : tone === "blue" ? BLUE_TINT : NEUTRAL}`}
    >
      {children}
    </span>
  );
}

export function BiayaBadge({ biaya }: { biaya: string }) {
  return biaya === "Gratis" ? <Badge tone="blue">GRATIS</Badge> : <Badge>{biaya}</Badge>;
}

export function Countdown({ deadline, today, className = "" }: { deadline: string; today: string; className?: string }) {
  const days = daysLeft(deadline, today);
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${days <= URGENT_DAYS ? RED : NEUTRAL} ${className}`}
    >
      {countdownLabel(days)}
    </span>
  );
}

/** Poster dengan fallback kalau URL kosong atau gagal dimuat. Parent wajib `relative`. */
export function Poster({
  src,
  alt,
  label,
  sizes,
  contain = false,
}: {
  src: string | null;
  alt: string;
  label: string;
  sizes: string;
  contain?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="absolute inset-0 grid place-items-center bg-sunken p-4 text-center">
        <span className="font-mono text-xs text-muted">{label}</span>
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={contain ? "object-contain" : "object-cover"}
      onError={() => setFailed(true)}
    />
  );
}
