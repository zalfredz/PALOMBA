"""Antrean PALOMBA V2. Harian, /tambah, dan retry memakai pekerjaan yang sama."""
import logging
import time
from collections import Counter
from datetime import datetime, timezone

import config
import discovery
import extractor
import quota
import storage
import sources

log = logging.getLogger("pipeline")


def _now():
    return datetime.now(timezone.utc).isoformat()


def _rpc(name, **args):
    return storage.client().rpc("palomba_" + name, {"p_" + k: v for k, v in args.items()}).execute().data


def _enqueue(posts):
    # Trigger SQL membuat pekerjaan induk dalam transaksi yang sama. Jangan mengganti
    # urutan slide yang mungkin sudah dipakai salah satu cabang.
    rows = [{"link_ig": p["link_ig"], "payload": p} for p in posts]
    if rows:
        storage.client().table("raw_posts").upsert(
            rows, on_conflict="link_ig", ignore_duplicates=True
        ).execute()


def _event_id(link, name):
    table = storage.client().table("events")
    row = {"source_url": link, "name": name}
    return table.upsert(row, on_conflict="source_url,name").execute().data[0]["id"]


def _publish(job, today, stats):
    data, post = dict(job["candidate"]), job["post"]
    if data["deadline"] < today.isoformat():
        return "rejected", "Deadline sudah lewat"
    db = storage.client()
    data.pop("_evidence", None)
    matches = (db.table("competitions").select("id,deadline,biaya,penyelenggara,details,updated_at,link_ig")
               .eq("nama_key", storage.name_key(data["nama_lomba"])).gte("deadline", today.isoformat()).execute().data)
    if matches:
        old = next((r for r in matches if r["deadline"] == data["deadline"]), matches[0])
        if old["deadline"] != data["deadline"] or old["penyelenggara"].casefold() != data["penyelenggara"].casefold():
            return "review", "Konflik penyelenggara atau deadline dengan " + old["id"]
        if "Belum diketahui" not in (old["biaya"], data["biaya"]) and old["biaya"] != data["biaya"]:
            return "review", "Konflik biaya dengan " + old["id"]
        for key in ("nominal", "mata_uang", "penyisihan", "final", "tim_max"):
            prior, new = (old["details"] or {}).get(key), data.get("details", {}).get(key)
            if prior is not None and new is not None and prior != new:
                return "review", f"Konflik {key} dengan {old['id']}"
        official = bool(post.get("owner") and post["owner"] == data.get("organizer_ig")
                        and sources.settings().get("@"+post["owner"]) == "active")
        db.table("competition_evidence").upsert({"competition_id": old["id"], "source_url": post["link_ig"],
            "verified": official}, on_conflict="competition_id,source_url").execute()
        if official:
            d = old["details"] or {}
            extra = {k:v for k,v in data.get("details", {}).items() if k not in d}
            patch = {"details": {**d, **extra, "official_url": post["link_ig"]}}
            if old["biaya"] == "Belum diketahui":
                patch["biaya"] = data["biaya"]
            (db.table("competitions").update(patch).eq("id", old["id"])
             .eq("updated_at", old["updated_at"]).execute())
        return "duplicate", None
    if post.get("owner") and post["owner"] == data.get("organizer_ig") and sources.settings().get("@"+post["owner"]) == "active":
        data["details"]["official_url"] = post["link_ig"]
    parent = data.pop("event_name", "")
    if parent:
        data["event_id"] = _event_id(post["link_ig"], parent)
    # Pertahankan sumber yang benar-benar dilihat Vision, termasuk nomor slide aslinya.
    if not storage.save_competition(post, data, job_id=job["id"]):
        return "duplicate", None
    stats["added"] += 1
    stats["items"].append({**data, "link_ig": post["link_ig"], "engine": job["engine"]})
    return "done", None


def _drain(today, stats, link, deadline, started, lookup=False):
    while time.monotonic() < deadline:
        job = _rpc("claim", link=link, started=started)
        if not job:
            break
        engine, children, reason = job["engine"], [], None
        try:
            if job["branch"]:
                status, reason = _publish(job, today, stats)
            else:
                children, engine, reason = extractor.candidates(job["post"], today, lookup=lookup)
                if engine:
                    stats["engines"][engine] += 1
                status = "review" if reason else "done" if children else "rejected"
            if status in ("rejected", "duplicate"):
                stats[status] += 1
        except Exception as exc:
            status = "retry"
            reason = config.redact(exc)[:350]
            stats["no_poster" if isinstance(exc, storage.PosterError) else "errors"] += 1
            log.warning("Job %s percobaan %d gagal (%s)", job["id"], job["attempts"], type(exc).__name__)
        if not _rpc("finish", id=job["id"], claim=job["claim_id"], status=status,
                    reason=reason, engine=engine, children=children):
            raise RuntimeError("Klaim pekerjaan sudah berpindah ke runner lain")
    stats.update(_rpc("queue_counts", link=link, started=started))


def _capture(run_id, stats, completed):
    failures = []
    saved = set()
    runs = storage.client().table("scrape_runs")

    def persist(source, batch):
        if batch:
            known = storage.existing_links([p["link_ig"] for p in batch])
            stats["known"] += len(known)
            _enqueue([p for p in batch if p["link_ig"] not in known])
        if source == "serper" and "serper" in failures:
            return
        saved.add(source)
        runs.update({"completed_sources": sorted(saved)}).eq("id", run_id).execute()

    try:
        try:
            rates = sources.productivity()
        except Exception as exc:
            log.warning("Statistik sumber tidak tersedia (%s)", type(exc).__name__)
            rates = {}
        budget = quota.discovery_budget(completed, rates)
        if not budget:
            stats["deferred"] = True
            return
        posts = discovery.discover(budget=budget, on_batch=persist, failures=failures, completed=completed)
        stats["discovered"] = len(posts)
        stats["sources"].update(p["source"] for p in posts)
    except Exception as exc:
        # Gangguan discovery tidak boleh menghalangi retry postingan lama.
        stats["discovery_errors"] = max(1, len(failures))
        log.warning("Discovery gagal (%s), lanjutkan antrean lama", type(exc).__name__)
        return
    stats["discovery_errors"] = len(failures)
    if not failures:
        runs.update({"discovery_complete": True}).eq("id", run_id).execute()


def saved_sources(runs, run_id):
    return runs.select("completed_sources").eq("id", run_id).single().execute().data["completed_sources"]


def _manual(link, stats):
    storage.client().table("raw_posts").delete().eq("link_ig", link).lte("expires_at", _now()).execute()
    row = storage.client().table("raw_posts").select("id").eq("link_ig", link).limit(1).execute().data
    if row:
        return
    # Post V1 mungkin baru tersimpan sebagian. Deduplikasi dilakukan per cabang
    # setelah ekstraksi saat admin sengaja mengirim ulang link lama.
    post = discovery.fetch_post(link)
    if not post:
        stats["not_found"] = True
        return
    _enqueue([{**post, "source": "manual"}])
    stats["discovered"] = 1


def process(today, *, link=None, retry_only=False, force=False):
    mode = "manual" if link else "retry" if retry_only else "daily"
    runs = storage.client().table("scrape_runs")
    stats = dict(added=0, deleted=0, discovered=0, known=0, rejected=0, duplicate=0,
                 no_poster=0, errors=0, discovery_errors=0, sources=Counter(), engines=Counter(), items=[])
    completed = set()
    captured = False
    enabled, domains = sources.configure() if mode == "daily" else (set(), [])
    if mode == "daily":
        completed = {"hashtag", "akun", "serper"} - enabled
        if not force:
            previous = (runs.select("completed_sources").eq("mode", "daily")
                        .eq("run_date", today.isoformat()).execute().data)
            completed.update(s for r in previous for s in r["completed_sources"] if s in enabled)
            if previous and enabled <= completed and not _rpc("queue_counts", link=None)["pending"]:
                return None
        captured = enabled <= completed
    row = runs.insert({"run_date": today.isoformat(), "mode": mode}).execute().data[0]
    stop_at = time.monotonic() + (10 if link else 52) * 60
    status = "failed"
    try:
        if mode == "daily":
            stats["deleted"] = storage.cleanup_expired(today)
            _rpc("purge")
            if not captured and _rpc("discovery_lock", id=row["id"]):
                try:
                    _capture(row["id"], stats, completed)
                    if "serper" in saved_sources(runs, row["id"]):
                        sources.leads(domains, today)
                finally:
                    runs.update({"discovery_until": None}).eq("id", row["id"]).execute()
            elif not captured:
                stats["discovery_busy"] = True
            else:
                log.info("Discovery hari ini sudah selesai, hanya melanjutkan antrean")
        elif link:
            _manual(link, stats)
        _drain(today, stats, link, stop_at, row["started_at"], lookup="serper" in enabled)
        status = "partial" if any(stats.get(k) for k in (
            "discovery_busy", "pending", "review" if link else "new_reviews", "discovery_errors", "deferred", "not_found", "errors", "no_poster"
        )) else "success"
        stats["status"] = status
        return stats
    finally:
        report = {k: v for k, v in stats.items() if k != "items"}
        runs.update({"status": status, "finished_at": _now(), "stats": report}).eq("id", row["id"]).execute()


def manual_result(link, today):
    stats = process(today, link=link)
    if stats.get("not_found"):
        return "not_found", "Post tidak tersedia."
    if stats["pending"] or stats["review"]:
        return "partial", (f'{stats["added"]} ditambahkan, {stats["pending"]} menunggu, '
                           f'{stats["review"]} perlu review.')
    if stats["added"]:
        return "added", stats["items"]
    if stats["rejected"]:
        return "rejected", "Tidak ada lomba aktif yang lolos."
    return "duplicate", "Postingan ini sudah diproses."
