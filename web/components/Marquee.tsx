"use client";

import type { CSSProperties } from "react";
import type { Competition } from "@/lib/competitions";
import { Countdown, Poster } from "./ui";

// Satu salinan harus lebih lebar dari layar (14 x ~224px = ~3100px, menutup layar 2560px) agar ujung track tak terlihat.
const MIN_PER_ROW = 14;
const SECONDS_PER_POSTER = 5;

type Slot = { c: Competition; copy: boolean; key: string };

function buildRows(list: Competition[]): Slot[][] {
  // Baris ditambah hanya kalau lomba cukup banyak; kalau tidak, poster yang sama tampil berdekatan.
  const rowCount = list.length >= 24 ? 3 : list.length >= 8 ? 2 : 1;
  return Array.from({ length: rowCount }, (_, r) => {
    const own = list.filter((_, i) => i % rowCount === r);
    const slots: Slot[] = own.map((c) => ({ c, copy: false, key: c.id }));
    // Baris pendek diulang supaya tidak ada celah kosong; salinan tidak bisa difokus (lihat render).
    for (let n = 1; slots.length < MIN_PER_ROW; n++) {
      slots.push(...own.map((c) => ({ c, copy: true, key: `${c.id}-${n}` })));
    }
    return slots;
  });
}

export function Marquee({
  competitions,
  today,
  onSelect,
}: {
  competitions: Competition[];
  today: string;
  onSelect: (c: Competition) => void;
}) {
  const rows = buildRows(competitions);
  return (
    <section aria-label="Poster lomba aktif" className="flex flex-col gap-4">
      {rows.map((slots, r) => (
        <div key={r} className="marquee-row overflow-hidden">
          <div
            className="marquee-track flex w-max"
            style={
              {
                "--marquee-duration": `${slots.length * SECONDS_PER_POSTER}s`,
                animationDirection: r % 2 ? "reverse" : "normal",
              } as CSSProperties
            }
          >
            {/* Dua salinan identik untuk loop -50%. Salinan tetap bisa diklik mouse (separuh waktu justru salinan
                yang terlihat), tapi aria-hidden + tabIndex -1 supaya keyboard & screen reader tidak dobel. */}
            {[0, 1].map((half) => (
              <div key={half} className="marquee-half flex gap-4 py-3 pr-4" aria-hidden={half === 1 || undefined}>
                {slots.map(({ c, copy, key }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelect(c)}
                    tabIndex={copy || half === 1 ? -1 : undefined}
                    aria-hidden={copy || undefined}
                    data-copy={copy || undefined}
                    aria-label={`${c.nama_lomba}, ${c.penyelenggara}`}
                    className="group relative aspect-[4/5] w-40 shrink-0 overflow-hidden rounded-2xl bg-sunken shadow-[0_12px_28px_-18px_rgb(9_9_11/0.7)] ring-1 ring-line transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1.5 hover:scale-[1.02] hover:shadow-[0_24px_40px_-20px_rgb(9_9_11/0.75)] sm:w-52"
                  >
                    <Poster src={c.poster_url} alt="" label={c.kategori} sizes="208px" />
                    {/* Scrim gelap di bawah: fungsional, supaya judul putih tetap terbaca di atas poster apa pun. */}
                    <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-1.5 bg-linear-to-t from-black/90 via-black/60 to-transparent p-3 pt-14 text-left">
                      <Countdown deadline={c.deadline} today={today} />
                      <span className="line-clamp-2 text-[13px] leading-snug font-semibold text-white">{c.nama_lomba}</span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
