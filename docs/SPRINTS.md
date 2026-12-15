# PALOMBA V2 · Rencana sprint

Pengguna awal adalah mahasiswa Fasilkom UI. Urutan keputusan adalah biaya tambahan Rp0 di luar GATER MAX Go Rp50.000/bulan, akurasi, cakupan, kemudahan admin, automasi, lalu kapasitas. Semua sprint dikerjakan bertahap. Status implementasi lokal berbeda dari status rilis.

## Status implementasi lokal

Keenam sprint sudah memiliki implementasi lokal. Belum rilis. Panduan operasi ada di [Aktivasi](AKTIVASI_V2.md).

| Sprint | Yang bisa ditinjau | Verifikasi sebelum rilis |
| --- | --- | --- |
| 1 | Antrean, lease, pemulihan per cabang, cleanup | Jalankan verifikasi di proyek Supabase uji |
| 2 | Vision, validasi, skor, bukti, review, kunci poster | Kalibrasi dengan poster asli sebelum publikasi otomatis |
| 3 | Reservasi, prioritas sumber, persetujuan, Google | Cocokkan biaya aktual, batas dan cakupan domain |
| 4 | Admin lokal, CRUD, audit, kuota, editor | Uji upload dan moderasi melalui Storage uji |
| 5 | 13 command, Worker dan Actions terenkripsi | Daftarkan ke server uji setelah workflow tersedia |
| 6 | Filter dan urutan baru, detail, timestamp, cabang terkait | Verifikasi data aktual lewat akses anonim |

## Sprint 1 · Fondasi dan pemulihan pekerjaan

- S1.1 Migrasi tambahan di Supabase. Pertahankan ID, URL, dan data publik lama. Batasi data mentah serta pekerjaan ke service role.
- S1.2 Simpan caption, URL gambar, waktu dan sumber selama maksimal 30 hari secara logis. Hapus fisik pada pemeliharaan berikutnya. Satu postingan bisa menghasilkan banyak cabang dari satu event.
- S1.3 Pisahkan ekstraksi postingan dari publikasi cabang. Antrean bertahan saat runner mati. Coba ulang kegagalan per pekerjaan maksimal tiga kali setelah percobaan awal. Kegagalan akhir masuk review.
- S1.4 Pisahkan jadwal cadangan dari discovery yang sudah selesai. Sediakan proses khusus retry tanpa mengambil ulang postingan.

**Kriteria selesai** — Jika tiga dari delapan cabang gagal disimpan, percobaan berikutnya hanya menerbitkan tiga cabang yang tertunda. Lima lainnya tetap utuh. Kegagalan parsial terlihat di laporan. Perintah manual dan terjadwal memakai antrean yang sama. Mode simulasi tidak mengubah data.

## Sprint 2 · Kualitas AI dan poster

- S2.1 GATER utama, jeda 10 menit setelah gangguan berulang, Gemini langsung sebagai cadangan. Groq opsional untuk teks jika key valid. Jangan kirim konten tidak tepercaya sebagai instruksi sistem.
- S2.2 Wajib Vision untuk carousel dan kompilasi. Pertahankan nomor slide meskipun beberapa unduhan gagal. Simpan satu poster dan kunci koreksi admin. Tinjau kecocokan judul per cabang.
- S2.3 Simpan deskripsi, biaya nominal dan mata uang, ukuran tim, individu/kelompok, tahap penyisihan dan final, lokasi, tingkat kompetisi, dan akun penyelenggara. Biaya tidak disebut → Belum diketahui. Gunakan deadline gelombang terakhir.
- S2.4 Pisahkan confidence dari relevansi. Skor awal 90+ boleh terbit hanya bila syarat wajib terpenuhi, 70–89 verifikasi, 50–69 review, di bawah 50 tolak. Cari sumber tambahan jika deadline hilang lalu review bila masih ambigu. Kalibrasi dengan contoh asli sebelum penerapan otomatis.
- S2.5 Gabungkan bukti lintas sumber, utamakan penyelenggara resmi. Konflik penting masuk review.

**Kriteria selesai** — Tidak ada cover yang dipilih hanya karena Vision gagal. Lomba hybrid berpenyisihan online tetap relevan walau final di luar Jabodetabek. Syarat jurusan, kampus, dan peserta terlihat.

## Sprint 3 · Anggaran dan perluasan sumber

- S3.1 Target discovery Apify US$0,20 per putaran dan US$3,20 per siklus. Jaga cadangan US$1,80 untuk kebutuhan lain. Batasi Serper 100 pencarian per bulan dari saldo sekali pakai. Simpan pemakaian, kegagalan dan token jika tersedia.
- S3.2 Prioritaskan sumber produktif berdasarkan sisa kuota dan hari. Pantau penggunaan seluruh jalur termasuk editor dan Discord. Jika kuota habis, tunda pekerjaan tanpa pembelian otomatis.
- S3.3 Instagram hashtag, akun kurasi, akun resmi dan Google. Saran sumber baru wajib persetujuan admin. Nilai akses gratis dan aturan tiap platform sebelum integrasi Devpost, Kaggle, Unstop, HackerEarth, CTFtime dan Codeforces. Pilih kompetisi besar, berhadiah atau dengan penyelenggara khusus.
- S3.4 Utamakan IT, Business, Esai/KTI. Terima bidang lain yang terbuka bagi mahasiswa Pacil. Lokasi jauh menurunkan prioritas bila penyisihan offline, bukan alasan otomatis untuk menolak.

**Kriteria selesai** — Setiap sumber dapat dijeda, ada perhitungan konsumsi tiap siklus, dan tidak ada permintaan berbayar di luar anggaran.

## Sprint 4 · Admin lokal

- S4.1 Dashboard lokal, hanya loopback, dengan proteksi origin dan sesi. Kredensial layanan tetap di backend. Satu launcher Windows.
- S4.2 CRUD lomba dan event, sembunyikan, review, editor poster, persetujuan sumber, koreksi dan catatan admin.
- S4.3 Pantau kuota, riwayat, statistik, jadwal dan jalankan ulang pekerjaan terpilih.

**Kriteria selesai** — Admin dapat menuntaskan satu review dari antrean sampai tayang, lalu melihat audit perubahan. Laptop mati tidak mematikan scraper terjadwal.

## Sprint 5 · Automasi dan Discord

- S5.1 Pertahankan /tambah dan /refresh. Tambahkan /status, /quota, /scrape, /retry dan /review.
- S5.2 /approve, /reject, /poster, /source, /hide, /delete. Batasi izin dan minta konfirmasi untuk hapus.
- S5.3 Live Status membedakan gagal, parsial, tertunda dan selesai. Tanggal ganjil, dua jadwal cadangan. Tidak ada pengecekan rutin ulang postingan sukses. Hapus data lomba dan poster expired.

**Kriteria selesai** — Perintah tercatat, tidak ada publikasi ganda, kegagalan proses terlihat, dan pekerjaan dapat dipulihkan dari Discord.

## Sprint 6 · Web publik

- S6.1 Pertahankan Palo, glowy trail, biru-merah, hijau neon untuk luar negeri, transisi dan headline.
- S6.2 Filter mode/tim/lokasi/tingkat, urutan relevansi, detail syarat dan tahapan, cabang terkait dalam event, tautan ke sumber resmi. Tampilkan waktu perubahan data yang sebenarnya.
- S6.3 Hanya konten terbit yang boleh dibaca publik. Tidak ada kontribusi pengguna maupun akses admin di website publik.

**Kriteria selesai** — Pencarian lama tetap berfungsi, kartu ringkas, detail lengkap di desktop dan HP. Periksa akses anonim, performa, dan perpindahan filter sebelum rilis.
