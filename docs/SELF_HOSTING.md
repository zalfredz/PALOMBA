# Self-Hosting & Adaptasi Stack

PALOMBA dirancang agar bagian **web** dan **pipeline ekstraksi** tidak terikat ke satu vendor saja. Kamu bisa memakai mode bawaan (tanpa backend), menyambungkan ke REST API buatan sendiri, atau menjalankan pipeline penuh dengan Supabase + AI.

## 1. Web dengan Backend Bebas (`NEXT_PUBLIC_API_URL`)

Jika kamu sudah memiliki backend sendiri (Express, FastAPI, Laravel, Go, PocketBase, Firebase, atau file JSON statis di CDN/GitHub Pages), cukup sediakan satu endpoint `GET` yang mengembalikan salah satu format berikut:

```json
{
  "syncedAt": "2026-12-15T08:00:00Z",
  "competitions": [
    {
      "id": "compfest-18-hackathon",
      "event_id": "evt-compfest-18",
      "nama_lomba": "COMPFEST 18 — Hackathon",
      "penyelenggara": "BEM Fasilkom UI",
      "kategori": "IT & Tech",
      "tags": ["Hackathon & Dev"],
      "peserta": ["Mahasiswa"],
      "biaya": "Gratis",
      "deadline": "2027-01-15",
      "wilayah": "Indonesia",
      "link_ig": "https://www.instagram.com/p/XXXX/",
      "poster_url": "https://cdn.example.com/posters/compfest.jpg",
      "posted_at": "2026-12-10T10:00:00Z",
      "created_at": "2026-12-10T10:05:00Z",
      "details": {
        "mode": "Hybrid",
        "tim": "Tim",
        "tim_min": 2,
        "tim_max": 4,
        "tingkat": "Nasional",
        "penyisihan": "Online",
        "final": "Offline",
        "lokasi_final": "Depok, Jawa Barat",
        "hadiah": "Total hadiah Rp35.000.000",
        "relevance": 95
      }
    }
  ]
}
```

Atur di `web/.env.local` lalu jalankan `npm run build`:

```env
NEXT_PUBLIC_API_URL=https://api.domainmu.com/competitions
```

Output build berada di `web/out/` dan bisa langsung di-host di Cloudflare Pages, Vercel, Netlify, GitHub Pages, atau Nginx.

## 2. Web + Pipeline Penuh dengan Supabase

1. Buat proyek Supabase baru.
2. Jalankan [supabase/schema.sql](../supabase/schema.sql) di **SQL Editor** untuk tabel dasar, lalu jalankan [supabase/migrations/20261215_pipeline_v2.sql](../supabase/migrations/20261215_pipeline_v2.sql) untuk fitur antrean, kuota, dan kolom detail V2.
3. Jalankan [supabase/verify_v2.sql](../supabase/verify_v2.sql) untuk memverifikasi RLS, isolasi tabel privat, dan skenario retry per cabang (otomatis `ROLLBACK` data simulasi).
4. Isi `web/.env.local` dengan `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY` (anon public key saja; jangan pernah menaruh `service_role` di frontend).
5. Untuk menjalankan pipeline scraper, salin `scraper/.env.example` ke `scraper/.env`, lengkapi kredensial backend (`SUPABASE_SERVICE_ROLE_KEY`, `APIFY_API_TOKEN`, dan minimal satu provider AI seperti Gemini/Groq/gateway OpenAI-compatible), lalu jalankan:

```bash
python scraper/main.py --dry-run
python scraper/main.py
```

## 3. Penjadwalan Otomatis (GitHub Actions)

Workflow contoh tersedia di [.github/workflows/daily-scrape.yml](../.github/workflows/daily-scrape.yml). Tambahkan secret yang dibutuhkan pada **Settings → Secrets and variables → Actions** di repositori GitHub milikmu, lalu set variable `PALOMBA_V2=1` (dan `AUTO_PUBLISH=0` selama masa kalibrasi).
