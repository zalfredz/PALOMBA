"""Sumber resmi harus disetujui admin. Hasil Google tetap privat sampai diperiksa."""
import logging
import re
from urllib.parse import urlsplit

import requests

import config
import quota
import storage

DOMAINS = {"devpost.com", "kaggle.com", "unstop.com", "hackerearth.com", "ctftime.org", "codeforces.com"}
DEFAULT_ACCOUNTS = list(config.CURATED_ACCOUNTS)


def settings():
    return {r["name"]: r["state"] for r in storage.client().table("sources").select("*").execute().data}


def configure():
    states = settings()
    approved = [k[1:] for k, v in states.items() if k.startswith("@") and v == "active"]
    accounts = [a for a in DEFAULT_ACCOUNTS if states.get("@"+a.lower(), "active") == "active"]
    config.CURATED_ACCOUNTS = list(dict.fromkeys(approved + accounts))
    enabled = {s for s in ("hashtag", "akun", "serper") if states.get(s) == "active"}
    if not config.CURATED_ACCOUNTS:
        enabled.discard("akun")
    if not config.SERPER_API_KEY:
        enabled.discard("serper")
    return enabled, sorted(d for d in DOMAINS if states.get(d) == "active")


def suggest(handle):
    if handle and re.fullmatch(r"[a-z0-9_.]{1,30}", handle) and handle not in DEFAULT_ACCOUNTS:
        storage.client().table("sources").upsert({"name": "@"+handle, "state": "pending"},
            on_conflict="name", ignore_duplicates=True).execute()


def search(query):
    if not config.SERPER_API_KEY or not quota.serper_allowed():
        return []
    response = requests.post("https://google.serper.dev/search",
        headers={"X-API-KEY": config.SERPER_API_KEY}, json={"q": query, "num": 5},
        timeout=config.HTTP_TIMEOUT)
    response.raise_for_status()
    return response.json().get("organic", [])


def leads(domains, today):
    if not domains:
        return
    domain = domains[(today.toordinal() // 2) % len(domains)]
    try:
        for hit in search("site:" + domain + " competition university prize registration " + str(today.year)):
            url = hit.get("link", "")
            host = urlsplit(url).hostname or ""
            if url.startswith("https://") and (host == domain or host.endswith("." + domain)):
                storage.client().table("leads").upsert({"title": str(hit.get("title"))[:240],
                    "url": url[:1000], "domain": domain}, on_conflict="url", ignore_duplicates=True).execute()
    except requests.RequestException as exc:
        logging.warning("Pencarian kandidat %s gagal (%s)", domain, type(exc).__name__)

def productivity():
    # Bandingkan rasio postingan yang menghasilkan cabang, bukan jumlah total postingan.
    rows = (storage.client().table("extraction_jobs").select("status,raw_posts!inner(payload->>source)")
            .eq("branch", "").in_("status", ["done", "rejected"]).order("updated_at", desc=True)
            .limit(400).execute().data)
    totals = {}
    for row in rows:
        source = row["raw_posts"].get("source")
        seen, found = totals.get(source, (0, 0))
        totals[source] = seen + 1, found + int(row["status"] == "done")
    return {k: (found+2)/(seen+4) for k, (seen, found) in totals.items() if seen >= 10}
