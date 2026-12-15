"""Akses Supabase: idempotency scrape_logs, cleanup H+1, dedup, upload poster, dan simpan lomba."""
import hashlib
import logging
import re
import time
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from io import BytesIO
from uuid import uuid4

from PIL import Image, ImageOps
from postgrest.exceptions import APIError
from supabase import create_client

import config
from discovery import download_image

log = logging.getLogger("storage")

CHUNK = 50  # filter .in_() masuk ke query string URL, jadi dipecah supaya URL tidak kepanjangan


@lru_cache(maxsize=1)
def client():
    return create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY)


def name_key(nama):
    # Harus sama dengan kolom generated nama_key di supabase/schema.sql.
    return re.sub(r"[^a-z0-9]", "", nama.lower())


def already_succeeded(run_date):
    rows = client().table("scrape_logs").select("status").eq("run_date", run_date.isoformat()).execute().data
    return bool(rows) and rows[0]["status"] == "success"


def log_run(run_date, status, added=0, deleted=0, error=None):
    client().table("scrape_logs").upsert({
        "run_date": run_date.isoformat(),
        "status": status,
        "items_added": added,
        "items_deleted": deleted,
        "error_message": config.redact(error)[:2000] if error else None,
        "executed_at": datetime.now(timezone.utc).isoformat(),
    }, on_conflict="run_date").execute()


def cleanup_expired(today):
    """Hapus lomba yang deadline-nya sudah lewat (deadline < today - CLEANUP_AFTER_DAYS) beserta posternya."""
    cutoff = (today - timedelta(days=config.CLEANUP_AFTER_DAYS)).isoformat()
    if config.PIPELINE_V2:
        deleted = 0
        while True:
            rows = client().table("competitions").select("id").lt("deadline", cutoff).limit(CHUNK).execute().data
            if not rows:
                break
            deleted += len(client().table("competitions").delete().lt("deadline", cutoff)
                           .in_("id", [r["id"] for r in rows]).execute().data)
        flush_posters()
        return deleted
    rows = client().table("competitions").select("id, poster_path").lt("deadline", cutoff).execute().data
    deleted = 0
    for i in range(0, len(rows), CHUNK):
        chunk = rows[i:i + CHUNK]
        paths = [r["poster_path"] for r in chunk if r.get("poster_path")]
        # File dihapus dulu: kalau gagal, baris DB masih ada dan run berikutnya mencoba lagi (tidak ada file yatim).
        if paths:
            client().storage.from_(config.POSTER_BUCKET).remove(paths)
        client().table("competitions").delete().in_("id", [r["id"] for r in chunk]).execute()
        deleted += len(chunk)
    log.info("Cleanup H+%d (deadline < %s): %d lomba dihapus", config.CLEANUP_AFTER_DAYS + 1, cutoff, deleted)
    return deleted


def flush_posters():
    db = client()
    for row in db.table("poster_cleanup").select("path").limit(500).execute().data:
        path = row["path"]
        if not re.fullmatch(r"(?:[a-f0-9]{24}|manual-[a-f0-9]{32}|job-[a-f0-9-]{36})\.jpg", path):
            continue
        if not db.table("competitions").select("id").eq("poster_path", path).limit(1).execute().data:
            db.storage.from_(config.POSTER_BUCKET).remove([path])
        db.table("poster_cleanup").delete().eq("path", path).execute()


def count_active(today):
    """Jumlah lomba yang deadline-nya belum lewat; None kalau gagal (cuma untuk info di Discord)."""
    try:
        query = client().table("competitions").select("id", count="exact", head=True)
        if config.PIPELINE_V2:
            query = query.eq("published", True)
        return (query
                .gte("deadline", today.isoformat()).execute().count)
    except Exception as exc:
        log.warning("Gagal menghitung lomba aktif: %s", config.redact(exc))
        return None


def rows_missing_poster(today):
    """Lomba aktif yang poster_url-nya kosong (data lama sebelum poster diwajibkan, atau upload yang dulu gagal)."""
    return (client().table("competitions").select("id, nama_lomba, link_ig")
            .gte("deadline", today.isoformat()).or_("poster_url.is.null,poster_url.eq.").execute().data)


def set_poster(row_id, url, path):
    client().table("competitions").update({"poster_url": url, "poster_path": path}).eq("id", row_id).execute()


STATUS_MSG_PATH = "_discord_status_id.txt"


def get_status_message_id():
    """Ambil ID 1 bubble status Discord yang tersimpan di Supabase Storage (None jika belum ada)."""
    if not (config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY):
        return None
    try:
        raw = client().storage.from_(config.POSTER_BUCKET).download(STATUS_MSG_PATH)
        msg_id = raw.decode("utf-8").strip()
        return msg_id if msg_id.isdigit() else None
    except Exception:
        return None


def set_status_message_id(msg_id):
    """Simpan ID 1 bubble status Discord ke Supabase Storage agar terus di-edit oleh semua run."""
    if not (msg_id and config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY):
        return
    try:
        client().storage.from_(config.POSTER_BUCKET).upload(
            STATUS_MSG_PATH, str(msg_id).encode("utf-8"),
            {"content-type": "text/plain", "upsert": "true", "cache-control": "0"},
        )
    except Exception as exc:
        log.warning("Gagal simpan status message ID: %s", config.redact(exc))


def existing_links(links):
    found = set()
    for i in range(0, len(links), CHUNK):
        rows = client().table("competitions").select("link_ig").in_("link_ig", links[i:i + CHUNK]).execute().data
        found.update(r["link_ig"] for r in rows)
    return found


def name_deadline_exists(nama, deadline):
    rows = (client().table("competitions").select("id")
            .eq("nama_key", name_key(nama)).eq("deadline", deadline).limit(1).execute().data)
    return bool(rows)


def _to_jpeg(data):
    with Image.open(BytesIO(data)) as source:
        img = ImageOps.exif_transpose(source).convert("RGB")
    img.thumbnail((config.POSTER_MAX_WIDTH, config.POSTER_MAX_WIDTH * 4))  # batasi lebar, rasio tetap
    buf = BytesIO()
    img.save(buf, "JPEG", quality=85, optimize=True)
    return buf.getvalue()


class PosterError(RuntimeError):
    """Poster tidak bisa diproses, diunduh, atau diunggah."""


def prepare_poster(data):
    """Validasi dan siapkan berkas yang sama untuk pratinjau dan penyimpanan manual."""
    try:
        return _to_jpeg(data)
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise PosterError("Gambar tidak bisa dibaca. Pilih JPG, PNG, atau WebP lain.") from exc


def active_posters():
    return (client().table("competitions")
            .select("id,nama_lomba,penyelenggara,deadline,link_ig,poster_path,poster_url")
            .gte("deadline", config.today_wib().isoformat()).order("deadline").order("nama_lomba")
            .execute().data)


def replace_poster(row, jpeg):
    """Pasang JPEG yang sudah ditinjau. Tolak jika poster di DB berubah sejak dibuka."""
    db = client()
    bucket = db.storage.from_(config.POSTER_BUCKET)
    # URL unik menghindari cache lama dan menjaga file aktif sampai update berhasil.
    path = f"manual-{uuid4().hex}.jpg"
    url = bucket.get_public_url(path)
    if not url:
        raise PosterError("URL publik poster tidak tersedia.")
    bucket.upload(path, jpeg, {"content-type": "image/jpeg", "cache-control": "86400"})
    change = {"poster_path": path, "poster_url": url}
    query = (db.table("competitions").update(change).eq("id", row["id"])
             .eq("link_ig", row["link_ig"]).gte("deadline", config.today_wib().isoformat()))
    for field in ("poster_path", "poster_url"):
        query = query.is_(field, "null") if row[field] is None else query.eq(field, row[field])
    # Bila koneksi terputus, commit mungkin sudah terjadi. Jangan hapus file baru saat hasil ambigu.
    if not query.execute().data:
        bucket.remove([path])
        raise PosterError("Data sudah berubah atau lomba sudah berakhir. Muat ulang daftar.")

    old = row["poster_path"]
    if old and re.fullmatch(r"(?:[a-f0-9]{24}|manual-[a-f0-9]{32}|job-[a-f0-9-]{36})\.jpg", old):
        try:
            # Data lama bisa memakai satu file untuk beberapa cabang lomba.
            for field in ("poster_path", "poster_url"):
                if row[field] and db.table("competitions").select("id").eq(field, row[field]).limit(1).execute().data:
                    break
            else:
                bucket.remove([old])
        except Exception as exc:
            log.warning("Poster tersimpan, pembersihan file lama gagal: %s", config.redact(exc))
    return change


POSTER_ATTEMPTS = 3
POSTER_RETRY_SECONDS = 2


def poster_path(link_ig, nama):
    # Per (post, nama lomba): satu post bisa jadi beberapa baris, dan cleanup satu baris tidak boleh
    # menghapus poster milik baris lain dari post yang sama.
    return hashlib.sha1(f"{link_ig}|{name_key(nama)}".encode()).hexdigest()[:24] + ".jpg"


def upload_poster(post, nama, slide_index=None, *, path=None):
    """Unduh slide poster (default slide 1, atau slide_index 1-based) lalu upload ke bucket posters, retry maks 3x."""
    images = post.get("images") or []
    if config.PIPELINE_V2 and post.get("incomplete_carousel"):
        raise PosterError("Urutan slide tidak dapat dipastikan dari sumber.")
    if not images:
        raise PosterError("post tidak punya gambar")
    if slide_index is None and len(images) > 1 and config.PIPELINE_V2:
        raise PosterError("Carousel perlu pemilihan poster lewat Vision atau editor.")
    if slide_index is not None and (type(slide_index) is not int or not 1 <= slide_index <= len(images)):
        raise PosterError("Slide poster tidak tersedia.")
    idx = (slide_index or 1) - 1
    path = path or poster_path(post["link_ig"], nama)
    last = None
    for attempt in range(1, POSTER_ATTEMPTS + 1):
        try:
            data, _ = download_image(images[idx])
            bucket = client().storage.from_(config.POSTER_BUCKET)
            # upsert: kalau run sebelumnya crash setelah upload tapi sebelum insert, file lama ditimpa saja.
            bucket.upload(path, _to_jpeg(data), {"content-type": "image/jpeg", "upsert": "true", "cache-control": "86400"})
            url = bucket.get_public_url(path)
            if url:
                return url, path
            last = "URL publik kosong"
        except Exception as exc:
            last = config.redact(exc)[:150]
        if attempt < POSTER_ATTEMPTS:
            time.sleep(POSTER_RETRY_SECONDS * attempt)
    raise PosterError(f"poster gagal setelah {POSTER_ATTEMPTS}x: {last}")


def save_competition(post, data, *, job_id=None):
    """Upload poster lalu insert satu baris. Return True jika tersimpan, False jika ternyata duplikat.

    Raise PosterError (tanpa insert) kalau poster gagal: website butuh poster di setiap card.
    """
    slide_index = data.get("poster_slide")
    if job_id:
        path = f"job-{job_id}.jpg"
        poster_url, poster_path = upload_poster(post, data["nama_lomba"], slide_index=slide_index, path=path)
        db_fields = dict(data)
    else:
        poster_url, poster_path = upload_poster(post, data["nama_lomba"], slide_index=slide_index)
        db_fields = {k: v for k, v in data.items() if k not in ("poster_slide", "organizer_ig")}
    row = {**db_fields, "link_ig": post["link_ig"], "posted_at": post.get("posted_at"),
           "poster_url": poster_url, "poster_path": poster_path}
    try:
        client().table("competitions").insert(row).execute()
        return True
    except APIError as exc:
        conflict_on_link = "link_ig" in f"{exc.message} {exc.details}"
        # Path poster diturunkan dari (link_ig, nama): saat konflik (link_ig, nama_key) file itu milik baris yang sudah ada.
        if job_id:
            conflict_on_link = bool(client().table("competitions").select("id")
                                    .eq("poster_path", poster_path).limit(1).execute().data)
        if poster_path and not conflict_on_link:
            try:
                client().storage.from_(config.POSTER_BUCKET).remove([poster_path])
            except Exception as rm_exc:
                log.warning("Gagal hapus poster yatim %s: %s", poster_path, rm_exc)
        if exc.code == "23505":
            return False
        raise
