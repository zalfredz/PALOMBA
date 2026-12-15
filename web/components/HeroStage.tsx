"use client";

import { ArrowUpRight, ChevronDown, Flame, Globe, LayoutGrid, Sparkles, Trophy } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  daysLeft,
  KATEGORI,
  TAGS_BY_KATEGORI,
  URGENT_DAYS,
  type Competition,
  type ViewState,
} from "@/lib/competitions";
import { ArenaCanvas } from "./ArenaCanvas";
import type { PandaAction } from "./panda/engine";
import { PixelPanda } from "./panda/PixelPanda";

const ROTATING_PHRASES = [
  "Ayo Lomba!",
  "Gas Hackathon!",
  "Sikat Case!",
  "Kejar KTI!",
  "NgeData Kuy!",
  "CTF Lah!",
];

export interface HeroStageProps {
  status: "loading" | "error" | "ready";
  competitions: Competition[];
  today: string;
  searchBar: ReactNode;
  isSearchFocused: boolean;
  onQuickNavigate: (patch: Partial<ViewState>) => void;
}

export function HeroStage({
  status,
  competitions,
  today,
  searchBar,
  isSearchFocused,
  onQuickNavigate,
}: HeroStageProps) {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [pandaAction, setPandaAction] = useState<PandaAction>("wave");
  const [actionNonce, setActionNonce] = useState(0);
  const [speech, setSpeech] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const speechTimerRef = useRef<number>(0);
  const tapCountRef = useRef(0);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  const stats = useMemo(() => {
    const urgent = competitions.filter((c) => daysLeft(c.deadline, today) <= URGENT_DAYS);
    const gratis = competitions.filter((c) => c.biaya === "Gratis");
    return {
      urgentCount: urgent.length,
      gratisCount: gratis.length,
    };
  }, [competitions, today]);

  // Kinetic headline rotator on line 2 (respects prefers-reduced-motion & tab visibility)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setPhraseIdx((i) => (i + 1) % ROTATING_PHRASES.length);
      }
    }, 3800);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => window.clearTimeout(speechTimerRef.current);
  }, []);

  // Close Pilih Bidang popover on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const handlePandaTap = () => {
    const count = tapCountRef.current++;
    const lines: Array<[string, PandaAction]> = [
      ["Semangat lomba!", "trophy"],
      ["AYO LOMBA!!", "cheer"],
      ["GAS LAPERR!!", "hop"],
      [stats.urgentCount > 0 ? `${stats.urgentCount} lomba mepet!` : "Gas daftar!", "hop"],
      [stats.gratisCount > 0 ? `${stats.gratisCount} lomba gratis!` : "Sikat pialanya!", "trophy"],
      ["Bawa pulang piala!", "trophy"],
      ["Cari tim yuk!", "wave"],
      ["Jangan wacana!", "cheer"],
    ];
    const [msg, act] = lines[count % lines.length];
    setPandaAction(act);
    setActionNonce((n) => n + 1);
    setSpeech(msg);
    window.clearTimeout(speechTimerRef.current);
    speechTimerRef.current = window.setTimeout(() => setSpeech(null), 2600);
  };

  const navigate = (patch: Partial<ViewState>) => {
    setMenuOpen(false);
    setPandaAction("hop");
    setActionNonce((n) => n + 1);
    onQuickNavigate(patch);
  };

  const persistentMood = status === "error" ? "confused" : isSearchFocused ? "focus" : "none";

  const chipBase =
    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-[background-color,border-color,transform] duration-200 active:scale-95";

  return (
    <section className="relative border-b border-line/70">
      {/* Background wrapper clipped independently so Pilih Bidang popover can overflow cleanly */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <ArenaCanvas />
        <div className="absolute inset-0 bg-[radial-gradient(48%_52%_at_50%_46%,rgba(9,9,11,0.42),transparent_80%),linear-gradient(to_bottom,transparent_76%,var(--bg))]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-5xl flex-col items-center px-4 pt-7 pb-10 text-center sm:pt-10 sm:pb-14">
        {/* PALO ON PIXEL CHAMPIONSHIP PODIUM */}
        <div className="relative mb-4 flex flex-col items-center sm:mb-5">
          {speech && (
            <div
              role="status"
              aria-live="polite"
              className="speech-pop absolute top-0 left-[calc(50%+2.5rem)] z-20 inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-line-strong bg-surface/95 px-2.5 py-1 font-mono text-[11px] font-semibold whitespace-nowrap text-text shadow-lg sm:top-1 sm:left-[calc(50%+3.25rem)] sm:px-3"
            >
              <Trophy size={11} className="shrink-0 text-red-text" aria-hidden="true" />
              {speech}
            </div>
          )}

          <button
            type="button"
            onClick={handlePandaTap}
            aria-label="Sapa maskot Palo"
            title="Klik Palo!"
            className="group relative z-10 -mb-2.5 cursor-pointer rounded-2xl transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2"
          >
            <PixelPanda
              action={pandaAction}
              actionNonce={actionNonce}
              persistent={persistentMood}
              width={156}
              height={96}
              cellSize={4}
              autoIdle
              trackPointer
            />
          </button>

          {/* 3-Step Pixel Championship Podium (2nd Blue | 1st Center | 3rd Red) */}
          <div aria-hidden="true" className="flex items-end gap-0.5 select-none">
            <div className="flex h-4 w-11 items-center justify-center rounded-tl-md border border-accent/50 bg-accent/20 font-mono text-[9px] font-bold text-accent-text">
              2
            </div>
            <div className="flex h-6 w-16 items-center justify-center rounded-t-md border border-line-strong/80 bg-surface font-mono text-[10px] font-bold text-text shadow-[0_6px_20px_-6px_rgba(37,99,235,0.5)]">
              #1
            </div>
            <div className="flex h-3.5 w-11 items-center justify-center rounded-tr-md border border-red/50 bg-red/20 font-mono text-[9px] font-bold text-red-text">
              3
            </div>
          </div>
        </div>

        {/* FIXED TWO-LINE HEADLINE WITH ROTATING SECOND LINE */}
        <h1 className="flex flex-col items-center gap-1.5 text-[2rem] leading-[1.08] font-bold tracking-tight sm:gap-2 sm:text-5xl lg:text-[3.75rem]">
          <span className="block whitespace-nowrap">Jangan Cuma Scroll.</span>
          <span className="flex h-[1.22em] items-center justify-center">
            <em
              key={phraseIdx}
              className="rotator-phrase relative inline-block pr-[0.06em] not-italic whitespace-nowrap"
            >
              {ROTATING_PHRASES[phraseIdx]}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 -bottom-1 h-[0.11em] -skew-x-12 rounded-full bg-linear-to-r from-accent via-accent-text to-red sm:-bottom-1.5"
              />
            </em>
          </span>
        </h1>

        {/* PROMINENT SEARCH BAR */}
        <div className="mt-6 w-full max-w-xl sm:mt-7">{searchBar}</div>

        {/* MINIMALIST CLASSIFIED QUICK-BAR + PILIH BIDANG POPOVER */}
        <div ref={menuWrapRef} className="relative mt-3.5 flex w-full max-w-xl flex-col items-center">
          <div
            role="group"
            aria-label="Filter cepat lomba"
            className="flex flex-wrap items-center justify-center gap-2 py-1"
          >
            <button
              type="button"
              onClick={() => navigate({ all: true })}
              className={`${chipBase} border-line bg-surface/85 text-muted backdrop-blur-sm hover:border-line-strong hover:bg-sunken hover:text-text`}
            >
              Semua
            </button>

            <button
              type="button"
              onClick={() => navigate({ gratis: true, all: true })}
              className={`${chipBase} border-accent/55 bg-tint text-accent-text hover:border-accent-text hover:bg-accent hover:text-on-accent`}
            >
              <Sparkles size={12} aria-hidden="true" />
              Gratis
            </button>

            <button
              type="button"
              onClick={() => navigate({ mepet: true, all: true })}
              className={`${chipBase} border-red/45 bg-red/12 text-red-text max-sm:border-[#ff647d] max-sm:bg-[#480f20] max-sm:font-semibold max-sm:text-[#ffb8c2] hover:border-red hover:bg-red hover:text-white`}
            >
              <Flame size={12} aria-hidden="true" />
              Mepet
            </button>

            <button
              type="button"
              onClick={() => navigate({ wilayah: "Luar Negeri", all: true })}
              className={`${chipBase} border-emerald-400/50 bg-emerald-500/12 text-emerald-300 hover:border-emerald-400 hover:bg-emerald-500 hover:text-zinc-950`}
            >
              <Globe size={12} aria-hidden="true" />
              Luar Negeri
            </button>

            <button
              type="button"
              aria-expanded={menuOpen}
              aria-haspopup="dialog"
              onClick={() => setMenuOpen((o) => !o)}
              className={`${chipBase} ${
                menuOpen
                  ? "border-accent-text bg-sunken text-text"
                  : "border-line-strong/80 bg-surface/92 text-text hover:border-accent-text/70 hover:bg-sunken"
              }`}
            >
              <LayoutGrid size={12} className="text-accent-text" aria-hidden="true" />
              Pilih Bidang
              <ChevronDown
                size={13}
                aria-hidden="true"
                className={`transition-transform duration-200 ${menuOpen ? "rotate-180" : ""}`}
              />
            </button>
          </div>

          {/* CLASSIFIED DIRECTORY POPOVER */}
          {menuOpen && (
            <div
              role="region"
              aria-label="Daftar bidang dan sub-bidang lomba"
              className="speech-pop absolute top-full z-30 mt-2 w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-line-strong/75 bg-surface/98 p-4 text-left shadow-[0_24px_60px_-18px_rgb(0_0_0/0.92)] backdrop-blur-xl sm:p-5"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                {KATEGORI.map((kat) => {
                  const subTags = TAGS_BY_KATEGORI[kat] ?? [];
                  const isFlagship = kat === "IT & Tech";
                  return (
                    <div
                      key={kat}
                      className={`flex flex-col gap-2 rounded-xl border p-3 ${
                        isFlagship
                          ? "border-accent/40 bg-tint/25 sm:col-span-2"
                          : "border-line/80 bg-sunken/45"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => navigate({ kategori: kat, tag: null, all: true })}
                        className="group inline-flex cursor-pointer items-center justify-between gap-2 text-left"
                      >
                        <span className="font-mono text-xs font-bold tracking-wide text-text uppercase group-hover:text-accent-text">
                          {kat}
                        </span>
                        <ArrowUpRight
                          size={13}
                          aria-hidden="true"
                          className="text-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-text"
                        />
                      </button>

                      <div className="flex flex-wrap gap-1.5">
                        {subTags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => navigate({ kategori: kat, tag, all: true })}
                            className="cursor-pointer rounded-full border border-line bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-accent-text/70 hover:bg-sunken hover:text-text"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
