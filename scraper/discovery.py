"""Discovery: ambil post Feed/Carousel Instagram dari Apify (hashtag + akun kurasi) dan Serper (Google Dorking)."""
import logging
import re
from datetime import datetime, timedelta, timezone
from functools import lru_cache

import requests
from apify_client import ApifyClient

import config

log = logging.getLogger("discovery")

SHORTCODE_RE = re.compile(r"instagram\.com/(?:[\w.]+/)?p/([A-Za-z0-9_-]+)")


def post_link(shortcode):
    # Satu bentuk URL kanonik supaya dedup link_ig di DB tidak lolos karena beda format (query string, /username/p/...).
    return f"https://www.instagram.com/p/{shortcode}/"


def _parse_ts(value):
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def _post_from_item(item):
    """Ubah item dataset Apify jadi dict post; None kalau bukan Feed/Carousel (Reel, Story, item error)."""
    if item.get("error") or item.get("type") not in ("Image", "Sidecar") or item.get("productType") == "clips":
        return None
    shortcode = item.get("shortCode") or (SHORTCODE_RE.search(item.get("url") or "") or [None, None])[1]
    if not shortcode:
        return None
    # Field slide carousel tidak konsisten antar aktor Apify, jadi cek beberapa kemungkinan.
    images = item.get("images") or [c.get("displayUrl") for c in item.get("childPosts") or []] \
        or item.get("carouselImages") or []
    original_count = max(len(images), len(item.get("childPosts") or []))
    images = [u for u in images if isinstance(u, str) and u.startswith("http")]
    incomplete = len(images) < original_count or (item.get("type") == "Sidecar" and len(images) < 2)
    if not images and item.get("displayUrl"):
        images = [item["displayUrl"]]
    return {
        "link_ig": post_link(shortcode),
        **({"owner": str(item["ownerUsername"]).lower()} if item.get("ownerUsername") else {}),
        "caption": (item.get("caption") or "").strip(),
        "images": images,
        **({"incomplete_carousel": True} if incomplete else {}),
        "posted_at": item.get("timestamp"),
    }


def _run_actor(client, actor_id, run_input, max_items, limit_usd=None):
    # logger=None: log internal aktor Apify sangat panjang; cukup ringkasan kita sendiri.
    limits = {"max_total_charge_usd": limit_usd} if limit_usd is not None else {"max_items": max_items}
    run = client.actor(actor_id).call(run_input=run_input, **limits,
                                      run_timeout=timedelta(minutes=20), logger=None)
    if run is None or run.status != "SUCCEEDED":
        raise RuntimeError(f"Aktor {actor_id} selesai dengan status {getattr(run, 'status', None)}")
    items = list(client.dataset(run.default_dataset_id).iterate_items())
    return items


def _serper_post_links(metered=False, failures=None):
    links = set()
    for query in config.DORK_QUERIES:
        if metered:
            from quota import serper_allowed
            if not serper_allowed():
                log.warning("Batas Serper bulan ini tercapai")
                break
        try:
            resp = requests.post(
                "https://google.serper.dev/search",
                headers={"X-API-KEY": config.SERPER_API_KEY, "Content-Type": "application/json"},
                json={"q": query, "gl": "id", "hl": "id", "num": 10, "tbs": "qdr:w"},  # qdr:w = seminggu terakhir
                timeout=config.HTTP_TIMEOUT,
            )
            resp.raise_for_status()
            matches = [SHORTCODE_RE.search(r.get("link", "")) for r in resp.json().get("organic", [])]
            # Dibatasi per query karena tiap link diresolusi Apify (bayar per hasil).
            links.update(post_link(m.group(1)) for m in matches[:config.MAX_POSTS_PER_SOURCE * 2] if m)
        except (requests.RequestException, ValueError) as exc:
            if failures is not None:
                failures.append("serper")
            log.warning("Serper gagal untuk query %r: %s", query, config.redact(exc))
    return sorted(links)


def discover(*, on_batch=None, budget=None, failures=None, completed=()):
    """Kembalikan list {link_ig, caption, images, posted_at, source} unik per link_ig.

    Satu sumber gagal tidak menghentikan sumber lain; error hanya dilempar kalau semua sumber gagal.
    """
    client = ApifyClient(config.APIFY_API_TOKEN)
    cutoff = datetime.now(timezone.utc) - timedelta(days=config.LOOKBACK_DAYS)
    posts, attempted = {}, 0
    failures = [] if failures is None else failures
    caps = budget or {}

    def add(items, source, recent_only):
        before = len(posts)
        fresh = []
        for item in items:
            post = _post_from_item(item)
            if not post:
                continue
            ts = _parse_ts(post["posted_at"])
            if recent_only and ts and ts < cutoff:
                continue
            if post["link_ig"] not in posts:
                posts[post["link_ig"]] = {**post, "source": source}
                fresh.append(posts[post["link_ig"]])
        if on_batch:
            try:
                on_batch(source, fresh)
            except Exception:
                for post in fresh:
                    posts.pop(post["link_ig"], None)
                raise
        log.info("%-8s %3d item Apify -> %d post Feed/Carousel baru", source, len(items), len(posts) - before)

    if "hashtag" not in completed:
        attempted += 1
        try:
            add(_run_actor(client, config.APIFY_HASHTAG_ACTOR, {
                "hashtags": config.HASHTAGS,
                "resultsType": "posts",
                "resultsLimit": config.MAX_POSTS_PER_SOURCE,
            }, len(config.HASHTAGS) * config.MAX_POSTS_PER_SOURCE, caps.get("hashtag")), "hashtag", recent_only=True)
        except Exception as exc:
            failures.append(f"hashtag: {config.redact(exc)}")
            log.error("Discovery hashtag gagal: %s", config.redact(exc))

    if config.CURATED_ACCOUNTS and "akun" not in completed:
        attempted += 1
        try:
            add(_run_actor(client, config.APIFY_POST_ACTOR, {
                "directUrls": [f"https://www.instagram.com/{u}/" for u in config.CURATED_ACCOUNTS],
                "resultsType": "posts",
                "resultsLimit": config.MAX_POSTS_PER_SOURCE,
                "onlyPostsNewerThan": f"{config.LOOKBACK_DAYS} days",
            }, len(config.CURATED_ACCOUNTS) * config.MAX_POSTS_PER_SOURCE, caps.get("akun")), "akun", recent_only=True)
        except Exception as exc:
            failures.append(f"akun kurasi: {config.redact(exc)}")
            log.error("Discovery akun kurasi gagal: %s", config.redact(exc))

    if config.SERPER_API_KEY and "serper" not in completed:
        # Serper hanya memberi link; caption & gambar diambil lewat Apify. Link yang sudah didapat tidak diulang.
        search_errors = [] if on_batch else None
        links = [link for link in _serper_post_links(metered=budget is not None, failures=search_errors)
                 if link not in posts]
        if search_errors:
            failures.append("serper")
            attempted += 1
        if not links and on_batch and not search_errors:
            on_batch("serper", [])
        if links:
            attempted += 1
            try:
                add(_run_actor(client, config.APIFY_POST_ACTOR, {
                    "directUrls": links,
                    "resultsType": "posts",
                    "resultsLimit": 1,
                }, len(links), caps.get("serper")), "serper", recent_only=False)  # deadline menyaring post lama
            except Exception as exc:
                failures.append(f"serper->apify: {config.redact(exc)}")
                log.error("Resolusi link Serper via Apify gagal: %s", config.redact(exc))

    if failures and len(failures) == attempted:
        raise RuntimeError("Semua sumber discovery gagal: " + " | ".join(failures))
    return list(posts.values())


def normalize_post_url(url):
    """Link post kanonik dari URL Instagram apa pun (query string, /username/p/...); None kalau bukan post /p/."""
    match = SHORTCODE_RE.search(url or "")
    return post_link(match.group(1)) if match else None


def fetch_posts(links):
    """Ambil beberapa post dalam satu run Apify. Return {link_ig: post}; link yang gagal tidak ada di hasil."""
    if not links:
        return {}
    client = ApifyClient(config.APIFY_API_TOKEN)
    from quota import manual_budget
    cap = manual_budget(len(links)) if config.PIPELINE_V2 else None
    items = _run_actor(client, config.APIFY_POST_ACTOR,
                       {"directUrls": list(links), "resultsType": "posts", "resultsLimit": 1}, len(links), cap)
    return {post["link_ig"]: post for post in map(_post_from_item, items) if post}


def fetch_post(link):
    """Ambil satu post lewat Apify. None kalau tidak ada hasil atau bukan Feed/Carousel (Reel, private, dihapus)."""
    return fetch_posts([link]).get(link)


@lru_cache(maxsize=64)
def download_image(url):
    """Unduh gambar sekali saja per run (dipakai extractor untuk vision dan storage untuk poster)."""
    resp = requests.get(url, timeout=config.HTTP_TIMEOUT, headers={"User-Agent": "Mozilla/5.0"})
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "image/jpeg").split(";")[0]


def fetch_embed_image(post_url):
    """Ambil URL gambar poster langsung dari halaman embed publik IG ($0 Apify). Return URL atau None."""
    import html as _html
    embed_url = post_url.rstrip("/") + "/embed/captioned/"
    try:
        resp = requests.get(embed_url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}, timeout=20)
        if resp.status_code != 200:
            return None
        text = _html.unescape(resp.text)
        urls = re.findall(r'class="EmbeddedMediaImage"[^>]+src="([^"]+)"', text)
        return urls[0] if urls else None
    except Exception:
        return None


def resolve_original_post(organizer_ig, nama_lomba, exclude_link=None):
    """Cari post asli di akun panitia lewat Serper ($0) + ambil poster lewat IG embed ($0 Apify).

    Return {"link_ig": url, "images": [img_url]} jika ketemu, atau None jika tidak ketemu (fallback aman).
    """
    if not (organizer_ig and config.SERPER_API_KEY):
        return None
    query = f'site:instagram.com/p/ "{organizer_ig}" "{nama_lomba}"'
    try:
        resp = requests.post(
            "https://google.serper.dev/search",
            headers={"X-API-KEY": config.SERPER_API_KEY, "Content-Type": "application/json"},
            json={"q": query, "gl": "id", "hl": "id", "num": 3},
            timeout=config.HTTP_TIMEOUT,
        )
        resp.raise_for_status()
        for item in resp.json().get("organic", []):
            orig_url = normalize_post_url(item.get("link"))
            if not orig_url or orig_url == exclude_link:
                continue
            img_url = fetch_embed_image(orig_url)
            if img_url:
                log.info("Source resolver: %s -> %s (poster asli via embed)", organizer_ig, orig_url)
                return {"link_ig": orig_url, "images": [img_url]}
    except Exception as exc:
        log.debug("Source resolver gagal untuk %s: %s", organizer_ig, config.redact(exc)[:120])
    return None
