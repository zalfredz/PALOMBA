<div align="center">

# PALOMBA

**Jangan cuma scroll. Ayo lomba.**

Direktori lomba mahasiswa yang terklasifikasi rapi, cepat dicari, dan didampingi
**Palo** — maskot pixel-art prosedural yang bereaksi terhadap pencarianmu.

[![CI](https://img.shields.io/badge/CI-Tests%20%26%20Build-2563eb?style=flat)](.github/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-11131a?logo=nextdotjs)](https://nextjs.org)
[![Python](https://img.shields.io/badge/Python-3.12%2B-2563eb?logo=python&logoColor=white)](https://www.python.org)
[![Zero-Config Demo](https://img.shields.io/badge/Mode-Zero--Config%20Demo-10b981)](#coba-sekarang-tanpa-backend)
[![License: MIT](https://img.shields.io/badge/License-MIT-e11d48)](LICENSE)

[**Coba Tanpa Backend**](#coba-sekarang-tanpa-backend) ·
[**Bebas Ganti Stack**](#mode-data-dan-bebas-ganti-stack) ·
[**Arsitektur**](#arsitektur) ·
[**Dokumentasi**](#dokumentasi)

</div>

<table>
  <tr>
    <td><img src="docs/screenshots/landing.png" alt="Landing page PALOMBA dengan maskot Palo, Bayer-dither biru-merah, dan marquee poster" width="440"></td>
    <td><img src="docs/screenshots/bidang.png" alt="Popover klasifikasi Pilih Bidang dengan cabang IT & Tech, Business, dan bidang lainnya" width="440"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/search.png" alt="Halaman pencarian dengan filter kategori, sub-bidang, Filter Lanjut, dan Palo bebas berkeliling" width="440"></td>
    <td><img src="docs/screenshots/detail.png" alt="Modal detail lomba lengkap dengan poster blur ambient, syarat, tahapan, dan cabang terkait" width="440"></td>
  </tr>
</table>

## Tentang

**PALOMBA (Pacil Lomba)** awalnya dibangun untuk mahasiswa Fakultas Ilmu
Komputer Universitas Indonesia yang sering kesulitan menyaring informasi lomba
yang tersebar di feed Instagram—deadline tersembunyi di slide carousel, biaya
tidak jelas, atau tercampur dengan webinar dan iklan.

Repositori publik ini memuat dua komponen inti yang bisa dijalankan terpisah
maupun bersama:

- **Web App (`web/`)**: antarmuka Next.js 16 (static export) yang **langsung
  berjalan tanpa Supabase, tanpa database, dan tanpa API key** lewat dataset
  demo bawaan, sekaligus mendukung adapter REST JSON atau Supabase.
- **Arsitektur Pipeline Scraper (`scraper/` + `supabase/`)**: pipeline
  pengambilan info lomba berbasis Python dengan penyimpanan data mentah
  (*scrape once, process multiple times*), ekstraksi AI teks & Vision berjenjang
  dengan *circuit breaker*, validasi kecocokan poster carousel, penilaian
  kepercayaan (*confidence scoring*), dan batas anggaran API.

Prinsip desainnya: langsung fungsional dari halaman pertama, kontras dark mode
WCAG AA, zero bloat (animasi Canvas 2D & SVG ditulis prosedural tanpa library
animasi berat), serta patuh penuh pada `prefers-reduced-motion`.

## Fitur

| Area | Yang bisa dilakukan |
| --- | --- |
| Landing stage | Maskot **Palo** prosedural di Canvas 2D (ekspresi, animasi ngoding/ngopi/joget/tidur/trophy), latar Bayer-dither biru–merah, *glowing pointer trail*, dan headline rotasi |
| Klasifikasi bidang | 5 bidang utama (**IT & Tech**, **Business**, **Esai & KTI**, **Poster & Infografis**, **Lainnya**) beserta 15 sub-bidang terkurasi via popover **Pilih Bidang** |
| Pencarian & filter | Filter cepat (`Semua`, `Gratis`, `Mepet <= H-5`, `Luar Negeri`), sub-bidang progresif, **Filter Lanjut** (mode, tim, tingkat, lokasi), dan urutan (deadline / terbaru / relevan) |
| Sinkronisasi URL | Seluruh status pencarian & filter disimpan di query string (`?q=&kategori=&tag=&gratis=1&mepet=1&...`) sehingga hasil mudah dibagikan |
| Detail lomba | Modal `<dialog>` native dengan latar poster blur lembut, zoom poster penuh, tahapan penyisihan/final, nominal biaya, syarat, serta tautan antar cabang dalam satu event |
| Companion interaktif | Palo berkeliling acak di tepi bawah halaman pencarian, melakukan aktivitas random, dan merespons kontekstual saat diklik |
| Pipeline ekstraksi AI | *Scrape once, process multiple times* dengan antrean per cabang (*smart retry*), fallback multi-provider AI, validasi poster Vision, dan manajemen kuota API |

## Coba sekarang (tanpa backend)

Prasyarat: [Node.js](https://nodejs.org/) 20 atau 22+. **Tidak butuh akun
Supabase, tidak butuh `.env`, dan tidak butuh API key.**

```bash
git clone https://github.com/<username>/PALOMBA.git
cd PALOMBA/web
npm install
npm run dev
```

Buka `http://localhost:3000`. Tanpa file `.env.local`, PALOMBA otomatis masuk
ke **Demo Mode** dengan 14 lomba contoh (termasuk event multi-cabang dan poster
SVG offline) yang deadline-nya selalu relatif terhadap tanggal hari ini—jadi
tidak pernah kedaluwarsa.

Membuat build statis siap host di Cloudflare Pages, Vercel, Netlify, atau GitHub Pages:

```bash
npm run build
# Output statis tersedia di web/out/
```

## Mode data dan bebas ganti stack

Seluruh pengambilan data frontend dipusatkan di
[web/lib/data-source.ts](web/lib/data-source.ts). Kamu bebas memakai stack
backend apa pun tanpa mengubah komponen UI:

| Mode | Cara mengaktifkan | Cocok untuk |
| --- | --- | --- |
| **Demo (default)** | Tanpa konfigurasi env, atau `NEXT_PUBLIC_DATA_SOURCE=demo` | Mencoba lokal, portofolio, pengembangan UI |
| **Custom REST / JSON** | Set `NEXT_PUBLIC_API_URL=https://...` di `web/.env.local` | Backend sendiri (Express, FastAPI, Go, Laravel, PocketBase, file JSON statis) |
| **Supabase** | Set `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Menjalankan bersama pipeline scraper & skema Postgres di repo ini |

Format JSON yang diterima `NEXT_PUBLIC_API_URL` dan panduan self-hosting lengkap
ada di [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

## Arsitektur

```mermaid
flowchart LR
  subgraph Discovery["Pipeline Scraper (Opsional · Python)"]
    SRC["Instagram Hashtag & Akun<br/>+ Google Search"] --> Q["Budget & Quota Guard"]
    Q --> RAW[("Raw Posts<br/>(30 hari)")]
    RAW --> AI["AI Extractor<br/>Text → Vision Fallback"]
    AI --> VAL["Validasi, Confidence<br/>& Poster Match"]
    VAL --> DB[("Database / JSON API<br/>(Supabase / Stack Bebas)")]
  end

  subgraph Frontend["Web Publik (Next.js 16 Static Export)"]
    DS["data-source.ts<br/>Demo / REST / Supabase"] --> DOM["competitions.ts<br/>Filter, Sort, URL State"]
    DOM --> UI["HeroStage · Marquee<br/>SearchFilters · DetailModal"]
    UI --> GFX["Canvas 2D Engine<br/>Palo · ArenaCanvas · GlowTrail"]
  end

  DB -. opsional .-> DS
```

- **Logika murni terpisah dari UI.** Normalisasi kategori, inferensi sub-tag,
  filter/sortir, tanggal WIB, dan serialisasi URL ada di
  [web/lib/competitions.ts](web/lib/competitions.ts) tanpa dependensi React,
  sehingga bisa diuji langsung oleh Node.
- **Scrape once, process multiple times.** Di sisi pipeline, data mentah post
  disimpan terpisah dari publikasi cabang lomba (`extraction_jobs`). Bila satu
  cabang dalam carousel gagal, percobaan ulang hanya memproses cabang yang
  terhenti tanpa memanggil ulang scraper sumber.
- **Zero heavy motion runtime.** Maskot pixel-art, latar Bayer-dither, kursor
  glowing, dan transisi diagonal semuanya menggunakan Canvas 2D, SVG, dan Web
  Animations API dengan *auto-pause* saat tab tidak aktif atau di luar viewport.

```text
PALOMBA/
├── web/                        Frontend Next.js 16 + React 19 + Tailwind CSS v4
│   ├── app/                    Layout, global CSS motion system, favicon SVG
│   ├── components/
│   │   ├── panda/              Engine pixel-art Palo (state machine & Canvas 2D renderer)
│   │   ├── ArenaCanvas.tsx     Latar Bayer-dither orbital biru–merah prosedural
│   │   ├── ArenaTransition.tsx Transisi sweep diagonal antar tampilan
│   │   ├── GlowTrail.tsx       Pointer cahaya dinamis Catmull-Rom SVG
│   │   ├── HeroStage.tsx       Hero, podium Palo, headline rotasi, popover Pilih Bidang
│   │   ├── PandaCompanion.tsx  Companion Palo berkeliling acak di halaman pencarian
│   │   ├── SearchFilters.tsx   Search bar, chip kategori, sub-bidang, Filter Lanjut
│   │   ├── CompetitionCard.tsx Kartu lomba 4:5 dengan countdown & badge
│   │   ├── DetailModal.tsx     Modal detail <dialog> native + zoom poster + cabang terkait
│   │   └── Marquee.tsx         Marquee poster multi-baris CSS
│   ├── lib/
│   │   ├── competitions.ts     Domain filter, sort, URL sync, & inferensi sub-tag
│   │   ├── data-source.ts      Adapter pluggable: Demo / Custom REST JSON / Supabase
│   │   └── demo-data.ts        Dataset demo bawaan dengan deadline dinamis
│   └── public/demo-posters/    14 poster SVG bawaan (100% offline)
├── scraper/                    Arsitektur pipeline ekstraksi Python (opsional)
│   ├── discovery.py            Pengambilan sumber & normalisasi URL post
│   ├── extractor.py            Ekstraksi teks & Vision multi-provider + circuit breaker
│   ├── quality.py              Skor confidence, relevansi, dan validasi cabang
│   ├── pipeline.py             Orkestrasi antrean V2 & smart retry per cabang
│   ├── quota.py                Reservasi anggaran & pencatatan pemakaian API
│   ├── sources.py              Prioritas & pengelolaan sumber
│   ├── storage.py              Dedup, kompresi poster JPEG, & penyimpanan
│   └── main.py                 CLI orchestrator (--dry-run, --retry-only, --url, --force)
├── supabase/                   Skema SQL opsional & migrasi V2 + RLS
└── docs/                       Panduan self-hosting, spesifikasi sprint, & screenshot
```

## Pengujian

Seluruh pengujian berjalan **100% offline** tanpa API key atau koneksi database:

```bash
# Web: unit test domain, ESLint, dan static export build
cd web
npm test
npm run lint
npm run build

# Scraper: sintaks & seluruh self-check pipeline offline
cd ..
pip install -r scraper/requirements.txt
python -m py_compile scraper/*.py
python scraper/test_pipeline.py
python scraper/test_v2.py
```

GitHub Actions menjalankan seluruh pemeriksaan di atas pada setiap push dan
pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Privasi dan keamanan

- **Mode Demo tidak mengirim permintaan keluar.** Seluruh data dan poster SVG
  dibundel lokal di dalam aplikasi.
- **Kunci rahasia terisolasi di backend.** Frontend hanya membaca data publik
  (endpoint anonim atau `anon` key read-only). `service_role` dan API key
  scraper tidak pernah masuk ke bundle web.
- **RLS memisahkan data publik dan operasional.** Pada skema Supabase opsional,
  tabel `raw_posts`, `extraction_jobs`, `scrape_runs`, dan `api_usage` terkunci
  khusus backend; akses anonim hanya membaca lomba berstatus terbit.

## Dokumentasi

| Topik | Dokumen |
| --- | --- |
| Self-hosting & adaptasi ke stack backend lain | [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) |
| Roadmap & spesifikasi arsitektur V2 | [docs/SPRINTS.md](docs/SPRINTS.md) |
| Panduan aktivasi pipeline V2 | [docs/AKTIVASI_V2.md](docs/AKTIVASI_V2.md) |
| Skema database & migrasi SQL | [supabase/schema.sql](supabase/schema.sql) · [20261215_pipeline_v2.sql](supabase/migrations/20261215_pipeline_v2.sql) |

## Lisensi

Dirilis di bawah lisensi [MIT](LICENSE). Bebas digunakan, dimodifikasi, dan
diadaptasi ke stack pilihanmu.
