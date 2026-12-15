// Logika murni (tanpa import) supaya bisa diuji langsung dengan Node: lihat competitions.test.mts.

export const OPTIONS = {
  mode: ["Online", "Offline", "Hybrid"],
  tim: ["Individu", "Tim", "Bebas"],
  tingkat: ["Kampus", "Regional", "Nasional", "Internasional"],
} as const;
type Details = Partial<Record<keyof typeof OPTIONS | "deskripsi" | "syarat" | "lokasi" | "lokasi_final" |
  "penyisihan" | "final" | "mata_uang" | "hadiah" | "official_url", string>> &
  { nominal?: number; tim_min?: number; tim_max?: number; relevance?: number };
export type Competition = {
  details?: Details;
  event_id?: string | null;
  updated_at?: string;
  organizer_ig?: string | null;
  id: string;
  nama_lomba: string;
  penyelenggara: string;
  kategori: string;
  tags: string[];
  peserta: string[];
  biaya: string;
  deadline: string; // YYYY-MM-DD
  link_ig: string;
  poster_url: string | null;
  posted_at: string | null;
  created_at: string;
  wilayah: string; // "Indonesia" | "Luar Negeri"
};

// Urutan = urutan bidang di web. "Business" mencakup business case, mini case, marketing case, business plan, dkk.
export const KATEGORI = ["IT & Tech", "Business", "Esai & KTI", "Poster & Infografis", "Lainnya"] as const;

export const TAGS_BY_KATEGORI: Record<string, readonly string[]> = {
  "IT & Tech": ["Hackathon & Dev", "UI/UX", "Data & AI", "CTF & Cyber", "Competitive Prog"],
  Business: ["Business Case", "Business Plan", "Marketing & Branding"],
  "Esai & KTI": ["Esai", "KTI & Paper"],
  "Poster & Infografis": ["Poster", "Infografis"],
  Lainnya: ["Debat & Speech", "Video & Foto", "Desain & Seni"],
};

export const WILAYAH = ["Indonesia", "Luar Negeri"] as const;

export type Filters = {
  mode?: string;
  tim?: string;
  tingkat?: string;
  lokasi?: string;
  query: string;
  kategori: string | null;
  tag: string | null;
  gratis: boolean;
  mepet: boolean;
  wilayah: string | null;
};

export type Sort = "deadline" | "terbaru" | "relevan";

export const EMPTY_FILTERS: Filters = {
  query: "",
  kategori: null,
  tag: null,
  gratis: false,
  mepet: false,
  wilayah: null,
};

export const URGENT_DAYS = 5;

const WIB = "Asia/Jakarta";

/** Tanggal hari ini di WIB, format YYYY-MM-DD (en-CA kebetulan memakai format ISO). */
export function todayWib(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: WIB }).format(now);
}

export function daysLeft(deadline: string, today: string): number {
  return Math.round((Date.parse(deadline) - Date.parse(today)) / 86_400_000);
}

export function countdownLabel(days: number): string {
  return days <= 0 ? "Hari Ini" : `H-${days}`;
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(isoDate),
  );
}

export function formatSynced(timestamp: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: WIB,
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(timestamp)) + " WIB";
}

function normalizeKategori(raw: string | null | undefined): string {
  if (!raw) return "Lainnya";
  if (raw === "Case" || raw === "Bisnis") return "Business";
  return (KATEGORI as readonly string[]).includes(raw) ? raw : "Lainnya";
}

/** Cari kategori induk dari sebuah sub-tag (atau null jika tag tidak dikenal). */
export function kategoriForTag(tag: string | null): string | null {
  if (!tag) return null;
  for (const k of KATEGORI) {
    if (TAGS_BY_KATEGORI[k].includes(tag)) return k;
  }
  return null;
}

const TAG_PATTERNS: Record<string, Array<[string, RegExp]>> = {
  "IT & Tech": [
    ["UI/UX", /\b(ui\s*\/?\s*ux|ux\s*design|product\s*design)\b/i],
    ["Data & AI", /\b(data\s*science|data\s*analy\w*|machine\s*learning|deep\s*learning|ai|big\s*data|data\s*mining|datathon)\b/i],
    ["CTF & Cyber", /\b(ctf|capture\s*the\s*flag|cyber\w*|security|infosec|pentest\w*)\b/i],
    ["Competitive Prog", /\b(competitive\s*prog\w*|cp|algoritma|icpc|coding\s*comp\w*)\b/i],
    ["Hackathon & Dev", /\b(hackathon|web\s*dev\w*|app\s*dev\w*|mobile\s*dev\w*|software|game\s*dev\w*|iot|robot\w*)\b/i],
  ],
  Business: [
    ["Marketing & Branding", /\b(marketing|brand\w*|advertis\w*|pr|copywrit\w*|campaign)\b/i],
    ["Business Plan", /\b(business\s*plan|bpc|startup|pitch\w*|bmc|entrepre\w*)\b/i],
    ["Business Case", /\b(business\s*case|bcc|mini\s*case|case\s*comp\w*|case\s*study|consulting)\b/i],
  ],
  "Esai & KTI": [
    ["KTI & Paper", /\b(lkti|kti|karya\s*tulis|paper|ilmiah|olimpiade)\b/i],
    ["Esai", /\b(esai|essay|opini|artikel|cerpen)\b/i],
  ],
  "Poster & Infografis": [
    ["Infografis", /\b(infografis|infographic\w*)\b/i],
    ["Poster", /\b(poster)\b/i],
  ],
  Lainnya: [
    ["Debat & Speech", /\b(debat\w*|pidato|speech|orasi|story\s*telling)\b/i],
    ["Video & Foto", /\b(video|film|short\s*movie|foto\w*|photo\w*|reels|konten|sinematografi)\b/i],
    ["Desain & Seni", /\b(ilustrasi|komik|lukis|fashion|desain|design|seni)\b/i],
  ],
};

/** Tebak sub-tag ringan dari judul lomba untuk data lama yang belum punya kolom tags di DB. */
export function inferTags(nama: string, kategori: string): string[] {
  const rules = TAG_PATTERNS[kategori] ?? [];
  const found: string[] = [];
  for (const [tag, re] of rules) {
    if (re.test(nama)) found.push(tag);
  }
  return found.slice(0, 2);
}

/** Siapkan data dari DB untuk PALOMBA yang khusus mahasiswa:
 *  - buang lomba yang hanya untuk Pelajar/SMA;
 *  - normalisasi kategori lama (Case/Bisnis -> Business, dll.) & lengkapi sub-tag. */
export function prepare(list: Array<Omit<Competition, "tags"> & { tags?: string[] | null }>): Competition[] {
  return list
    .filter((c) => !(c.peserta.length === 1 && c.peserta[0] === "Pelajar/SMA"))
    .map((c) => {
      const kategori = normalizeKategori(c.kategori);
      const allowed = TAGS_BY_KATEGORI[kategori] ?? [];
      const rawTags = Array.isArray(c.tags) ? c.tags.filter((t) => allowed.includes(t)) : [];
      const tags = rawTags.length ? allowed.filter((t) => rawTags.includes(t)) : inferTags(c.nama_lomba, kategori);
      return {
        ...c,
        kategori,
        tags,
        wilayah: (WILAYAH as readonly string[]).includes(c.wilayah) ? c.wilayah : "Indonesia",
      };
    });
}

export function filterAndSort(list: Competition[], filters: Filters, sort: Sort, today: string): Competition[] {
  const q = filters.query.trim().toLowerCase();
  const result = list.filter(
    (c) =>
      c.deadline >= today && // expired disembunyikan seketika; scraper baru menghapusnya di run berikutnya (H+1)
      (!q ||
        c.nama_lomba.toLowerCase().includes(q) ||
        c.penyelenggara.toLowerCase().includes(q) ||
        c.tags.some((t) => t.toLowerCase().includes(q))) &&
      (!filters.kategori || c.kategori === filters.kategori) &&
      (!filters.tag || c.tags.includes(filters.tag)) &&
      (!filters.mode || c.details?.mode === filters.mode) &&
      (!filters.tim || c.details?.tim === filters.tim || c.details?.tim === "Bebas") &&
      (!filters.tingkat || c.details?.tingkat === filters.tingkat) &&
      (!filters.lokasi || [c.details?.lokasi, c.details?.lokasi_final].some(l => l?.toLowerCase().includes(filters.lokasi!.toLowerCase()))) &&
      (!filters.gratis || c.biaya === "Gratis") &&
      (!filters.mepet || daysLeft(c.deadline, today) <= URGENT_DAYS) &&
      (!filters.wilayah || c.wilayah === filters.wilayah),
  );
  const newest = (c: Competition) => c.posted_at ?? c.created_at;
  return result.sort((a, b) =>
    sort === "relevan"
      ? (b.details?.relevance ?? 0) - (a.details?.relevance ?? 0) || a.deadline.localeCompare(b.deadline)
      : sort === "deadline"
      ? a.deadline.localeCompare(b.deadline) || newest(b).localeCompare(newest(a))
      : newest(b).localeCompare(newest(a)),
  );
}

/** State tampilan yang disimpan di URL (?q=&kategori=&tag=&gratis=1&mepet=1&wilayah=&semua=1). */
export type ViewState = Filters & { all: boolean };

export function parseParams(search: string): ViewState {
  const p = new URLSearchParams(search);
  const rawKat = p.get("kategori");
  const mappedKat = rawKat === "Case" || rawKat === "Bisnis" ? "Business" : rawKat;
  let kategori = mappedKat && (KATEGORI as readonly string[]).includes(mappedKat) ? mappedKat : null;

  const rawTag = p.get("tag");
  const tagParent = kategoriForTag(rawTag);
  let tag: string | null = null;
  if (rawTag && tagParent) {
    if (!kategori) kategori = tagParent;
    if (kategori === tagParent) tag = rawTag;
  }

  const wilayah = p.get("wilayah");
  return {
    ...Object.fromEntries(Object.entries(OPTIONS).filter(([key, values]) =>
      (values as readonly string[]).includes(p.get(key) ?? "")).map(([key]) => [key, p.get(key)])),
    ...(p.get("lokasi") ? { lokasi: p.get("lokasi")!.slice(0, 80) } : {}),
    query: p.get("q") ?? "",
    kategori,
    tag,
    gratis: p.get("gratis") === "1",
    mepet: p.get("mepet") === "1",
    wilayah: wilayah && (WILAYAH as readonly string[]).includes(wilayah) ? wilayah : null,
    all: p.get("semua") === "1",
  };
}

export function toSearch(v: ViewState): string {
  const p = new URLSearchParams();
  if (v.query) p.set("q", v.query);
  if (v.kategori) p.set("kategori", v.kategori);
  if (v.tag) p.set("tag", v.tag);
  if (v.gratis) p.set("gratis", "1");
  if (v.mepet) p.set("mepet", "1");
  if (v.wilayah) p.set("wilayah", v.wilayah);
  for (const key of ["mode","tim","tingkat","lokasi"] as const) {
    if (v[key]) p.set(key, v[key]);
  }
  if (v.all) p.set("semua", "1");
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Mode hasil (grid + filter bar) aktif kalau ada pencarian, filter, atau user minta lihat semua. */
export function isResultsView(v: ViewState): boolean {
  return !!(v.mode || v.tim || v.lokasi || v.tingkat) || v.all || v.query.trim() !== "" || !!v.kategori || !!v.tag || v.gratis || v.mepet || !!v.wilayah;
}
