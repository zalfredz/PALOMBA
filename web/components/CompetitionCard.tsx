"use client";

import { ArrowUpRight } from "lucide-react";
import { formatDate, type Competition } from "@/lib/competitions";
import { Badge, BiayaBadge, Countdown, Poster } from "./ui";

export function CompetitionCard({
  c,
  today,
  onSelect,
}: {
  c: Competition;
  today: string;
  onSelect: (c: Competition) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(c)}
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-[0_10px_30px_-24px_rgb(9_9_11/0.6)] transition-[transform,box-shadow,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-line-strong hover:shadow-[0_24px_44px_-24px_rgb(9_9_11/0.6)]"
    >
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-sunken">
        <Poster src={c.poster_url} alt="" label={c.kategori} sizes="(min-width: 1280px) 280px, (min-width: 1024px) 33vw, 50vw" />
        <Countdown deadline={c.deadline} today={today} className="absolute top-3 left-3" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
        <h3 className="line-clamp-2 leading-snug font-semibold transition-colors group-hover:text-accent-text">
          {c.nama_lomba}
        </h3>
        <p className="truncate text-sm text-muted">{c.penyelenggara}</p>
        <p className="font-mono text-[11px] tracking-wide text-muted">DEADLINE {formatDate(c.deadline)}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="flex min-w-0 flex-wrap gap-1.5">
            <Badge>{c.kategori}</Badge>
            {c.tags[0] && <Badge>{c.tags[0]}</Badge>}
            {c.details?.mode && <Badge>{c.details.mode}</Badge>}
            <BiayaBadge biaya={c.biaya} />
            {/* Hanya Luar Negeri yang diberi badge: mayoritas lomba Indonesia, badge di semua card cuma jadi noise. */}
            {c.wilayah === "Luar Negeri" && <Badge>Luar Negeri</Badge>}
          </div>
          {/* Penanda aksi: seluruh card bisa diklik, ikon ini menegaskannya saat hover. */}
          <span
            aria-hidden
            className="hidden size-9 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors group-hover:border-accent group-hover:bg-accent group-hover:text-on-accent sm:grid"
          >
            <ArrowUpRight size={16} />
          </span>
        </div>
      </div>
    </button>
  );
}
