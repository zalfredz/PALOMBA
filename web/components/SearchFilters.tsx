"use client";

import { ChevronDown, Flame, Search, Sparkles, X } from "lucide-react";
import { useRef } from "react";
import { OPTIONS, KATEGORI, TAGS_BY_KATEGORI, WILAYAH, type Sort, type ViewState } from "@/lib/competitions";

function Chip({
  active,
  tone = "default",
  onClick,
  children,
}: {
  active: boolean;
  tone?: "default" | "red" | "green";
  onClick: () => void;
  children: React.ReactNode;
}) {
  const activeStyle =
    tone === "red"
      ? "border-red bg-red text-white"
      : tone === "green"
        ? "border-emerald-400 bg-emerald-400 text-zinc-950"
        : "border-accent bg-accent text-on-accent";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] active:scale-95 ${
        active ? activeStyle : "border-line bg-surface text-muted hover:border-line-strong hover:bg-sunken hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

export function SearchBar({
  query,
  showSubmit = true,
  onQuery,
  onSubmit,
  onFocusChange,
}: {
  query: string;
  showSubmit?: boolean;
  onQuery: (q: string) => void;
  onSubmit: () => void;
  onFocusChange?: (focused: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const iconButton = "grid size-11 cursor-pointer place-items-center rounded-full transition-[background-color,transform] active:scale-95";
  const padRight = showSubmit ? (query ? "pr-26" : "pr-15") : query ? "pr-14" : "pr-5 sm:pr-6";

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
        inputRef.current?.blur(); // tutup keyboard di mobile
      }}
      className="group relative"
    >
      <label htmlFor="search" className="sr-only">
        Cari lomba
      </label>
      <input
        ref={inputRef}
        id="search"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        placeholder="Cari lomba, penyelenggara"
        aria-keyshortcuts="/"
        className={`h-14 w-full rounded-full border border-line-strong bg-surface pl-5 sm:pl-6 ${padRight} text-base text-text shadow-[0_10px_30px_-20px_rgb(9_9_11/0.45)] transition-[box-shadow,border-color] placeholder:text-muted focus:border-accent-text focus:shadow-[0_16px_40px_-18px_rgb(9_9_11/0.4)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none`}
      />
      {(query || showSubmit) && (
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
          {query && (
            <button
              type="button"
              onClick={() => {
                onQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Hapus pencarian"
              className={`${iconButton} text-muted hover:bg-sunken hover:text-text`}
            >
              <X size={18} aria-hidden />
            </button>
          )}
          {showSubmit && (
            <button type="submit" aria-label="Cari" className={`${iconButton} bg-accent text-on-accent hover:bg-accent-hover`}>
              <Search size={19} strokeWidth={2.5} aria-hidden />
            </button>
          )}
        </div>
      )}
    </form>
  );
}

export function SortSelect({ sort, onSort }: { sort: Sort; onSort: (s: Sort) => void }) {
  return (
    <label className="inline-flex shrink-0 items-center gap-2 text-xs whitespace-nowrap text-muted">
      <span className="hidden sm:inline">Urutkan</span>
      <span className="relative inline-flex items-center">
        <select
          value={sort}
          onChange={(e) => onSort(e.target.value as Sort)}
          aria-label="Urutkan lomba"
          className="h-9 cursor-pointer appearance-none rounded-full border border-line bg-surface pr-8 pl-3.5 text-xs font-medium text-text transition-colors hover:border-line-strong hover:bg-sunken"
        >
          <option value="deadline">Deadline Terdekat</option>
          <option value="relevan">Paling Relevan</option>
          <option value="terbaru">Terbaru</option>
        </select>
        <ChevronDown size={13} aria-hidden="true" className="pointer-events-none absolute right-2.5 text-muted" />
      </span>
    </label>
  );
}

export function FilterBar({ view, onChange }: { view: ViewState; onChange: (patch: Partial<ViewState>) => void }) {
  const subTags = view.kategori ? (TAGS_BY_KATEGORI[view.kategori] ?? []) : [];

  return (
    <div className="flex flex-col gap-2.5">
      {/* Baris utama: Semua · 5 Bidang · Gratis & Mepet · Wilayah (center di desktop, scroll horizontal di HP) */}
      <div
        role="group"
        aria-label="Filter lomba"
        className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:justify-center lg:overflow-visible lg:px-0"
      >
        <Chip active={!view.kategori} onClick={() => onChange({ kategori: null, tag: null, all: true })}>
          Semua
        </Chip>
        {KATEGORI.map((k) => (
          <Chip
            key={k}
            active={view.kategori === k}
            onClick={() => onChange({ kategori: view.kategori === k ? null : k, tag: null })}
          >
            {k}
          </Chip>
        ))}
        <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />
        <Chip active={view.gratis} onClick={() => onChange({ gratis: !view.gratis })}>
          <Sparkles size={13} aria-hidden="true" /> Gratis
        </Chip>
        <Chip active={view.mepet} tone="red" onClick={() => onChange({ mepet: !view.mepet })}>
          <Flame size={13} aria-hidden="true" /> Mepet
        </Chip>
        <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />
        {WILAYAH.map((w) => (
          <Chip
            key={w}
            active={view.wilayah === w}
            tone={w === "Luar Negeri" ? "green" : "default"}
            onClick={() => onChange({ wilayah: view.wilayah === w ? null : w })}
          >
            {w}
          </Chip>
        ))}
      </div>

      <details className="mx-auto w-full max-w-2xl text-xs text-muted" open={!!(view.mode || view.tim || view.tingkat || view.lokasi) || undefined}>
        <summary className="mx-auto w-fit cursor-pointer py-1.5 font-medium hover:text-accent-text">Filter Lanjut</summary>
        <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
          {(Object.keys(OPTIONS) as (keyof typeof OPTIONS)[]).map(key => (
            <select key={key} aria-label={key} value={view[key] || ""}
              className="min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-text"
              onChange={e => onChange({ [key]: e.target.value, all: true })}>
              <option value="">{({mode:"Semua mode", tim:"Format peserta", tingkat:"Semua tingkat"})[key]}</option>
              {OPTIONS[key].map(v => <option key={v}>{v}</option>)}
            </select>
          ))}
          <input aria-label="Lokasi penyisihan atau final" placeholder="Cari kota" maxLength={80}
            className="min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-text"
            value={view.lokasi || ""} onChange={e => onChange({lokasi:e.target.value, all:true})} />
        </div>
      </details>

      {/* Baris Sub-bidang (tampil progresif saat sebuah kategori aktif) */}
      {view.kategori && subTags.length > 0 && (
        <div
          role="group"
          aria-label={`Sub-bidang ${view.kategori}`}
          className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:justify-center lg:overflow-visible lg:px-0"
        >
          <span className="mr-1 shrink-0 font-mono text-[11px] tracking-wider text-muted uppercase">Sub-bidang</span>
          <button
            type="button"
            aria-pressed={!view.tag}
            onClick={() => onChange({ tag: null })}
            className={`min-h-8 shrink-0 cursor-pointer rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              !view.tag
                ? "border-accent-text bg-tint text-accent-text"
                : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
            }`}
          >
            Semua
          </button>
          {subTags.map((tag) => (
            <button
              key={tag}
              type="button"
              aria-pressed={view.tag === tag}
              onClick={() => onChange({ tag: view.tag === tag ? null : tag })}
              className={`min-h-8 shrink-0 cursor-pointer rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                view.tag === tag
                  ? "border-accent-text bg-tint text-accent-text"
                  : "border-line bg-surface text-muted hover:border-line-strong hover:text-text"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
