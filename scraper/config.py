"""Konfigurasi PALOMBA scraper: env, target discovery, dan konstanta delay/retry."""
import logging
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env")
except ImportError:
    pass

PIPELINE_V2 = os.getenv("PALOMBA_V2", "").lower() in {"true", "1", "yes"}
GROQ_ENABLED = (os.getenv("GROQ_ENABLED") or ("0" if PIPELINE_V2 else "1")) == "1"

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
GATER_API_KEY = os.getenv("GATER_API_KEY", "")  # opsional: kosong = langsung Groq/Gemini
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
APIFY_API_TOKEN = os.getenv("APIFY_API_TOKEN", "")
SERPER_API_KEY = os.getenv("SERPER_API_KEY", "")
DISCORD_WEBHOOK_URL = os.getenv("DISCORD_WEBHOOK_URL", "")
# Diisi workflow add-manual saat dipicu /tambah: dipakai untuk mengedit balasan "lagi memproses" jadi hasil akhir.
DISCORD_INTERACTION_APP_ID = os.getenv("DISCORD_INTERACTION_APP_ID", "")
DISCORD_INTERACTION_TOKEN = os.getenv("DISCORD_INTERACTION_TOKEN", "")

# Urutan provider: GATER (gateway, opsional) -> Groq (teks) / Gemini (vision) langsung. GATER membatasi 10 IP,
# sedangkan IP runner GitHub Actions berganti tiap run, jadi ada fallback + circuit breaker 403 di extractor.
GATER_BASE_URL = os.getenv("GATER_BASE_URL", "https://api.gater.ai.id/v1").rstrip("/")
GATER_TEXT_MODEL = os.getenv("GATER_TEXT_MODEL", "deepseek-v4.1-flash")
GATER_VISION_MODEL = os.getenv("GATER_VISION_MODEL", "gemini-3.8-flash")
GATER_TIMEOUT = float(os.getenv("GATER_TIMEOUT", "45"))
GROQ_BASE_URL = "https://api.groq.com/openai/v1"
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai"
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
VISION_MAX_IMAGES = int(os.getenv("VISION_MAX_IMAGES", "10"))

MAX_POSTS_PER_SOURCE = int(os.getenv("MAX_POSTS_PER_SOURCE", "4"))
REQUEST_DELAY_SECONDS = float(os.getenv("REQUEST_DELAY_SECONDS", "5"))
MAX_RETRIES = int(os.getenv("MAX_RETRIES", "3"))
RETRY_BASE_SECONDS = float(os.getenv("RETRY_BASE_SECONDS", "10"))
# Run tiap 2 hari + overlap 1 hari, supaya post yang error di run sebelumnya dicoba lagi.
LOOKBACK_DAYS = int(os.getenv("LOOKBACK_DAYS", "3"))
# Dihapus H+1: sehari setelah deadline (deadline < hari ini). Website sudah menyembunyikan yang lewat deadline.
CLEANUP_AFTER_DAYS = 0
HTTP_TIMEOUT = 30

HASHTAGS = [
    "infolomba",
    "lombagratis",
    "lombanasional",
    "lombamahasiswa",
    "lombait",
    "hackathonindonesia",
    "businesscasecompetition",
    "businessplancompetition",
    "lombabisnismahasiswa",
    "lombakti",
    "lombaesai",
    "lombaposter",
]

# Username akun kurasi info lomba, dipisah koma, tanpa "@". Diisi lewat env supaya bisa diganti tanpa deploy ulang.
CURATED_ACCOUNTS = [a.strip().lstrip("@") for a in os.getenv("CURATED_ACCOUNTS", "").split(",") if a.strip()]

# Google Dorking via Serper (hanya jalan kalau SERPER_API_KEY ada). Menjangkau pemda/dinas/kampus daerah
# yang jarang memakai hashtag lomba populer.
DORK_QUERIES = [
    'site:instagram.com/p/ "lomba" "pendaftaran" "deadline"',
    'site:instagram.com/p/ "lomba" ("pemkab" OR "pemkot" OR "pemprov" OR "dinas")',
    'site:instagram.com/p/ "lomba" ("universitas" OR "politeknik" OR "BEM") "terbuka untuk umum"',
    'site:instagram.com/p/ "kompetisi" "mahasiswa" "gratis" "pendaftaran"',
]

APIFY_POST_ACTOR = "apify/instagram-scraper"
APIFY_HASHTAG_ACTOR = "apify/instagram-hashtag-scraper"  # docs aktor ini menyebut eksplisit mengambil post terbaru

# Urutan = urutan kategori di web. "Business" mencakup business case, mini case, marketing case, business plan, dkk.
KATEGORI = ["IT & Tech", "Business", "Esai & KTI", "Poster & Infografis", "Lainnya"]
TAGS_BY_KATEGORI = {
    "IT & Tech": ["Hackathon & Dev", "UI/UX", "Data & AI", "CTF & Cyber", "Competitive Prog"],
    "Business": ["Business Case", "Business Plan", "Marketing & Branding"],
    "Esai & KTI": ["Esai", "KTI & Paper"],
    "Poster & Infografis": ["Poster", "Infografis"],
    "Lainnya": ["Debat & Speech", "Video & Foto", "Desain & Seni"],
}
ALL_TAGS = [t for tags in TAGS_BY_KATEGORI.values() for t in tags]
PESERTA = ["Pelajar/SMA", "Mahasiswa", "Umum"]
WILAYAH = ["Indonesia", "Luar Negeri"]
BIAYA = ["Gratis", "Berbayar"]

POSTER_BUCKET = "posters"
POSTER_MAX_WIDTH = 1080  # cukup untuk tampilan poster, menghemat kuota Storage free tier (1 GB)

WIB = timezone(timedelta(hours=7))  # Indonesia tidak memakai DST, jadi offset tetap tanpa perlu tzdata


def today_wib():
    return datetime.now(WIB).date()


def setup_logging():
    logging.basicConfig(
        level=os.getenv("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)-7s [%(name)s] %(message)s",
        datefmt="%H:%M:%S",
    )
    # httpx mencatat tiap request (termasuk URL Supabase); cukup tampil kalau warning.
    for noisy in ("httpx", "httpx2", "httpcore", "apify_client"):
        logging.getLogger(noisy).setLevel(logging.WARNING)


def redact(text):
    """Hapus nilai rahasia dari teks sebelum dikirim ke log/Discord."""
    text = str(text)
    for secret in (SUPABASE_SERVICE_ROLE_KEY, GATER_API_KEY, GROQ_API_KEY, GEMINI_API_KEY, APIFY_API_TOKEN, SERPER_API_KEY,
                   DISCORD_WEBHOOK_URL, DISCORD_INTERACTION_TOKEN):
        if secret:
            text = text.replace(secret, "***")
    return text
