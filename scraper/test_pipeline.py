"""Self-check offline (tanpa API/DB). Jalankan: python scraper/test_pipeline.py  (atau pytest scraper/)."""
from datetime import date

import config
import extractor
from discovery import _post_from_item
from storage import name_key

TODAY = date(2026, 12, 12)
OPEN = {"is_open_competition": True, "needs_vision": False, "nama_lomba": "UI/UX Fest 2026",
        "penyelenggara": "BEM Fasilkom", "kategori": "IT & Tech", "peserta": ["Mahasiswa", "Alien"],
        "biaya": "Gratis", "deadline": "2026-12-20"}
POST = {"link_ig": "https://www.instagram.com/p/ABC/", "caption": "x", "images": [], "posted_at": None}


def test_validate():
    data, reason = extractor.validate(OPEN, TODAY)
    assert reason is None and data["peserta"] == ["Mahasiswa"] and data["deadline"] == "2026-12-20"
    assert extractor.validate({**OPEN, "kategori": "Olahraga", "biaya": None}, TODAY)[0]["kategori"] == "Lainnya"
    assert extractor.validate({**OPEN, "deadline": "2026-12-11"}, TODAY) == (None, "deadline sudah lewat")
    assert extractor.validate({**OPEN, "deadline": "2028-01-01"}, TODAY)[0] is None
    assert extractor.validate({**OPEN, "deadline": None}, TODAY)[0] is None
    assert extractor.validate({**OPEN, "is_open_competition": False}, TODAY)[0] is None
    assert extractor.validate("bukan dict", TODAY)[0] is None
    assert extractor.validate({**OPEN, "peserta": ["Pelajar/SMA"]}, TODAY)[0] is None  # khusus pelajar ditolak
    assert extractor.validate({**OPEN, "peserta": ["Pelajar/SMA", "Umum"]}, TODAY)[0]["peserta"] == ["Pelajar/SMA", "Umum"]
    assert extractor.validate({**OPEN, "kategori": "Video & Foto"}, TODAY)[0]["kategori"] == "Lainnya"
    assert extractor.validate(OPEN, TODAY)[0]["wilayah"] == "Indonesia"  # tidak diisi AI -> default Indonesia
    assert extractor.validate({**OPEN, "wilayah": "Luar Negeri"}, TODAY)[0]["wilayah"] == "Luar Negeri"
    assert extractor.validate({**OPEN, "wilayah": "Singapura"}, TODAY)[0]["wilayah"] == "Indonesia"
    # Business + tags validation (legacy "Case" dipetakan ke "Business"; tag asing / beda kategori dibuang)
    biz = extractor.validate({**OPEN, "kategori": "Case", "tags": ["Marketing & Branding", "UI/UX", "Ngawur"]}, TODAY)[0]
    assert biz["kategori"] == "Business" and biz["tags"] == ["Marketing & Branding"]
    it_tags = extractor.validate({**OPEN, "tags": ["UI/UX", "Data & AI", "Business Case"]}, TODAY)[0]
    assert it_tags["tags"] == ["UI/UX", "Data & AI"]


def test_post_from_item():
    sidecar = {"type": "Sidecar", "shortCode": "XYZ", "caption": " lomba ", "timestamp": "2026-12-11T10:00:00.000Z",
               "images": ["https://a/1.jpg", "https://a/2.jpg"], "displayUrl": "https://a/1.jpg"}
    post = _post_from_item(sidecar)
    assert post == {"link_ig": "https://www.instagram.com/p/XYZ/", "caption": "lomba",
                    "images": ["https://a/1.jpg", "https://a/2.jpg"], "posted_at": "2026-12-11T10:00:00.000Z"}
    child = {"type": "Sidecar", "url": "https://www.instagram.com/someone/p/QQ_1/?img_index=1",
             "childPosts": [{"displayUrl": "https://a/c1.jpg"}]}
    assert _post_from_item(child)["link_ig"].endswith("/p/QQ_1/") and _post_from_item(child)["images"] == ["https://a/c1.jpg"]
    assert _post_from_item({"type": "Image", "shortCode": "I1", "displayUrl": "https://a/i.jpg"})["images"] == ["https://a/i.jpg"]
    assert _post_from_item({"type": "Video", "shortCode": "V"}) is None
    assert _post_from_item({"type": "Image", "shortCode": "R", "productType": "clips"}) is None
    assert _post_from_item({"error": "not_found", "url": "x"}) is None


def test_name_key():
    assert name_key("UI/UX Fest 2026!") == name_key("ui ux fest 2026") == "uiuxfest2026"


def _route(groq, gemini):
    """Jalankan extract() dengan model teks/vision palsu; return (hasil, provider yang dipanggil)."""
    calls = []

    def fake(name, result):
        def _f(post, today):
            calls.append(name)
            if isinstance(result, Exception):
                raise result
            return result, {"groq": "Groq", "gemini": "Gemini"}[name]
        return _f

    orig = (extractor._call_text, extractor._call_vision)
    extractor._call_text, extractor._call_vision = fake("groq", groq), fake("gemini", gemini)
    try:
        try:
            return extractor.extract(POST, TODAY), calls
        except RuntimeError as exc:
            return exc, calls
    finally:
        extractor._call_text, extractor._call_vision = orig


def test_extract_routing():
    (data, _, engine), calls = _route(OPEN, None)
    assert data and engine == "Groq" and calls == ["groq"]  # caption cukup: Gemini tidak dipanggil
    (data, reason, _), calls = _route({"is_open_competition": False}, None)
    assert data == [] and calls == ["groq"]  # ditolak model teks: hemat kuota vision
    (data, _, engine), calls = _route({**OPEN, "needs_vision": True, "deadline": None}, OPEN)
    assert data and engine == "Gemini" and calls == ["groq", "gemini"]
    (data, _, _), calls = _route({**OPEN, "deadline": None}, OPEN)
    assert data and calls == ["groq", "gemini"]  # Groq bilang lomba tapi data kurang -> vision
    (data, _, engine), calls = _route(RuntimeError("429"), OPEN)
    assert data and engine == "Gemini" and calls == ["groq", "gemini"]  # Groq rate-limit -> fallback
    (data, _, engine), calls = _route({**OPEN, "needs_vision": True}, RuntimeError("down"))
    assert data and engine == "Groq" and calls == ["groq", "gemini"]  # Gemini gagal, data Groq valid dipakai
    result, calls = _route(RuntimeError("429"), RuntimeError("down"))
    assert isinstance(result, RuntimeError)  # semua AI gagal -> dihitung error, bukan "ditolak"


def test_normalize_post_url():
    from discovery import normalize_post_url
    assert normalize_post_url("https://www.instagram.com/p/DgAbC_1-x/?igsh=abc") == "https://www.instagram.com/p/DgAbC_1-x/"
    assert normalize_post_url("instagram.com/akun.lomba/p/XYZ9") == "https://www.instagram.com/p/XYZ9/"
    assert normalize_post_url("https://www.instagram.com/reel/XYZ/") is None  # Reel belum didukung
    assert normalize_post_url("https://example.com/lomba") is None
    assert normalize_post_url("") is None


def test_add_single():
    """Jalur --url dengan Apify/AI/Supabase palsu: tiap cabang status."""
    import discovery
    import main
    import storage

    db = {"links": set(), "names": set(), "saved": []}
    fake_post = {"link_ig": "https://www.instagram.com/p/NEW1/", "caption": "x", "images": [], "posted_at": None}
    patches = {
        (storage, "existing_links"): lambda links: {l for l in links if l in db["links"]},
        (storage, "name_deadline_exists"): lambda n, d: (n, d) in db["names"],
        (storage, "save_competition"): lambda post, data: db["saved"].append(post["link_ig"]) or True,
        (discovery, "fetch_post"): lambda link: fake_post if link.endswith("/NEW1/") else None,
        (main, "extract"): lambda post, today: ([dict(extractor.validate(OPEN, TODAY)[0])], None, "Groq"),
    }
    orig = {k: getattr(*k) for k in patches}
    for (mod, name), fn in patches.items():
        setattr(mod, name, fn)
    try:
        status, detail = main.add_single("https://www.instagram.com/p/NEW1/?igsh=1", TODAY)
        assert status == "added" and detail[0]["nama_lomba"] == "UI/UX Fest 2026" and db["saved"] == [fake_post["link_ig"]]
        assert main.add_single("https://www.instagram.com/reel/R1/", TODAY)[0] == "invalid"
        db["links"].add("https://www.instagram.com/p/NEW1/")
        assert main.add_single("https://instagram.com/p/NEW1", TODAY)[0] == "duplicate"  # link sudah ada, Apify tidak dipanggil
        db["links"].clear()
        assert main.add_single("https://www.instagram.com/p/GONE/", TODAY)[0] == "not_found"
        db["names"].add(("UI/UX Fest 2026", "2026-12-20"))
        assert main.add_single("https://www.instagram.com/p/NEW1/", TODAY)[0] == "duplicate"  # nama+deadline sama
        main.extract = lambda post, today: ([], "bukan lomba yang sedang buka", "Groq")
        status, detail = main.add_single("https://www.instagram.com/p/NEW1/", TODAY)
        assert status == "rejected" and "bukan lomba" in detail
    finally:
        for (mod, name), fn in orig.items():
            setattr(mod, name, fn)


def test_manual_notify_edits_reply():
    """/tambah: hasil mengedit balasan awal; kalau edit gagal / tanpa token, jatuh ke webhook."""
    import notifier
    import requests
    import storage

    calls = []
    saved_id = {"v": None}

    class Resp:
        def __init__(self, status=200, body=None):
            self.status_code = status
            self.text = '{"id":"999001"}' if body is None else body

        def json(self):
            return {"id": "999001"}

        def raise_for_status(self):
            if self.status_code >= 400:
                raise requests.HTTPError(f"HTTP {self.status_code}")

    patch_status = {"v": 200}
    orig = (requests.patch, requests.post, config.DISCORD_WEBHOOK_URL,
            storage.get_status_message_id, storage.set_status_message_id)
    requests.patch = lambda url, json, timeout: calls.append(("patch", url, json)) or Resp(patch_status["v"])
    requests.post = lambda url, json, timeout: calls.append(("post", url, json)) or Resp(200)
    storage.get_status_message_id = lambda: saved_id["v"]
    storage.set_status_message_id = lambda mid: saved_id.__setitem__("v", mid)
    config.DISCORD_WEBHOOK_URL = "https://discord.test/webhook"
    detail = {"nama_lomba": "GEMASI", "kategori": "IT & Tech", "biaya": "Gratis", "deadline": "2027-01-15",
              "link_ig": "https://www.instagram.com/p/X/"}
    try:
        # 1. Belum ada bubble -> POST ?wait=true lalu simpan ID
        notifier.report_manual("added", "u", detail)
        assert [c[0] for c in calls] == ["post"]
        assert calls[0][1].endswith("/webhook?wait=true")
        assert calls[0][2]["embeds"][0]["title"] == "PALOMBA Live Status"
        assert saved_id["v"] == "999001"

        # 2. Bubble sudah ada -> semua event (daily scrape, refresh, manual) cuma PATCH 1 bubble yang sama
        calls.clear()
        notifier.report_success({"added": 2, "deleted": 0, "errors": 0}, 60)
        assert [c[0] for c in calls] == ["patch"]
        assert calls[0][1].endswith("/webhook/messages/999001")

        # 3. Bubble terhapus manual (404) -> otomatis buat bubble baru lagi
        calls.clear(); patch_status["v"] = 404
        notifier.report_refresh({"fixed": 1, "failed": 0, "deleted": 0}, 60)
        assert [c[0] for c in calls] == ["patch", "post"]
    finally:
        (requests.patch, requests.post, config.DISCORD_WEBHOOK_URL,
         storage.get_status_message_id, storage.set_status_message_id) = orig



def test_chat_response_parsing():
    """Respons chat: JSON biasa, JSON + 'data: [DONE]' (gaya gateway), dan SSE delta; semua harus terbaca. Juga event-stream: + 'data: [DONE]'; SSE delta sungguhan juga terbaca."""
    body = '{"choices":[{"index":0,"message":{"content":"{\\"deadline\\":\\"2026-12-28\\"}","role":"assistant"}}]}data: [DONE]'
    assert extractor._parse_json(extractor._completion_text(body)) == {"deadline": "2026-12-28"}
    sse = 'data: {"choices":[{"delta":{"content":"{\\"a\\":"}}]}\ndata: {"choices":[{"delta":{"content":"1}"}}]}\ndata: [DONE]'
    assert extractor._parse_json(extractor._completion_text(sse)) == {"a": 1}
    assert extractor._parse_json('```json\n{"b": 2}\n```') == {"b": 2}
    assert config.KATEGORI == ["IT & Tech", "Business", "Esai & KTI", "Poster & Infografis", "Lainnya"]
    assert extractor.validate({**OPEN, "kategori": "Bisnis"}, TODAY)[0]["kategori"] == "Business"  # label lama dipetakan ke Business


def test_multi_competition_post():
    """Satu post berisi beberapa lomba: tiap item divalidasi sendiri, item tutup dibuang, nama ganda digabung."""
    second = {**OPEN, "nama_lomba": "Business Case Nusantara", "kategori": "Business", "tags": ["Business Case"], "deadline": "2026-12-28"}
    closed = {**OPEN, "nama_lomba": "Lomba Lama", "deadline": "2026-12-01"}
    items, reason = extractor.validate_all({"needs_vision": False, "lomba": [OPEN, second, closed, dict(OPEN)]}, TODAY)
    assert [i["nama_lomba"] for i in items] == ["UI/UX Fest 2026", "Business Case Nusantara"] and reason is None
    assert items[1]["kategori"] == "Business" and items[1]["tags"] == ["Business Case"]
    assert extractor.validate_all({"needs_vision": False, "lomba": []}, TODAY) == ([], "bukan lomba yang sedang buka")
    assert extractor.validate_all({"lomba": [closed]}, TODAY) == ([], "deadline sudah lewat")
    assert extractor.validate_all(OPEN, TODAY)[0][0]["nama_lomba"] == "UI/UX Fest 2026"  # format lama (objek datar)
    # Satu item lengkap + satu item tanpa deadline -> vision dipakai supaya lomba kedua tidak hilang.
    assert extractor._needs_vision({"needs_vision": False, "lomba": [OPEN, {**second, "deadline": None}]}, TODAY)
    assert not extractor._needs_vision({"needs_vision": False, "lomba": [OPEN, closed]}, TODAY)


class _FakeTable:
    def __init__(self, log):
        self.log = log

    def insert(self, row):
        self.log.append(("insert", row))
        return self

    def execute(self):
        return self


class _FakeClient:
    """Supabase palsu: mencatat insert, storage upload selalu sukses."""
    def __init__(self):
        self.log = []
        client = self

        class Bucket:
            def upload(self, path, data, opts):
                client.log.append(("upload", path))

            def get_public_url(self, path):
                return f"https://cdn.test/{path}"

            def remove(self, paths):
                client.log.append(("remove", paths))

        class Storage:
            def from_(self, name):
                return Bucket()

        self.storage = Storage()

    def table(self, name):
        return _FakeTable(self.log)


def test_poster_required():
    """Poster gagal setelah 3x -> PosterError dan TIDAK ada insert ke DB; poster sukses -> baris tersimpan dengan URL."""
    import storage

    fake = _FakeClient()
    attempts = {"n": 0}

    def broken_download(url):
        attempts["n"] += 1
        raise ConnectionError("cdn down")

    orig = (storage.client, storage.download_image, storage.POSTER_RETRY_SECONDS, storage._to_jpeg)
    storage.client, storage.download_image, storage.POSTER_RETRY_SECONDS = (lambda: fake), broken_download, 0
    storage._to_jpeg = lambda data: data
    post = {"link_ig": "https://www.instagram.com/p/P1/", "images": ["https://cdn/x.jpg"], "posted_at": None}
    data = dict(extractor.validate(OPEN, TODAY)[0])
    try:
        try:
            storage.save_competition(post, data)
            raise AssertionError("harus raise PosterError")
        except storage.PosterError:
            pass
        assert attempts["n"] == storage.POSTER_ATTEMPTS == 3
        assert not [e for e in fake.log if e[0] == "insert"]  # lomba tanpa poster tidak masuk DB

        try:
            storage.save_competition({**post, "images": []}, data)  # post tanpa gambar sama sekali
            raise AssertionError("harus raise PosterError")
        except storage.PosterError:
            pass

        flaky = {"n": 0}

        def flaky_download(url):  # gagal sekali lalu sukses: retry harus menyelamatkan
            flaky["n"] += 1
            if flaky["n"] == 1:
                raise ConnectionError("timeout")
            return b"img", "image/jpeg"

        storage.download_image = flaky_download
        assert storage.save_competition(post, data) is True
        inserted = [e[1] for e in fake.log if e[0] == "insert"]
        assert len(inserted) == 1 and inserted[0]["poster_url"].startswith("https://cdn.test/")
    finally:
        storage.client, storage.download_image, storage.POSTER_RETRY_SECONDS, storage._to_jpeg = orig


def test_add_single_skips_without_poster():
    """/tambah: kalau semua poster gagal, status not_found dan tidak ada yang tersimpan."""
    import discovery
    import main
    import storage

    def no_poster(post, data):
        raise storage.PosterError("poster gagal setelah 3x")

    patches = {
        (storage, "existing_links"): lambda links: set(),
        (storage, "name_deadline_exists"): lambda n, d: False,
        (storage, "save_competition"): no_poster,
        (discovery, "fetch_post"): lambda link: {"link_ig": link, "caption": "x", "images": ["u"], "posted_at": None},
        (main, "extract"): lambda post, today: ([dict(extractor.validate(OPEN, TODAY)[0])], None, "Groq"),
    }
    orig = {k: getattr(*k) for k in patches}
    for (mod, name), fn in patches.items():
        setattr(mod, name, fn)
    try:
        status, detail = main.add_single("https://www.instagram.com/p/NOPOSTER/", TODAY)
        assert status == "not_found" and "Poster gagal" in detail
    finally:
        for (mod, name), fn in orig.items():
            setattr(mod, name, fn)


def test_refresh_posters():
    """--refresh: poster kosong diisi ulang; post yang hilang / upload gagal dihitung failed."""
    import discovery
    import main
    import storage

    rows = [{"id": 1, "nama_lomba": "A", "link_ig": "L1"}, {"id": 2, "nama_lomba": "B", "link_ig": "L2"},
            {"id": 3, "nama_lomba": "C", "link_ig": "GONE"}]
    updated = []

    def upload(post, nama):
        if nama == "B":
            raise storage.PosterError("cdn down")
        return f"https://cdn/{nama}.jpg", f"{nama}.jpg"

    patches = {
        (storage, "rows_missing_poster"): lambda today: rows,
        (storage, "upload_poster"): upload,
        (storage, "set_poster"): lambda rid, url, path: updated.append((rid, url)),
        (discovery, "fetch_posts"): lambda links: {l: {"link_ig": l, "images": ["u"]} for l in links if l != "GONE"},
    }
    orig = {k: getattr(*k) for k in patches}
    for (mod, name), fn in patches.items():
        setattr(mod, name, fn)
    try:
        stats = main.refresh_posters(TODAY)
        assert stats == {"checked": 3, "fixed": 1, "failed": 2} and updated == [(1, "https://cdn/A.jpg")]
        storage.rows_missing_poster = lambda today: []
        assert main.refresh_posters(TODAY) == {"checked": 0, "fixed": 0, "failed": 0}  # tidak memanggil Apify
    finally:
        for (mod, name), fn in orig.items():
            setattr(mod, name, fn)


def test_gater_fallback_and_circuit_breaker():
    """GATER 403 -> post itu jatuh ke Groq, dan GATER tidak dicoba lagi sepanjang run (circuit breaker).
    GATER 504 -> fallback untuk post itu saja; post berikutnya tetap mencoba GATER."""
    calls = []
    behaviour = {"gater": "403"}

    def fake_chat(base_url, api_key, model, content, retries=None, timeout=120, **extra):
        provider = "gater" if base_url == config.GATER_BASE_URL else "groq" if base_url == config.GROQ_BASE_URL else "gemini"
        calls.append(provider)
        if provider == "gater" and behaviour["gater"] in ("403", "504"):
            raise extractor.AiError(int(behaviour["gater"]), "blocked")
        return {"needs_vision": False, "lomba": [OPEN]}

    keys = ("GATER_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY")
    orig = (extractor._chat, extractor._gater_disabled, *[getattr(config, k) for k in keys])
    extractor._chat, extractor._gater_disabled = fake_chat, False
    for k in keys:
        setattr(config, k, "test")
    try:
        items, _, engine = extractor.extract(POST, TODAY)
        assert items and engine == "Groq" and calls == ["gater", "groq"]  # 403 -> langsung Groq
        assert extractor._gater_disabled is True
        calls.clear()
        items, _, engine = extractor.extract(POST, TODAY)
        assert engine == "Groq" and calls == ["groq"]  # circuit breaker: GATER tidak dipanggil lagi

        extractor._gater_disabled, behaviour["gater"] = False, "504"
        calls.clear()
        extractor.extract(POST, TODAY)
        assert calls == ["gater", "groq"] and extractor._gater_disabled is False  # 504 tidak mematikan GATER
        behaviour["gater"] = "ok"
        calls.clear()
        items, _, engine = extractor.extract(POST, TODAY)
        assert engine == "GATER" and calls == ["gater"]  # GATER sehat -> dipakai, Groq tidak disentuh

        config.GATER_API_KEY = ""  # tanpa key GATER: langsung Groq
        calls.clear()
        assert extractor.extract(POST, TODAY)[2] == "Groq" and calls == ["groq"]
    finally:
        extractor._chat, extractor._gater_disabled = orig[0], orig[1]
        for k, v in zip(keys, orig[2:]):
            setattr(config, k, v)

if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("OK", name)
