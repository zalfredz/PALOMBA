"""Laporan status PALOMBA ke Discord dalam 1 bubble utama (Live Status) yang terus di-edit."""
import logging
from datetime import datetime

import requests

import config

log = logging.getLogger("notifier")

BLUE, AMBER, RED = 0x2563EB, 0xF59E0B, 0xE11D48
BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]


def _now_wib():
    now = datetime.now(config.WIB)
    return f"{now.day} {BULAN[now.month - 1]} {now.year}, {now:%H:%M} WIB"


def _tanggal(iso):
    y, m, d = iso.split("-")
    return f"{int(d)} {BULAN[int(m) - 1]} {y}"


def _active_count(active=None):
    if active is not None:
        return active
    try:
        import storage
        return storage.count_active(config.today_wib())
    except Exception:
        return None


def _upsert_status_board(embed):
    """Edit 1 bubble utama di Discord webhook; buat baru jika belum ada atau terhapus."""
    if not config.DISCORD_WEBHOOK_URL:
        log.info("DISCORD_WEBHOOK_URL kosong, notifikasi dilewati")
        return
    import storage

    payload = {"content": "", "embeds": [embed], "allowed_mentions": {"parse": []}}
    base = config.DISCORD_WEBHOOK_URL.split("?")[0].rstrip("/")
    msg_id = storage.get_status_message_id()

    if msg_id:
        try:
            resp = requests.patch(f"{base}/messages/{msg_id}", json=payload, timeout=config.HTTP_TIMEOUT)
            if resp.status_code == 404:
                msg_id = None  # bubble lama dihapus manual -> buat baru di bawah
            else:
                resp.raise_for_status()
                return
        except requests.RequestException as exc:
            log.warning("Gagal edit bubble Discord, coba kirim baru: %s", config.redact(exc))
            msg_id = None

    try:
        resp = requests.post(f"{base}?wait=true", json=payload, timeout=config.HTTP_TIMEOUT)
        resp.raise_for_status()
        new_id = resp.json().get("id") if resp.text else None
        if new_id:
            storage.set_status_message_id(new_id)
    except requests.RequestException as exc:
        # Gagal kirim notifikasi tidak boleh menggagalkan run yang datanya sudah tersimpan.
        log.warning("Gagal kirim Discord: %s", config.redact(exc))


def _build_embed(activity, headline, color, active=None, details=None):
    fields = []
    if active is not None:
        fields.append({"name": "Lomba Aktif", "value": f"**{active}** lomba", "inline": True})
    fields.append({"name": "Aktivitas", "value": activity, "inline": True})
    fields.append({"name": "Terakhir Diperbarui", "value": _now_wib(), "inline": True})
    if details:
        fields.append({"name": "Detail", "value": "\n".join(details)[:1000], "inline": False})
    return {
        "title": "PALOMBA Live Status",
        "description": headline,
        "color": color,
        "fields": fields,
    }


def report_success(stats, active=None):
    added = stats["added"]
    if added > 0:
        headline = f"Sinkronisasi selesai. **{added}** lomba baru telah ditambahkan."
    else:
        headline = "Sinkronisasi selesai. Belum ada lomba baru hari ini."
    details = []
    if stats.get("deleted"):
        details.append(f"• **{stats['deleted']}** lomba berakhir dihapus")
    if stats.get("errors"):
        details.append(f"• **{stats['errors']}** postingan gagal diproses")
    if stats.get("no_poster"):
        details.append(f"• **{stats['no_poster']}** lomba dilewati karena poster gagal diunduh")
    if stats.get("status") == "partial":
        headline = f"Sinkronisasi sebagian. **{added}** lomba baru."
        details.append(f"• Antrean: **{stats['pending']}** tertunda, **{stats['review']}** perlu review")
        if stats.get("discovery_busy"):
            details.append("• Runner lain sedang mengumpulkan sumber")
        if stats.get("deferred"):
            details.append("• Discovery ditunda karena batas kredit Apify")
        if stats.get("discovery_errors"):
            details.append(f"• Gangguan discovery: **{stats['discovery_errors']}**")
    elif stats.get("review"):
        details.append(f"• **{stats['review']}** pekerjaan lama masih perlu review")
    color = AMBER if stats.get("errors") or stats.get("no_poster") or stats.get("status") == "partial" else BLUE
    _upsert_status_board(_build_embed("Sinkronisasi Harian", headline, color, _active_count(active), details))


def report_manual(status, url, detail):
    """Update 1 bubble utama dengan hasil /tambah."""
    active = _active_count()
    if status == "added":
        items = detail if isinstance(detail, list) else [detail]
        if len(items) == 1:
            d = items[0]
            headline = f"**{d['nama_lomba']}** berhasil ditambahkan."
            details = [
                f"• Kategori: **{d['kategori']}** · Biaya: **{d['biaya']}**",
                f"• Batas akhir: **{_tanggal(d['deadline'])}** · Wilayah: {d.get('wilayah', 'Indonesia')}",
                f"• Sumber: {d['link_ig']}",
            ]
        else:
            headline = f"**{len(items)}** lomba baru berhasil ditambahkan."
            details = [f"• **{d['nama_lomba']}** ({d['kategori']} · {_tanggal(d['deadline'])})" for d in items[:5]]
            details.append(f"• Sumber: {items[0]['link_ig']}")
        _upsert_status_board(_build_embed("Tambah Lomba", headline, BLUE, active, details))
        return

    reason = config.redact(detail)[:600]
    if status == "partial":
        headline, color = "Sebagian cabang masih perlu diproses.", AMBER
    elif status == "duplicate":
        headline, color = "Lomba ini sudah terdaftar.", AMBER
    elif status in ("rejected", "invalid"):
        headline, color = "Postingan ini tidak teridentifikasi sebagai informasi lomba.", AMBER
    else:
        headline, color = "Lomba gagal ditambahkan. Periksa detail di bawah.", RED
    details = [f"• Alasan: {reason}", f"• Link: {str(url)[:200]}"]
    _upsert_status_board(_build_embed("Tambah Lomba", headline, color, active, details))


def report_refresh(stats, active=None):
    """Update 1 bubble utama dengan hasil /refresh."""
    fixed, failed, deleted = stats["fixed"], stats["failed"], stats["deleted"]
    if fixed > 0 and failed == 0:
        headline = f"Pembaruan selesai. **{fixed}** poster berhasil diperbaiki."
    elif fixed == 0 and failed == 0:
        headline = "Semua lomba aktif sudah memiliki poster."
    else:
        headline = f"**{fixed}** poster berhasil diperbaiki. **{failed}** poster masih perlu diperiksa."
    details = [f"• Poster diperbaiki: **{fixed}**", f"• Lomba berakhir dihapus: **{deleted}**"]
    if failed:
        details.append(f"• Perlu diperiksa: **{failed}** poster")
    color = AMBER if failed else BLUE
    _upsert_status_board(_build_embed("Pembaruan Database", headline, color, _active_count(active), details))


def report_failure(error):
    headline = "Sinkronisasi gagal. Periksa detail kesalahan di bawah."
    details = [f"```\n{config.redact(error)[:850]}\n```"]
    _upsert_status_board(_build_embed("Kesalahan Sinkronisasi", headline, RED, _active_count(), details))
