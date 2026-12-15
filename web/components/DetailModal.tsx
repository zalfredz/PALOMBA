"use client";

import { ArrowUpRight, Maximize2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDate, type Competition } from "@/lib/competitions";
import { Badge, BiayaBadge, Countdown, Poster } from "./ui";

/** Native <dialog>: Esc, focus trap, dan kembali fokus ke pemicu sudah ditangani browser. */
export function DetailModal({
  competition: c, related, onRelated,
  today,
  onClose,
  onSelectKategori,
  onSelectTag,
}: {
  competition: Competition | null;
  related: Competition[];
  onRelated: (c: Competition) => void;
  today: string;
  onClose: () => void;
  onSelectKategori?: (kategori: string) => void;
  onSelectTag?: (kategori: string, tag: string) => void;
}) {
  const d = c?.details;
  const official = d?.official_url && /^https:\/\/www\.instagram\.com\/p\/[\w-]+\/$/.test(d.official_url) ? d.official_url : null;
  const size = [...new Set([d?.tim_min,d?.tim_max].filter(Boolean))].join("–");
  const fields = [
    ["Mode", [d?.mode,d?.tingkat].filter(Boolean).join(" · ")],
    ["Format", [d?.tim,size && size+" orang"].filter(Boolean).join(" · ")],
    ["Penyisihan", [d?.penyisihan,d?.lokasi].filter(Boolean).join(" · ")],
    ["Final", [d?.final,d?.lokasi_final].filter(Boolean).join(" · ")],
    ["Biaya", d?.nominal != null && [d.mata_uang,d.nominal.toLocaleString("id-ID")].filter(Boolean).join(" ")],
    ["Hadiah", d?.hadiah], ["Syarat", d?.syarat],
  ];
  const ref = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (c && !dialog.open) {
      dialog.showModal();
    }
    if (!c && dialog.open) {
      dialog.close();
    }
  }, [c]);

  const handleClose = () => {
    setZoomed(false);
    onClose();
  };

  return (
    <dialog
      ref={ref}
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
      aria-labelledby="detail-title"
      className="modal-pop m-auto w-[min(60rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-hidden rounded-2xl border border-line-strong/60 bg-surface p-0 text-text shadow-[0_32px_80px_-24px_rgb(0_0_0/0.92)]"
    >
      {c && (
        <div className="relative">
          {/* Subtle Pacil blue-red top accent hairline */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-linear-to-r from-accent/80 via-accent-text/60 to-red/80"
          />

          {/* Fullscreen Poster Zoom Overlay */}
          {zoomed && c.poster_url ? (
            <div className="relative flex max-h-[calc(100dvh-1.5rem)] min-h-[70dvh] flex-col items-center justify-center bg-black/95 p-4">
              <button
                type="button"
                onClick={() => setZoomed(false)}
                aria-label="Kembali ke detail"
                className="absolute top-3 right-3 z-20 grid size-10 cursor-pointer place-items-center rounded-full border border-line-strong bg-surface/90 text-text hover:bg-sunken"
              >
                <X size={18} aria-hidden />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={c.poster_url}
                alt={`Poster penuh ${c.nama_lomba}`}
                onClick={() => setZoomed(false)}
                className="max-h-[calc(100dvh-4.5rem)] max-w-full cursor-zoom-out rounded-lg object-contain"
              />
            </div>
          ) : (
            <div className="grid max-h-[calc(100dvh-1.5rem)] overflow-y-auto md:grid-cols-2">
              {/* POSTER STAGE with soft ambient blurred backdrop & click-to-zoom */}
              <div className="group relative aspect-[4/5] max-h-[55dvh] w-full overflow-hidden bg-sunken md:aspect-auto md:max-h-none md:min-h-[34rem]">
                {c.poster_url && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={c.poster_url}
                    alt=""
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl saturate-125"
                  />
                )}
                <Poster
                  src={c.poster_url}
                  alt={`Poster ${c.nama_lomba}`}
                  label={c.kategori}
                  sizes="(min-width: 768px) 480px, 100vw"
                  contain
                />
                {c.poster_url && (
                  <button
                    type="button"
                    onClick={() => setZoomed(true)}
                    aria-label="Perbesar poster"
                    className="absolute right-3 bottom-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-3 py-1.5 font-mono text-[11px] font-medium text-white backdrop-blur-md transition-[opacity,background-color] hover:bg-black/85 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                  >
                    <Maximize2 size={12} aria-hidden="true" /> Perbesar
                  </button>
                )}
              </div>

              {/* DETAIL CONTENT */}
              <div className="flex flex-col gap-5 p-6 sm:p-8">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {onSelectKategori ? (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectKategori(c.kategori);
                          ref.current?.close();
                        }}
                        className="cursor-pointer rounded-md transition-opacity hover:opacity-80"
                        title={`Filter bidang ${c.kategori}`}
                      >
                        <Badge>{c.kategori}</Badge>
                      </button>
                    ) : (
                      <Badge>{c.kategori}</Badge>
                    )}
                    {c.tags.map((t) =>
                      onSelectTag ? (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            onSelectTag(c.kategori, t);
                            ref.current?.close();
                          }}
                          className="cursor-pointer rounded-md transition-opacity hover:opacity-80"
                          title={`Filter sub-bidang ${t}`}
                        >
                          <Badge>{t}</Badge>
                        </button>
                      ) : (
                        <Badge key={t}>{t}</Badge>
                      ),
                    )}
                    <BiayaBadge biaya={c.biaya} />
                  </div>
                  <button
                    type="button"
                    onClick={() => ref.current?.close()}
                    aria-label="Tutup detail"
                    className="-mt-2 -mr-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line text-muted transition-colors hover:border-line-strong hover:bg-sunken hover:text-text"
                  >
                    <X size={17} aria-hidden />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <h2 id="detail-title" className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl">
                    {c.nama_lomba}
                  </h2>
                  <p className="text-sm text-muted sm:text-base">{c.penyelenggara}</p>
                </div>

                {d?.deskripsi && <p className="text-sm leading-relaxed text-muted">{d.deskripsi}</p>}
                <dl className="grid gap-3.5 border-y border-line py-5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="font-mono text-[11px] tracking-widest text-muted uppercase">Deadline</dt>
                    <dd className="flex items-center gap-2 font-medium">
                      {formatDate(c.deadline)}
                      <Countdown deadline={c.deadline} today={today} />
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="font-mono text-[11px] tracking-widest text-muted uppercase">Peserta</dt>
                    <dd className="flex flex-wrap justify-end gap-1.5">
                      {c.peserta.length ? (
                        c.peserta.map((p) => <Badge key={p}>{p}</Badge>)
                      ) : (
                        <span className="text-muted">Tidak disebutkan</span>
                      )}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="font-mono text-[11px] tracking-widest text-muted uppercase">Wilayah</dt>
                    <dd className="font-medium">{c.wilayah}</dd>
                  </div>
                  {fields.map(([label,value]) => value && (
                    <div key={String(label)} className="flex justify-between gap-4">
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="max-w-2/3 text-right wrap-anywhere">{value}</dd>
                    </div>
                  ))}
                </dl>
                {related.length > 0 && <div className="flex flex-wrap items-center gap-2 text-xs">
                  Cabang lain
                  {related.map(item => <button key={item.id} className="rounded-lg bg-tint px-3 py-2 text-accent-text"
                    onClick={() => onRelated(item)}>{item.nama_lomba}</button>)}
                </div>}
                {c.updated_at && <p className="text-xs text-muted">Diperbarui {new Date(c.updated_at).toLocaleString("id-ID", {
                  timeZone:"Asia/Jakarta", dateStyle:"medium",timeStyle:"short"
                })} WIB</p>}

                <div className="mt-auto flex flex-col gap-3">
                  <a
                    href={official || c.link_ig}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 text-base font-bold text-on-accent shadow-[0_14px_30px_-14px_rgba(37,99,235,0.65)] transition-[background-color,transform,box-shadow] hover:bg-accent-hover hover:shadow-[0_18px_36px_-14px_rgba(37,99,235,0.85)] active:scale-[0.98]"
                  >
                    {official ? "Instagram resmi" : "Gas ke Instagram"}
                    <ArrowUpRight
                      size={20}
                      strokeWidth={2.5}
                      aria-hidden
                      className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </a>
                  <p className="text-xs leading-relaxed text-muted">
                    Info diringkas otomatis dari postingan. Cek syarat dan tanggal resmi di Instagram penyelenggara.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
