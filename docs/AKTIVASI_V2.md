# Aktivasi PALOMBA V2

V2 masih di tahap implementasi lokal. Flag bawaan bernilai 0. Menyalin kode saja tidak menjalankan migrasi atau mengaktifkan antrean.

## Urutan rilis

1. Siapkan proyek Supabase pengujian yang sudah memiliki skema PALOMBA V1 dan bucket posters. Untuk instalasi baru gunakan `supabase/schema.sql` lebih dulu. Jangan mengulang seluruh skema V1 pada database yang sudah terisi.
2. Di SQL Editor proyek pengujian jalankan [migrasi V2](../supabase/migrations/20261215_pipeline_v2.sql) sebagai pemilik skema. Migrasi berjalan dalam satu transaksi. Jalankan [verify_v2.sql](../supabase/verify_v2.sql) sebagai query kedua. Simulasi delapan cabang diakhiri ROLLBACK. Harapkan hasil OK. Jangan menjalankan ulang schema.sql setelah migrasi karena skema lama mengubah kebijakan akses. Jangan taruh service role di web.
3. Dari root repo, pasang dependensi dengan `python -m pip install -r scraper/requirements.txt`. Arahkan `scraper/.env` ke proyek tersebut. Gunakan `PALOMBA_V2=1`, kredensial Supabase backend, Apify, dan minimal GATER atau Gemini. Serper opsional. Kosongkan webhook Discord selama pemeriksaan lokal.
4. Verifikasi hak baca anonim, poster manual, kasus delapan cabang dengan tiga gagal, runner terputus, dan pemulihan tanpa discovery. Bandingkan hasil dengan [kriteria sprint](SPRINTS.md).
5. Sesudah verifikasi, cadangkan data produksi dan jalankan migrasi pada proyek tujuan sebelum mengaktifkan runner baru. Rilis web yang mendukung biaya belum diketahui. Setelah kode workflow tersedia di GitHub, atur repository variable `PALOMBA_V2=1`. Biarkan `GROQ_ENABLED` kosong sampai key valid. Jangan menjalankan V1 dan V2 bersamaan.

## Cara menjalankan dari root repo

| Perintah | Dampak saat V2 aktif |
| --- | --- |
| `python scraper/main.py` | Membersihkan data, mengambil sumber yang belum selesai hari ini dan mengerjakan antrean. Jadwal cadangan berhenti jika semua sumber dan antrean sudah selesai. |
| `python scraper/main.py --retry-only` | Mengerjakan antrean siap proses tanpa Apify, Serper atau cleanup. Bisa memakai AI, mengunduh gambar, menerbitkan lomba dan memperbarui Discord. Tersedia juga sebagai input retry_only di Daily Scrape. |
| `python scraper/main.py --url URL_POST` | Mengambil satu post jika belum tersimpan, lalu memproses pekerjaan untuk link itu saja. |
| `python scraper/main.py --force` | Meminta semua sumber lagi dalam batas reservasi discovery. Pekerjaan selesai tidak diulang. |
| `python scraper/main.py --refresh` | Memperbaiki poster kosong dan menghapus lomba kedaluwarsa. Carousel tanpa pilihan slide yang pasti memerlukan editor. |
| `python scraper/main.py --dry-run` | Saat V2 aktif hanya membaca sumber dan antrean Supabase. Saat V1 aktif masih memakai API eksternal. |

## Membaca hasil

- `scrape_runs` menyimpan status tiap eksekusi, sumber yang sudah disimpan, dan statistik. Run yang dihentikan paksa bisa masih bertanda running. Hak pengerjaan job yang terputus habis setelah 15 menit.
- `raw_posts` menyimpan caption dan URL slide selama 30 hari. URL dari Instagram bisa kedaluwarsa lebih awal. Pembersihan harian menghapus postingan kedaluwarsa beserta pekerjaan dan review terkait. Lomba yang sudah terbit berdiri sendiri.
- `extraction_jobs` memiliki satu induk per post dan satu pekerjaan per cabang. Kegagalan sementara bisa dicoba lagi pada eksekusi berikutnya setelah minimal 10, 20, lalu 30 menit. Tidak ada timer yang menyalakan runner sendiri. Setelah empat percobaan, pekerjaan masuk review. Kasus ambigu bisa langsung masuk review.
- `scrape_logs` tetap melayani web lama. Selesainya proses otomatis dapat tercatat sebagai success meski masih ada review manusia. Lihat `scrape_runs` dan Discord untuk detail.
- `api_usage` menyimpan reservasi dan pemakaian AI jika tersedia. Reservasi tetap dihitung walaupun request gagal. Discovery V2 dibatasi US$0,20 per putaran, US$3,20 per siklus Apify dan 100 pencarian Serper per bulan WIB. Pengambilan manual, refresh dan editor saat V2 aktif berbagi batas terpisah US$1,80 per siklus. Pastikan editor juga menggunakan PALOMBA_V2=1. Batas tidak mencakup V1 atau aplikasi lain. Cadangan lokal Gemini adalah 480 request per hari Pacific. Penghitungan token memerlukan usage dari provider. Angka reservasi bukan tagihan aktual.

## Kalibrasi dan Sumber

- Pada tahap kalibrasi pertahankan `AUTO_PUBLISH=0`. Kandidat skor tinggi tetap masuk review. Periksa judul, slide, deadline, kelayakan, serta contoh negatif pada data asli. Setelah disetujui, set `AUTO_PUBLISH=1` di `scraper/.env` dan repository variables untuk mengizinkan cabang dengan skor minimal 90 dan seluruh syarat. Skor berdasarkan kelengkapan bukti, bukan persentase akurasi. Konflik diarahkan ke review.
- Masukkan `CURATED_ACCOUNTS` yang sama di lokal dan Actions. Akun yang disarankan masuk pending. Enam domain eksternal dimulai dalam keadaan paused. Setelah aktif, satu domain dipilih bergiliran per siklus pencarian Serper. Hasil berupa tautan privat untuk diperiksa, tidak ada crawling atau publikasi otomatis dari situs pihak ketiga. Pencarian bukti deadline dan domain memakai jatah yang sama. Status pending atau paused tidak memicu pencarian domain.

## Jika perlu kembali ke V1

Hentikan runner V2 terlebih dahulu. Ubah flag lokal dan GitHub menjadi 0. Biarkan tabel dan kolom baru tetap ada agar antrean bisa dilanjutkan saat V2 diaktifkan kembali. V1 tidak memproses antrean tersebut dan tidak menerapkan anggaran V2. Hindari refresh V1 untuk carousel yang belum ditinjau.

## Pencarian sumber di luar Instagram

Tahap ini membatasi pencarian ke tautan hasil Serper. Devpost, Unstop, dan HackerEarth belum memiliki izin atau konfigurasi integrasi langsung yang terverifikasi di proyek ini. [CTFtime](https://ctftime.org/api/) membatasi penggunaan API ke analisis dan aplikasi seluler. [Codeforces](https://codeforces.com/apiHelp/methods?locale=en) mendokumentasikan contest.list dan [Kaggle](https://github.com/Kaggle/kaggle-cli/blob/main/docs/competitions.md) menyediakan perintah daftar kompetisi. Data jadwal tidak selalu berisi poster resmi atau deadline pendaftaran. Periksa sumber dan hak penggunaan sebelum mengaktifkan integrasi langsung.
