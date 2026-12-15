"""Normalisasi field publik. Bukti dan catatan internal tidak ikut masuk details."""
import os
import re

import requests

import sources
import storage

ENUMS = {
    "mode": ("Online", "Offline", "Hybrid"),
    "tim": ("Individu", "Tim", "Bebas"),
    "tingkat": ("Kampus", "Regional", "Nasional", "Internasional"),
    "penyisihan": ("Online", "Offline"),
    "final": ("Online", "Offline"),
}
FIELDS = ("deskripsi", "syarat", "mata_uang", "lokasi", "lokasi_final", "hadiah")
NUMBERS = ("nominal", "tim_min", "tim_max")
PROMPT = """
Tambahkan 'details' per lomba. Gunakan null jika tidak tercantum, tanpa menebak.
deskripsi singkat, syarat (kampus, jurusan, jenjang), nominal angka biaya, mata_uang kode ISO,
lokasi penyisihan, lokasi_final, hadiah, tim_min dan tim_max bilangan bulat.
Pilihan lain dalam details: """ + str(ENUMS) + """
Bila penyisihan online dan final offline, mode Hybrid. Di luar details tambahkan
deadline_evidence berupa kutipan yang mencantumkan tanggal, dan major_event boolean
jika ada bukti kompetisi besar atau penyelenggara khusus. Jangan anggap tanggal final sebagai deadline.
"""


def details(raw):
    raw = raw if isinstance(raw, dict) else {}
    out = {k: raw[k] for k, values in ENUMS.items() if raw.get(k) in values}
    for key in FIELDS:
        if isinstance(raw.get(key), str) and raw[key].strip():
            out[key] = raw[key].strip()[:600]
    for key in NUMBERS:
        v = raw.get(key)
        if type(v) in (int, float) and 0 <= v <= 10**12 and (key == "nominal" or type(v) is int and 1 <= v <= 1000):
            out[key] = v
    if out.get("tim_min", 0) > out.get("tim_max", 1000):
        out.pop("tim_min", None)
        out.pop("tim_max", None)
    if out.get("penyisihan") == "Online" and out.get("final") == "Offline":
        out["mode"] = "Hybrid"
    return out


def relevance(data):
    d = data["details"]
    score = 55 if data["kategori"] in ("IT & Tech", "Business", "Esai & KTI") else 20
    if d.get("penyisihan") == "Online" or d.get("mode") == "Online":
        score += 30
    elif re.search("jabodetabek|jakarta|depok|bogor|bekasi|tangerang", d.get("lokasi", ""), re.I):
        score += 20
    if d.get("hadiah"):
        score += 10
    if data["biaya"] == "Gratis":
        score += 5
    return score


def assess(item, data, post, issue, lookup):
    data["details"] = d = details(item.get("details"))
    handle = data.get("organizer_ig")
    sources.suggest(handle)
    title = storage.name_key(str(item.get("poster_title") or ""))
    branch = storage.name_key(data["nama_lomba"].split(" - ")[-1])
    if not branch or not title or (branch not in title and title not in branch):
        issue = issue or "Judul slide perlu dicocokkan"
    score = 40 + (25 if not issue else 0) + (20 if item.get("deadline_evidence") else 0)
    score += 10 if data.get("peserta") else 0
    score += 5 if handle and post.get("owner") == handle else 0
    d.update(confidence=score, relevance=relevance(data))
    if not d.get("hadiah") and item.get("major_event") is not True:
        issue = issue or "Skala lomba belum jelas"
    if score < 50:
        return "reject"
    if score < 90:
        issue = issue or "Verifikasi bukti pendaftaran"
    if issue and score >= 70:
        verify(data, lookup)
    if not issue and os.getenv("AUTO_PUBLISH") != "1":
        issue = "Kalibrasi awal · konfirmasi admin"
    return issue


def verify(data, lookup):
    if not lookup or not data.get("nama_lomba") or not data.get("penyelenggara"):
        return
    try:
        hits = sources.search(f'{str(data["nama_lomba"])[:130]} {str(data["penyelenggara"])[:70]} deadline pendaftaran')
        data["_evidence"] = [{"url": hit["link"][:600], "kutipan": str(hit.get("snippet"))[:320]}
                             for hit in hits if str(hit.get("link", "")).startswith("https://")][:3]
    except requests.RequestException:
        pass  # Review tetap tersedia jika pencarian gagal.
