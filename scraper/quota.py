"""Reservasi lintas runner. Catat sebelum memanggil layanan berkuota."""
import logging
from datetime import datetime
from decimal import Decimal, ROUND_DOWN

import requests

import config

log = logging.getLogger("quota")


def reserve(provider, period, units, limit):
    import storage
    return storage.client().rpc("palomba_reserve", {
        "p_provider": provider, "p_start": period, "p_amount": float(units), "p_limit": limit,
    }).execute().data is True


def gemini_allowed():
    from zoneinfo import ZoneInfo
    day = datetime.now(ZoneInfo("America/Los_Angeles")).replace(hour=0, minute=0, second=0, microsecond=0)
    return reserve("gemini", day.isoformat(), 1, 480)


def serper_allowed():
    period = datetime.now(config.WIB).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return reserve("serper", period.isoformat(), 1, 100)


def _allowance():
    response = requests.get("https://api.apify.com/v2/users/me/limits",
                            headers={"Authorization": f"Bearer {config.APIFY_API_TOKEN}"},
                            timeout=config.HTTP_TIMEOUT)
    response.raise_for_status()
    data = response.json()["data"]
    cycle = data["monthlyUsageCycle"]
    remaining = min(Decimal("5"), Decimal(str(data["limits"]["maxMonthlyUsageUsd"]))) - Decimal(
        str(data["current"]["monthlyUsageUsd"]))
    return cycle, remaining


def manual_budget(count):
    cycle, remaining = _allowance()
    cap = min(Decimal("0.30"), Decimal("0.02") * count)
    if remaining < cap or not reserve("apify-manual", cycle["startAt"], cap, 1.80):
        raise RuntimeError("Anggaran Apify manual tidak cukup. Gunakan poster lokal.")
    return cap


def discovery_budget(completed=(), productivity=None):
    cycle, remaining = _allowance()
    # Sisakan US$0,40 di akun. Kurangi alokasi bila sisa siklus masih panjang.
    days = max(1, (datetime.fromisoformat(cycle["endAt"].replace("Z", "+00:00")).date()
                   - config.today_wib()).days + 1)
    amount = min(Decimal("0.20"), (remaining - Decimal("0.40")) / ((days+1)//2))
    amount = amount.quantize(Decimal("0.01"), rounding=ROUND_DOWN)
    if amount < Decimal("0.03"):
        log.warning("Discovery ditunda karena anggaran Apify. Antrean lama tetap berjalan.")
        return {}
    # Distribusi berdasarkan kebutuhan tiap actor. Batas total tidak melewati reservasi.
    cents = int(amount * 100)
    tags, curated = cents*35//100, cents*50//100
    if productivity and cents >= 10:
        rates = [base * (0.5 + productivity.get(key, 0.5))
                 for key, base in (("hashtag", 35), ("akun", 50), ("serper", 15))]
        tags, curated = [max(1, int(cents * weight / sum(rates))) for weight in rates[:2]]
    caps = {"hashtag": Decimal(tags)/100, "akun": Decimal(curated)/100,
            "serper": Decimal(cents-tags-curated)/100}
    if not config.CURATED_ACCOUNTS:
        caps.pop("akun")
    if not config.SERPER_API_KEY:
        caps.pop("serper")
    caps = {key: cap for key, cap in caps.items() if key not in completed}
    if caps and not reserve("apify-discovery", cycle["startAt"], sum(caps.values()), 3.20):
        return {}
    return caps


def record_ai(provider, model, response):
    import storage
    try:
        usage = {}
        if response is not None and response.ok:
            try:
                usage = response.json().get("usage") or {}
            except ValueError:
                pass
        storage.client().table("api_usage").insert({
            "provider": provider, "model": model,
            "status_code": response.status_code if response is not None else None,
            "input_tokens": usage.get("prompt_tokens"), "output_tokens": usage.get("completion_tokens"),
        }).execute()
    except Exception as exc:
        log.warning("Pencatatan penggunaan AI gagal (%s)", type(exc).__name__)
