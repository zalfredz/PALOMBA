"""Orchestrator harian PALOMBA: cek idempotency -> cleanup H+1 -> discovery -> ekstraksi AI -> simpan -> laporan.

Contoh:
    python scraper/main.py --dry-run   # discovery + AI saja, tidak menulis/menghapus apa pun di Supabase
    python scraper/main.py --force     # abaikan status 'success' hari ini di scrape_logs
    python scraper/main.py --url https://www.instagram.com/p/XXXX/   # tambah 1 post manual (dipakai /tambah Discord)
    python scraper/main.py --refresh   # perbaiki poster kosong + hapus lomba expired (dipakai /refresh Discord)
"""
import argparse
import logging
import sys
from collections import Counter

import config
from discovery import discover
from extractor import extract

log = logging.getLogger("main")


def missing_env(dry_run):
    required = {"APIFY_API_TOKEN": config.APIFY_API_TOKEN,
                "GATER_API_KEY, GROQ_API_KEY, atau GEMINI_API_KEY": config.GATER_API_KEY or config.GROQ_API_KEY or config.GEMINI_API_KEY}
    if config.PIPELINE_V2 and not (config.GATER_API_KEY or config.GEMINI_API_KEY):
        return ["GATER_API_KEY atau GEMINI_API_KEY untuk Vision"]
    if not dry_run:
        required.update({"SUPABASE_URL": config.SUPABASE_URL,
                         "SUPABASE_SERVICE_ROLE_KEY": config.SUPABASE_SERVICE_ROLE_KEY})
    return [name for name, value in required.items() if not value]


def process(today, dry_run, use_db):
    import storage  # diimpor di sini supaya --dry-run tanpa kredensial Supabase tetap jalan

    stats = dict(added=0, deleted=0, discovered=0, known=0, rejected=0, duplicate=0, errors=0, no_poster=0,
                 sources=Counter(), engines=Counter(), items=[])
    if not dry_run:
        stats["deleted"] = storage.cleanup_expired(today)

    posts = discover()
    stats["discovered"] = len(posts)
    stats["sources"].update(p["source"] for p in posts)
    # Cek link_ig sebelum AI supaya kuota AI tidak habis untuk post yang sudah tersimpan.
    known = storage.existing_links([p["link_ig"] for p in posts]) if use_db else set()
    stats["known"] = len(known)
    new_posts = [p for p in posts if p["link_ig"] not in known]
    log.info("Ekstraksi AI untuk %d post baru (%d sudah ada di DB)...", len(new_posts), len(known))

    seen = set()
    for i, post in enumerate(new_posts, 1):
        tag = f"[{i}/{len(new_posts)}] {post['link_ig']}"
        try:
            items, reason, engine = extract(post, today)
            stats["engines"][engine] += 1
            if not items:
                stats["rejected"] += 1
                log.debug("%s ditolak: %s", tag, reason)
                continue
            for data in items:  # satu post bisa berisi beberapa lomba
                key = (storage.name_key(data["nama_lomba"]), data["deadline"])
                if key in seen or (use_db and storage.name_deadline_exists(data["nama_lomba"], data["deadline"])):
                    stats["duplicate"] += 1
                    log.debug("%s duplikat: %s", tag, data["nama_lomba"])
                    continue
                seen.add(key)
                # partial save: tiap lomba langsung di-commit, crash di tengah tidak menghapus yang sudah masuk
                target_post, target_data = _resolve_source(post, data) if not dry_run else (post, data)
                try:
                    if not dry_run and not storage.save_competition(target_post, target_data):
                        stats["duplicate"] += 1
                        continue
                except storage.PosterError as exc:
                    # Tanpa poster tidak disimpan; post ini dicoba lagi di run berikutnya (LOOKBACK_DAYS overlap).
                    stats["no_poster"] += 1
                    log.warning("%s dilewati, %s: %s", tag, exc, target_data["nama_lomba"])
                    continue
                stats["added"] += 1
                stats["items"].append({**target_data, "engine": engine, "link_ig": target_post["link_ig"],
                                       "posted_at": target_post.get("posted_at") or ""})
                log.debug("%s lolos: %s", tag, data["nama_lomba"])
        except Exception as exc:
            stats["errors"] += 1
            log.warning("%s error: %s", tag, config.redact(exc)[:200])

    if new_posts and stats["errors"] == len(new_posts):
        # Semua post error biasanya berarti layanan luar sedang down: tandai gagal agar jadwal cadangan mengulang.
        raise RuntimeError(f"Semua {len(new_posts)} post gagal diproses")
    return stats


def print_summary(today, stats, dry_run):
    fmt = lambda counter: " · ".join(f"{k} {v}" for k, v in sorted(counter.items())) or "-"
    lines = [
        "",
        f"=== PALOMBA {today}{' (dry-run, tidak ada yang ditulis)' if dry_run else ''} ===",
        f"Sumber      : {fmt(stats['sources'])}  =>  {stats['discovered']} post",
        f"Sudah di DB : {stats['known']}",
        f"Lolos AI    : {stats['added']}   (ditolak {stats['rejected']}, duplikat {stats['duplicate']}, "
        f"error {stats['errors']}, poster gagal {stats['no_poster']})",
        f"Engine      : {fmt(stats['engines'])}",
        f"Hapus H+1   : {stats['deleted']}",
    ]
    if stats["items"]:
        lines.append("Lomba" + (" (akan disimpan)" if dry_run else " baru") + ":")
        lines += [f"  [{it['kategori']}] {it['nama_lomba']} | {it['biaya']} | {it['deadline']} | {it['engine']}"
                  for it in stats["items"]]
    print("\n".join(lines) + "\n", flush=True)


def _resolve_source(post, data):
    """Jika post berupa kompilasi/carousel dan AI menemukan @organizer_ig, coba cari post & poster asli ($0 Apify)."""
    org_ig = data.get("organizer_ig")
    if not org_ig or len(post.get("images") or []) <= 1:
        return post, data
    import discovery
    resolved = discovery.resolve_original_post(org_ig, data["nama_lomba"], exclude_link=post["link_ig"])
    if not resolved:
        return post, data
    return {**post, "link_ig": resolved["link_ig"], "images": resolved["images"]}, {**data, "poster_slide": 1}


def add_single(url, today):
    """Tambah satu post manual. Return (status, detail): detail = daftar lomba tersimpan kalau 'added', selain itu alasan.

    Sengaja tidak menyentuh scrape_logs harian dan tidak menjalankan cleanup expired.
    """
    import discovery
    import storage

    link = discovery.normalize_post_url(url)
    if not link:
        return "invalid", "Link bukan post Instagram (format instagram.com/p/...). Reel dan Story belum didukung."
    if config.PIPELINE_V2:
        import pipeline
        return pipeline.manual_result(link, today)
    if storage.existing_links([link]):
        return "duplicate", "Link ini sudah ada di PALOMBA."
    post = discovery.fetch_post(link)
    if not post:
        return "not_found", "Post tidak bisa diambil: akun private, post dihapus, atau berupa Reel/video."
    items, reason, engine = extract(post, today)
    if not items:
        return "rejected", f"Ditolak AI: {reason}."
    added, dupes, no_poster = [], [], []
    for data in items:  # satu post bisa berisi beberapa lomba
        target_post, target_data = _resolve_source(post, data)
        try:
            if storage.name_deadline_exists(target_data["nama_lomba"], target_data["deadline"]) or not storage.save_competition(target_post, target_data):
                dupes.append(target_data["nama_lomba"])
            else:
                added.append({**target_data, "link_ig": target_post["link_ig"], "engine": engine})
        except storage.PosterError as exc:
            log.warning("Manual add %s dilewati: %s", target_data["nama_lomba"], exc)
            no_poster.append(target_data["nama_lomba"])
    if not added and no_poster:
        return "not_found", "Poster gagal diunduh/diupload setelah 3x percobaan, lomba tidak disimpan. Coba lagi nanti."
    if not added:
        names = ", ".join(f'"{n}"' for n in dupes)
        return "duplicate", f"Lomba {names} sudah ada di PALOMBA."
    return "added", added


def refresh_posters(today):
    """Isi ulang poster lomba aktif yang kosong. Return {fixed, failed, checked}."""
    import discovery
    import storage

    rows = storage.rows_missing_poster(today)
    stats = {"checked": len(rows), "fixed": 0, "failed": 0}
    if not rows:
        return stats
    posts = discovery.fetch_posts(sorted({r["link_ig"] for r in rows}))  # satu run Apify untuk semua link
    for row in rows:
        post = posts.get(row["link_ig"])
        try:
            if not post:
                raise storage.PosterError("post tidak bisa diambil (private/dihapus/Reel)")
            storage.set_poster(row["id"], *storage.upload_poster(post, row["nama_lomba"]))
            stats["fixed"] += 1
        except storage.PosterError as exc:
            stats["failed"] += 1
            log.warning("Poster %s masih gagal: %s", row["nama_lomba"], exc)
    return stats


def run_refresh():
    """Mode --refresh: perbaiki poster kosong + cleanup expired. Tidak menyentuh scrape_logs harian."""
    import notifier
    import storage

    missing = [name for name, value in {"APIFY_API_TOKEN": config.APIFY_API_TOKEN, "SUPABASE_URL": config.SUPABASE_URL,
               "SUPABASE_SERVICE_ROLE_KEY": config.SUPABASE_SERVICE_ROLE_KEY}.items() if not value]
    if missing:
        log.error("Env wajib belum diisi: %s", ", ".join(missing))
        return 2
    today = config.today_wib()
    try:
        stats = refresh_posters(today)
        stats["deleted"] = storage.cleanup_expired(today)
    except Exception as exc:
        log.exception("Refresh gagal")
        notifier.report_failure(f"Refresh: {type(exc).__name__}: {exc}")
        return 1
    log.info("Refresh selesai: %s", stats)
    notifier.report_refresh(stats, storage.count_active(today))
    return 0


def run_single(url):
    import notifier

    missing = missing_env(dry_run=False)
    if missing:
        log.error("Env wajib belum diisi: %s", ", ".join(missing))
        return 2
    try:
        status, detail = add_single(url, config.today_wib())
    except Exception as exc:
        log.exception("Manual add gagal")
        notifier.report_manual("error", url, f"{type(exc).__name__}: {exc}")
        return 1
    log.info("Manual add %s: %s", status, detail if status != "added" else [d["nama_lomba"] for d in detail])
    notifier.report_manual(status, url, detail)
    # Duplikat/ditolak bukan kegagalan sistem, jadi workflow tetap hijau; alasannya ada di Discord.
    return 0


def run(dry_run, force, retry_only=False):
    today = config.today_wib()
    log.info("PALOMBA scraper mulai | today_wib=%s dry_run=%s force=%s", today, dry_run, force)

    missing = [name for name in missing_env(dry_run) if not (retry_only and name == "APIFY_API_TOKEN")]
    if missing:
        log.error("Env wajib belum diisi: %s", ", ".join(missing))
        return 2

    use_db = bool(config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY)
    if dry_run and not use_db:
        log.warning("Supabase belum dikonfigurasi: dry-run tanpa cek duplikat ke DB")

    if not dry_run:
        import notifier
        import storage

    try:
        if config.PIPELINE_V2 and not dry_run:
            import pipeline
            stats = pipeline.process(today, force=force, retry_only=retry_only)
            if stats is None:
                log.info("Discovery selesai dan antrean kosong. Jadwal cadangan dilewati.")
                return 0
            print_summary(today, stats, False)
            log.info("V2 %s: %d tertunda, %d review, %d sumber gagal", stats["status"],
                     stats["pending"], stats["review"], stats["discovery_errors"])
            if not retry_only and not (stats["discovery_errors"] or stats.get("discovery_busy") or stats.get("deferred") or stats["pending"]):
                # Review manual tetap terlihat di scrape_runs dan Discord.
                rows = (storage.client().table("scrape_runs").select("stats").eq("mode", "daily")
                        .eq("run_date", today.isoformat()).execute().data)
                for key in ("added", "deleted"):
                    stats[key] = sum(r["stats"].get(key, 0) for r in rows)
                storage.log_run(today, "success", added=stats["added"], deleted=stats["deleted"])
            notifier.report_success(stats, storage.count_active(today))
            return 1 if stats["discovery_errors"] or stats["errors"] or stats["no_poster"] else 0
        if not dry_run:
            if not force and storage.already_succeeded(today):
                log.info("scrape_logs %s sudah 'success', run dihentikan (pakai --force untuk mengulang)", today)
                return 0
            storage.log_run(today, "running")
        stats = process(today, dry_run, use_db)
        print_summary(today, stats, dry_run)
        if not dry_run:
            storage.log_run(today, "success", added=stats["added"], deleted=stats["deleted"])
            notifier.report_success(stats, storage.count_active(today))
        return 0
    except Exception as exc:
        log.exception("Run gagal")
        if not dry_run and not config.PIPELINE_V2:
            try:
                storage.log_run(today, "failed", error=f"{type(exc).__name__}: {exc}")
            except Exception as log_exc:
                log.error("Gagal menulis scrape_logs: %s", config.redact(log_exc))
        if not dry_run:
            notifier.report_failure(f"{type(exc).__name__}: {exc}")
        return 1


def main():
    parser = argparse.ArgumentParser(description="PALOMBA daily Instagram competition scraper")
    parser.add_argument("--dry-run", action="store_true",
                        help="discovery + ekstraksi AI tanpa menulis/menghapus data di Supabase")
    parser.add_argument("--force", action="store_true", help="abaikan status 'success' hari ini di scrape_logs")
    parser.add_argument("--url", help="tambah satu post Instagram secara manual (tanpa scrape_logs & cleanup)")
    parser.add_argument("--refresh", action="store_true", help="perbaiki poster kosong + hapus lomba expired")
    parser.add_argument("--retry-only", action="store_true", help="V2: lanjutkan antrean tanpa discovery atau cleanup")
    args = parser.parse_args()
    config.setup_logging()
    if sum((args.dry_run, args.refresh, bool(args.url), args.retry_only)) > 1:
        parser.error("Pilih satu mode: --dry-run, --refresh, --url atau --retry-only")
    if args.retry_only and (not config.PIPELINE_V2 or args.force):
        parser.error("--retry-only membutuhkan PALOMBA_V2=1 dan tidak menerima --force")
    if args.dry_run and config.PIPELINE_V2:
        import pipeline
        import sources
        print("Simulasi V2 tanpa discovery, AI atau perubahan data")
        print("Sumber aktif", sorted(sources.configure()[0]))
        print("Antrean", pipeline._rpc("queue_counts", link=None))
        return
    if args.refresh:
        sys.exit(run_refresh())
    sys.exit(run_single(args.url) if args.url else run(args.dry_run, args.force, args.retry_only))


if __name__ == "__main__":
    main()
