"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  EMPTY_FILTERS,
  filterAndSort,
  isResultsView,
  parseParams,
  todayWib,
  toSearch,
  type Competition,
  type Sort,
  type ViewState,
} from "@/lib/competitions";
import { loadData, type DataSourceMode } from "@/lib/data-source";
import { ArenaTransition } from "./ArenaTransition";
import { CompetitionCard } from "./CompetitionCard";
import { DetailModal } from "./DetailModal";
import { GlowTrail } from "./GlowTrail";
import { HeroStage } from "./HeroStage";
import { Marquee } from "./Marquee";
import { Navbar } from "./Navbar";
import { PandaCompanion } from "./PandaCompanion";
import { PixelPanda } from "./panda/PixelPanda";
import { FilterBar, SearchBar, SortSelect } from "./SearchFilters";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; competitions: Competition[]; syncedAt: string | null; today: string; mode: DataSourceMode };

// Marquee sengaja full-bleed; konten lain dibatasi lebarnya.
const container = "mx-auto w-full max-w-6xl px-4";

const pillButton =
  "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-surface px-5 text-sm font-medium transition-colors hover:bg-sunken";

// URL adalah sumber kebenaran filter (bisa dibagikan). Dibaca langsung dari window.location, bukan
// useSearchParams, karena hook itu di-update dalam transition sehingga input pencarian bisa tertinggal.
const URL_EVENT = "palomba:url";

function subscribeUrl(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(URL_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(URL_EVENT, onChange);
  };
}

function writeUrl(view: ViewState) {
  window.history.replaceState(null, "", window.location.pathname + toSearch(view));
  window.dispatchEvent(new Event(URL_EVENT));
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface/40 px-6 py-12 text-center">
      <PixelPanda persistent="confused" autoIdle={false} trackPointer={false} width={116} height={74} cellSize={4} />
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-x-3 gap-y-8 max-[339px]:grid-cols-1 sm:gap-x-5 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="aspect-[4/5] rounded-2xl bg-sunken motion-safe:animate-pulse" />
          <div className="h-4 w-4/5 rounded bg-sunken motion-safe:animate-pulse" />
          <div className="h-3 w-1/2 rounded bg-sunken motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

function MarqueeSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-4 overflow-hidden py-3">
      {[0, 1].map((r) => (
        <div key={r} className="flex gap-4">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="aspect-[4/5] w-40 shrink-0 rounded-2xl bg-sunken motion-safe:animate-pulse sm:w-52" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function Home() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [sort, setSort] = useState<Sort>("deadline");
  const [selected, setSelected] = useState<Competition | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  // Ketikan di landing page ditahan di draft supaya tidak langsung pindah halaman sebelum Enter / klik Cari.
  const [draftQuery, setDraftQuery] = useState("");

  // Stepped diagonal sweep transition for Landing <-> Results switches
  const [transitionKey, setTransitionKey] = useState(0);
  const pendingActionRef = useRef<(() => void) | null>(null);

  // Server (build) selalu merender beranda; setelah hydrate React memakai URL asli tanpa hydration error.
  const search = useSyncExternalStore(subscribeUrl, () => window.location.search, () => "");
  const view = useMemo(() => parseParams(search), [search]);
  const update = useCallback((patch: Partial<ViewState>) => writeUrl({ ...view, ...patch }), [view]);
  const query = useDeferredValue(view.query);
  const resultsView = isResultsView(view);

  const runTransition = useCallback((fn: () => void) => {
    pendingActionRef.current = fn;
    setTransitionKey((k) => k + 1);
  }, []);

  const handleTransitionMidpoint = useCallback(() => {
    const fn = pendingActionRef.current;
    pendingActionRef.current = null;
    fn?.();
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  useEffect(() => {
    let cancelled = false;
    // "Hari ini" dihitung di browser saat data dimuat, bukan saat build (halaman ini static export).
    const today = todayWib();
    loadData(today)
      .then((d) => !cancelled && setState({ status: "ready", ...d, today }))
      .catch((e: unknown) => !cancelled && setState({ status: "error", message: e instanceof Error ? e.message : String(e) }));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Shortcut "/" untuk fokus ke pencarian, kecuali sedang mengetik atau modal terbuka.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable='true']");
      if (typing || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      document.getElementById("search")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ready = state.status === "ready" ? state : null;
  const active = useMemo(
    () => (ready ? filterAndSort(ready.competitions, EMPTY_FILTERS, "deadline", ready.today) : []),
    [ready],
  );
  const results = useMemo(
    () => (ready ? filterAndSort(ready.competitions, { ...view, query }, sort, ready.today) : []),
    [ready, view, query, sort],
  );

  const openWithTransition = useCallback(
    (patch: Partial<ViewState>) => {
      if (resultsView) {
        update(patch);
      } else {
        runTransition(() => {
          const nextQuery = patch.query !== undefined ? patch.query : draftQuery.trim();
          writeUrl({ ...view, ...patch, query: nextQuery });
        });
      }
    },
    [draftQuery, resultsView, runTransition, update, view],
  );

  const goHome = useCallback(() => {
    const apply = () => {
      setDraftQuery("");
      writeUrl({ ...EMPTY_FILTERS, all: false });
      setSort("deadline");
    };
    if (resultsView) runTransition(apply);
    else apply();
  }, [resultsView, runTransition]);

  const resetFilters = useCallback(() => {
    runTransition(() => {
      setDraftQuery("");
      writeUrl({ ...EMPTY_FILTERS, all: true });
      setSort("deadline");
    });
  }, [runTransition]);

  const searchBar = (
    <SearchBar
      query={resultsView ? view.query : draftQuery}
      showSubmit={!resultsView}
      onQuery={(q) => {
        if (resultsView) update({ query: q });
        else setDraftQuery(q);
      }}
      onSubmit={() => openWithTransition({ query: (resultsView ? view.query : draftQuery).trim(), all: true })}
      onFocusChange={setSearchFocused}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <GlowTrail />
      <ArenaTransition triggerKey={transitionKey} onMidpoint={handleTransitionMidpoint} />

      <Navbar syncedAt={ready?.syncedAt ?? null} status={state.status} mode={ready?.mode} onHome={goHome} />

      <main className="relative flex w-full flex-1 flex-col gap-8 pb-20">
        {resultsView && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[30rem] overflow-hidden">
            {/* Subtle dual-tone Pacil ambient spotlight that adapts gently to active filter */}
            <div
              className={`absolute inset-0 transition-opacity duration-500 ${
                view.mepet
                  ? "bg-[radial-gradient(58%_70%_at_50%_-10%,rgba(225,29,72,0.24),transparent_72%),radial-gradient(40%_55%_at_16%_10%,rgba(37,99,235,0.12),transparent_70%)]"
                  : view.gratis || view.kategori === "IT & Tech"
                    ? "bg-[radial-gradient(58%_70%_at_50%_-10%,rgba(37,99,235,0.24),transparent_72%),radial-gradient(40%_55%_at_84%_10%,rgba(225,29,72,0.12),transparent_70%)]"
                    : "bg-[radial-gradient(48%_68%_at_32%_-8%,rgba(37,99,235,0.20),transparent_70%),radial-gradient(48%_68%_at_68%_-8%,rgba(225,29,72,0.18),transparent_70%)]"
              }`}
            />
            <div className="results-dot-grid absolute inset-0" />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-b from-transparent to-bg" />
          </div>
        )}

        {resultsView ? (
          <section className="view-enter relative mx-auto w-full max-w-2xl px-4 pt-8 sm:pt-10">{searchBar}</section>
        ) : (
          <HeroStage
            status={state.status}
            competitions={active}
            today={ready?.today ?? ""}
            searchBar={searchBar}
            isSearchFocused={searchFocused}
            onQuickNavigate={openWithTransition}
          />
        )}

        {state.status === "loading" && !resultsView && <MarqueeSkeleton />}

        {state.status === "error" && (
          <div className={container}>
            <Notice title="Data lomba gagal dimuat">
              <p className="max-w-md text-sm text-muted">Periksa koneksi internet lalu coba lagi.</p>
              <button
                type="button"
                className={pillButton}
                onClick={() => {
                  setState({ status: "loading" });
                  setReloadKey((k) => k + 1);
                }}
              >
                <RotateCcw size={16} aria-hidden /> Coba lagi
              </button>
            </Notice>
          </div>
        )}

        {ready &&
          !resultsView &&
          (active.length ? (
            <section aria-labelledby="open-title" className="flex flex-col gap-1">
              <div className={container}>
                <h2 id="open-title" className="flex items-center gap-3 font-mono text-xs tracking-widest text-muted uppercase">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-red" />
                  Sedang buka · {active.length} lomba
                  <span aria-hidden className="h-px flex-1 bg-line" />
                </h2>
              </div>
              <Marquee competitions={active} today={ready.today} onSelect={setSelected} />
            </section>
          ) : (
            <div className={container}>
              <Notice title="Belum ada lomba aktif">
                <p className="text-sm text-muted">Data diperbarui otomatis. Cek lagi nanti.</p>
              </Notice>
            </div>
          ))}

        {resultsView && state.status !== "error" && (
          <section aria-labelledby="results-title" className={`view-enter relative ${container} flex flex-col gap-5`}>
            <FilterBar view={view} onChange={update} />
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 pb-2.5">
              <h2 id="results-title" className="font-mono text-xs text-muted" aria-live="polite">
                {ready ? `${results.length} lomba` : "Memuat…"}
              </h2>
              <div className="flex items-center gap-2">
                <SortSelect sort={sort} onSort={setSort} />
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:bg-sunken hover:text-text"
                >
                  <RotateCcw size={13} aria-hidden /> Reset
                </button>
              </div>
            </div>

            {!ready && <GridSkeleton />}
            {ready &&
              (results.length ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-8 max-[339px]:grid-cols-1 sm:gap-x-5 lg:grid-cols-3 xl:grid-cols-4">
                  {results.map((c) => (
                    <CompetitionCard key={c.id} c={c} today={ready.today} onSelect={setSelected} />
                  ))}
                </div>
              ) : (
                <Notice title="Tidak ada lomba yang cocok">
                  <p className="text-sm text-muted">Coba kata kunci lain atau longgarkan filternya.</p>
                </Notice>
              ))}
          </section>
        )}
      </main>

      <footer className="relative border-t border-line px-4 py-6 text-center font-mono text-xs text-muted">
        <div aria-hidden="true" className="footer-pixel-rule pointer-events-none absolute inset-x-0 -top-px h-px" />
        PALOMBA - ALz
      </footer>

      {resultsView && <PandaCompanion />}

      <DetailModal
        competition={selected}
        related={active.filter(item => selected?.event_id && item.event_id === selected.event_id && item.id !== selected.id)}
        onRelated={setSelected}
        today={ready?.today ?? ""}
        onClose={() => setSelected(null)}
        onSelectKategori={(kategori) => openWithTransition({ kategori, tag: null, all: true })}
        onSelectTag={(kategori, tag) => openWithTransition({ kategori, tag, all: true })}
      />
    </div>
  );
}
