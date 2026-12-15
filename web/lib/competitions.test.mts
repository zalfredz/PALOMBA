// Self-check logika filter & tanggal. Jalankan: npm test  (Node >= 22.18 membaca TypeScript langsung).
import assert from "node:assert/strict";
import {
  countdownLabel,
  daysLeft,
  EMPTY_FILTERS,
  filterAndSort,
  isResultsView,
  parseParams,
  prepare,
  todayWib,
  toSearch,
  type Competition,
} from "./competitions.ts";

const base: Competition = {
  id: "0",
  nama_lomba: "",
  penyelenggara: "",
  kategori: "Lainnya",
  tags: [],
  peserta: [],
  biaya: "Berbayar",
  deadline: "2026-12-20",
  link_ig: "",
  poster_url: null,
  posted_at: null,
  created_at: "2026-12-01T00:00:00Z",
  wilayah: "Indonesia",
};
const mk = (o: Partial<Competition>): Competition => ({ ...base, ...o });
const list = [
  mk({
    id: "a",
    nama_lomba: "UI/UX Fest",
    penyelenggara: "BEM Fasilkom",
    kategori: "IT & Tech",
    tags: ["UI/UX"],
    peserta: ["Mahasiswa"],
    biaya: "Gratis",
    deadline: "2026-12-15",
    posted_at: "2026-12-10T00:00:00Z",
  }),
  mk({
    id: "b",
    nama_lomba: "Lomba Esai",
    penyelenggara: "Hima UNRI",
    kategori: "Esai & KTI",
    tags: ["Esai"],
    peserta: ["Umum"],
    deadline: "2026-12-14",
    posted_at: "2026-12-12T00:00:00Z",
  }),
  mk({
    id: "c",
    nama_lomba: "Marketing Mini Case",
    kategori: "Business",
    tags: ["Business Case", "Marketing & Branding"],
    peserta: ["Mahasiswa"],
    deadline: "2026-12-30",
  }),
  mk({ id: "x", nama_lomba: "Sudah Lewat", deadline: "2026-12-12" }),
];
const ids = (r: Competition[]) => r.map((c) => c.id).join(",");
const today = "2026-12-13";

assert.equal(ids(filterAndSort(list, EMPTY_FILTERS, "deadline", today)), "b,a,c"); // expired hilang, deadline naik
assert.equal(ids(filterAndSort(list, EMPTY_FILTERS, "terbaru", today)), "b,a,c"); // posted_at turun, null pakai created_at
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, query: "fasilkom" }, "deadline", today)), "a"); // cari penyelenggara
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, query: "  esai " }, "deadline", today)), "b");
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, gratis: true }, "deadline", today)), "a");
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, mepet: true }, "deadline", today)), "b,a"); // <= H-5 saja
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, kategori: "IT & Tech", gratis: true }, "deadline", today)), "a");
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, kategori: "Business", tag: "Marketing & Branding" }, "deadline", today)), "c");
assert.equal(ids(filterAndSort(list, { ...EMPTY_FILTERS, kategori: "Business", gratis: true }, "deadline", today)), "");
const intl = [...list, mk({ id: "ln", wilayah: "Luar Negeri", deadline: "2026-12-25" })];
assert.equal(ids(filterAndSort(intl, { ...EMPTY_FILTERS, wilayah: "Luar Negeri" }, "deadline", today)), "ln");
assert.equal(ids(filterAndSort(intl, { ...EMPTY_FILTERS, wilayah: "Indonesia" }, "deadline", today)), "b,a,c");

// prepare(): lomba khusus pelajar dibuang, kategori lama dipetakan (Case -> Business, Video & Foto -> Lainnya), tags di-infer.
const prepared = prepare([
  mk({ id: "sma", peserta: ["Pelajar/SMA"] }),
  mk({ id: "mix", nama_lomba: "National Mini Case", kategori: "Case", peserta: ["Pelajar/SMA", "Mahasiswa"] }),
  mk({ id: "it", nama_lomba: "Datathon AI 2026", kategori: "IT & Tech", peserta: [] }),
  mk({ id: "vid", nama_lomba: "Short Movie Contest", kategori: "Video & Foto", peserta: ["Umum"] }),
]);
assert.equal(ids(prepared), "mix,it,vid");
assert.equal(prepared.find((c) => c.id === "mix")?.kategori, "Business");
assert.deepEqual(prepared.find((c) => c.id === "mix")?.tags, ["Business Case"]);
assert.deepEqual(prepared.find((c) => c.id === "it")?.tags, ["Data & AI"]);
assert.equal(prepared.find((c) => c.id === "vid")?.kategori, "Lainnya");
assert.deepEqual(prepared.find((c) => c.id === "vid")?.tags, ["Video & Foto"]);
assert.equal(prepare([{ ...mk({ id: "old" }), wilayah: undefined as unknown as string }])[0].wilayah, "Indonesia");

assert.equal(daysLeft("2026-12-13", today), 0);
assert.equal(daysLeft("2027-01-02", today), 20);
assert.equal(countdownLabel(0), "Hari Ini");
assert.equal(countdownLabel(5), "H-5");
// 20:00 UTC tanggal 12 = 03:00 WIB tanggal 13.
assert.equal(todayWib(new Date("2026-12-12T20:00:00Z")), "2026-12-13");
assert.equal(todayWib(new Date("2026-12-12T16:59:00Z")), "2026-12-12");

// URL state: round-trip, legacy Case -> Business, tag mengisi kategori induk, nilai asing diabaikan.
const v = {
  query: "esai & ui",
  kategori: "IT & Tech",
  tag: "UI/UX",
  gratis: true,
  mepet: true,
  wilayah: "Luar Negeri",
  all: false,
};
assert.deepEqual(parseParams(toSearch(v)), v);
assert.equal(toSearch({ ...v, query: "", kategori: null, tag: null, gratis: false, mepet: false, wilayah: null }), "");
assert.deepEqual(parseParams("?kategori=Case&tag=Business+Case"), {
  ...EMPTY_FILTERS,
  kategori: "Business",
  tag: "Business Case",
  all: false,
});
assert.deepEqual(parseParams("?tag=CTF+%26+Cyber"), {
  ...EMPTY_FILTERS,
  kategori: "IT & Tech",
  tag: "CTF & Cyber",
  all: false,
});
assert.deepEqual(parseParams("?kategori=Olahraga&gratis=yes&wilayah=Mars"), { ...EMPTY_FILTERS, all: false });
assert.equal(isResultsView(parseParams("?mepet=1")), true);
assert.equal(isResultsView(parseParams("?wilayah=Luar%20Negeri")), true);
assert.equal(isResultsView(parseParams("")), false);
assert.equal(isResultsView(parseParams("?semua=1")), true);
assert.equal(isResultsView(parseParams("?q=%20%20")), false);
const hybrid = parseParams("?mode=Hybrid&lokasi=Bali&tim=Tim&tingkat=Nasional");
assert.deepEqual(parseParams(toSearch(hybrid)), hybrid);
assert.equal(isResultsView(hybrid), true);
assert.equal(parseParams("?mode=Bogus").mode, undefined);
console.log("competitions.test: OK");
