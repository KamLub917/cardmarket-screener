import argparse
import json
import re
import threading
import time
import webbrowser
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Optional
from urllib.parse import parse_qs, urlparse

import requests
from bs4 import BeautifulSoup

from sync_data import CC_BASE, DATA_DIR, ROOT_DIR, sync_all

STATIC_DIR = ROOT_DIR / "static"
WATCHLIST_PATH = DATA_DIR / "watchlist.json"
SETS_CACHE_DIR = DATA_DIR / "sets_cache"
PRICES_CC_BASE = "https://prices.cardcorpus.com"

STATE_LOCK = threading.Lock()
CATALOG: list[dict] = []
EXPANSIONS: list[dict] = []
META: dict = {}
BY_ID: dict[int, dict] = {}
SYNC_STATUS = {"running": False, "message": "Idle", "percent": 0, "error": None}


def _load_local_cache() -> bool:
    cat_path = DATA_DIR / "catalog.json"
    exp_path = DATA_DIR / "expansions.json"
    meta_path = DATA_DIR / "meta.json"
    if not (cat_path.exists() and exp_path.exists() and meta_path.exists()):
        return False

    with cat_path.open("r", encoding="utf-8") as f:
        records = json.load(f)
    with exp_path.open("r", encoding="utf-8") as f:
        exps = json.load(f)
    with meta_path.open("r", encoding="utf-8") as f:
        meta = json.load(f)

    by_id = {int(r["id"]): r for r in records}
    with STATE_LOCK:
        CATALOG.clear()
        CATALOG.extend(records)
        EXPANSIONS.clear()
        EXPANSIONS.extend(exps)
        META.clear()
        META.update(meta)
        BY_ID.clear()
        BY_ID.update(by_id)
    return True


def _run_sync(force: bool = False) -> None:
    with STATE_LOCK:
        if SYNC_STATUS["running"]:
            return
        SYNC_STATUS.update({"running": True, "message": "Starting sync...", "percent": 1, "error": None})

    def progress(msg: str, pct: int) -> None:
        with STATE_LOCK:
            SYNC_STATUS["message"] = msg
            SYNC_STATUS["percent"] = pct

    try:
        sync_all(force=force, progress_cb=progress)
        _load_local_cache()
        with STATE_LOCK:
            SYNC_STATUS.update({"running": False, "message": "Ready", "percent": 100, "error": None})
    except Exception as exc:
        with STATE_LOCK:
            SYNC_STATUS.update({"running": False, "message": "Sync failed", "percent": 0, "error": str(exc)})


def _eval_variant(
    low: Optional[float],
    trend: Optional[float],
    avg: Optional[float],
    avg7: Optional[float],
    avg30: Optional[float],
    resale_mode: str,
    fee_pct: float,
    extra_cost: float,
    exclude_outliers: bool,
    only_liquid: bool,
) -> Optional[dict]:
    if low is None or low <= 0:
        return None

    if only_liquid and (avg7 is None or avg30 is None):
        return None

    if resale_mode == "trend":
        resale = trend
    elif resale_mode == "avg30":
        resale = avg30 if avg30 is not None else trend
    elif resale_mode == "avg7":
        resale = avg7 if avg7 is not None else trend
    else:  # conservative = min(trend, avg30) when both exist
        if trend is not None and avg30 is not None:
            resale = min(trend, avg30)
        else:
            resale = trend if trend is not None else avg30

    if resale is None or resale <= 0:
        return None

    if exclude_outliers and avg30 is not None and trend is not None:
        # Reject cards where a single inflated outlier pushed trend > 2.5x 30d avg
        if trend > avg30 * 2.5:
            return None

    net_sale = resale * (1.0 - fee_pct / 100.0)
    profit = net_sale - low - extra_cost
    total_cost = low + extra_cost
    roi = (profit / total_cost * 100.0) if total_cost > 0 else 0.0
    spread = resale - low

    return {
        "buy": round(low, 2),
        "resale": round(resale, 2),
        "trend": trend,
        "avg": avg,
        "avg7": avg7,
        "avg30": avg30,
        "spread": round(spread, 2),
        "profit": round(profit, 2),
        "roi": round(roi, 1),
    }


def _query_cards(params: dict[str, list[str]]) -> dict:
    def p_str(key: str, default: str = "") -> str:
        vals = params.get(key)
        return vals[0].strip() if vals and vals[0] is not None else default

    def p_float(key: str, default: float) -> float:
        try:
            return float(p_str(key, str(default)))
        except ValueError:
            return default

    def p_int(key: str, default: int) -> int:
        try:
            return int(float(p_str(key, str(default))))
        except ValueError:
            return default

    def p_bool(key: str, default: bool) -> bool:
        v = p_str(key, "1" if default else "0").lower()
        return v in ("1", "true", "yes", "on")

    year_min = p_int("year_min", 1995)
    year_max = p_int("year_max", 2030)
    min_profit = p_float("min_profit", 5.0)
    min_roi = p_float("min_roi", 25.0)
    min_low = p_float("min_low", 1.0)
    max_low = p_float("max_low", 10000.0)
    min_trend = p_float("min_trend", 10.0)
    fee_pct = max(0.0, min(50.0, p_float("fee_pct", 5.0)))
    extra_cost = max(0.0, p_float("extra_cost", 2.5))
    resale_mode = p_str("resale_mode", "conservative")
    variant_mode = p_str("variant", "standard")
    exclude_outliers = p_bool("exclude_outliers", True)
    only_liquid = p_bool("only_liquid", False)
    include_unmapped = p_bool("include_unmapped", False)
    search = p_str("search", "").lower()
    sort_by = p_str("sort", "profit")
    sort_dir = p_str("dir", "desc").lower()
    limit = max(1, min(500, p_int("limit", 150)))
    offset = max(0, p_int("offset", 0))

    cats_raw = p_str("catalogs", "")
    cats_set = {c.strip() for c in cats_raw.split(",") if c.strip()} if cats_raw else None

    exps_raw = p_str("expansions", "")
    exps_set = None
    if exps_raw:
        exps_set = set()
        for item in exps_raw.split(","):
            item = item.strip()
            if item.lstrip("-").isdigit():
                exps_set.add(int(item))

    with STATE_LOCK:
        snap = list(CATALOG)

    hits = []
    for r in snap:
        if not include_unmapped and not r["mapped"]:
            continue

        yr = r["year"]
        if yr is not None:
            if yr < year_min or yr > year_max:
                continue
        elif not include_unmapped:
            continue

        if cats_set is not None and r["cat"] not in cats_set:
            continue

        if exps_set is not None and r["eid"] not in exps_set:
            continue

        if search:
            if search not in r["name"].lower() and search not in r["set"].lower():
                continue

        std_res = None
        holo_res = None

        if variant_mode in ("standard", "best"):
            std_res = _eval_variant(
                r["low"], r["trend"], r["avg"], r["avg7"], r["avg30"],
                resale_mode, fee_pct, extra_cost, exclude_outliers, only_liquid,
            )
        if variant_mode in ("holo", "best"):
            holo_res = _eval_variant(
                r["lowH"], r["trendH"], r["avgH"], r["avg7H"], r["avg30H"],
                resale_mode, fee_pct, extra_cost, exclude_outliers, only_liquid,
            )

        chosen_label = None
        chosen = None
        if variant_mode == "standard":
            chosen, chosen_label = std_res, "Normal"
        elif variant_mode == "holo":
            chosen, chosen_label = holo_res, "Holo"
        else:
            if std_res and holo_res:
                if holo_res["profit"] > std_res["profit"]:
                    chosen, chosen_label = holo_res, "Holo"
                else:
                    chosen, chosen_label = std_res, "Normal"
            elif std_res:
                chosen, chosen_label = std_res, "Normal"
            elif holo_res:
                chosen, chosen_label = holo_res, "Holo"

        if not chosen:
            continue
        if chosen["buy"] < min_low or chosen["buy"] > max_low:
            continue
        if chosen["resale"] < min_trend:
            continue
        if chosen["profit"] < min_profit:
            continue
        if chosen["roi"] < min_roi:
            continue

        hits.append({
            "id": r["id"],
            "name": r["name"],
            "eid": r["eid"],
            "setId": r["setId"],
            "ccId": r["ccId"],
            "set": r["set"],
            "era": r["era"],
            "cat": r["cat"],
            "year": r["year"],
            "date": r["date"],
            "variant": chosen_label,
            **chosen,
        })

    reverse = sort_dir != "asc"
    key_map = {
        "profit": lambda x: x["profit"],
        "roi": lambda x: x["roi"],
        "spread": lambda x: x["spread"],
        "resale": lambda x: x["resale"],
        "buy": lambda x: x["buy"],
        "year": lambda x: x["year"] if x["year"] is not None else (9999 if not reverse else -1),
        "name": lambda x: x["name"].lower(),
    }
    key_fn = key_map.get(sort_by, key_map["profit"])
    hits.sort(key=key_fn, reverse=reverse)

    total = len(hits)
    page = hits[offset : offset + limit]
    return {"total": total, "offset": offset, "limit": limit, "items": page}


def _load_watchlist() -> list[dict]:
    if not WATCHLIST_PATH.exists():
        return []
    try:
        with WATCHLIST_PATH.open("r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_watchlist(items: list[dict]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp = WATCHLIST_PATH.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(items, f, indent=2)
    tmp.replace(WATCHLIST_PATH)


def _parse_euro(text: str) -> Optional[float]:
    if not text:
        return None
    cleaned = text.replace("\xa0", " ").replace("EUR", "").replace("€", "").strip()
    m = re.search(r"(\d[\d\s.,]*)", cleaned)
    if not m:
        return None
    num = m.group(1).replace(" ", "")
    # Handle EU "1.234,56" vs US "1,234.56"
    if "," in num and "." in num:
        if num.rfind(",") > num.rfind("."):
            num = num.replace(".", "").replace(",", ".")
        else:
            num = num.replace(",", "")
    elif "," in num:
        parts = num.split(",")
        if len(parts[-1]) <= 2:
            num = num.replace(",", ".")
        else:
            num = num.replace(",", "")
    try:
        v = float(num)
        return round(v, 2) if 0 < v < 1_000_000 else None
    except ValueError:
        return None


def _parse_cardmarket_offers(raw_text: str) -> dict:
    """Extract lowest GD/EX/NM/LP/PL/MT prices from pasted Cardmarket HTML or plain text."""
    # Check multi-word conditions (e.g. "near mint") BEFORE "mint" so "mint" never steals "near mint".
    cond_aliases = [
        ("NM", ("near mint", "nm")),
        ("EX", ("excellent", "ex")),
        ("GD", ("good", "gd")),
        ("LP", ("light played", "lightly played", "lp")),
        ("PL", ("played", "pl")),
        ("PO", ("poor", "po")),
        ("MT", ("mint", "mt")),
    ]
    buckets: dict[str, list[float]] = {k: [] for k, _ in cond_aliases}

    def match_cond(chunk: str) -> Optional[str]:
        low = re.sub(r"\s+", " ", chunk.lower()).strip()
        for code, aliases in cond_aliases:
            for a in aliases:
                if len(a) <= 2:
                    if re.search(rf"(?<![a-z]){re.escape(a)}(?![a-z])", low):
                        return code
                else:
                    if re.search(rf"(?<![a-z]){re.escape(a)}(?![a-z])", low):
                        return code
        return None

    if "<" in raw_text and ">" in raw_text:
        soup = BeautifulSoup(raw_text, "html.parser")
        rows = soup.select(".table-body .row, .article-row, tr")
        for row in rows:
            txt = row.get_text(" ", strip=True)
            if "€" not in txt and "eur" not in txt.lower():
                continue
            cond_el = row.select_one(".product-condition, [data-original-title], .badge")
            cond_txt = ""
            if cond_el:
                cond_txt = " ".join(
                    filter(None, [cond_el.get_text(" ", strip=True), cond_el.get("data-original-title"), cond_el.get("title")])
                )
            code = match_cond(cond_txt) or match_cond(txt)
            price_el = row.select_one(".price-container, .color-primary, td.col_price")
            price_val = _parse_euro(price_el.get_text(" ", strip=True) if price_el else "")
            if price_val is None:
                for m in re.finditer(r"(\d[\d.,]*\s*€|€\s*\d[\d.,]*)", txt):
                    price_val = _parse_euro(m.group(0))
                    if price_val is not None:
                        break
            if code and price_val is not None:
                buckets[code].append(price_val)

    # Plain-text parser: bind each € price to the condition on its line or closest preceding line.
    if not any(buckets.values()):
        lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
        price_re = re.compile(r"(?:€\s*\d[\d.]*(?:[.,]\d{2})?|\d[\d.]*[.,]\d{2}\s*€)")
        has_price = [bool(price_re.search(ln) or "€" in ln) for ln in lines]
        for i, ln in enumerate(lines):
            if not has_price[i]:
                continue
            val = None
            for m in price_re.finditer(ln):
                val = _parse_euro(m.group(0))
                if val is not None:
                    break
            if val is None:
                continue
            code = match_cond(ln)
            if not code:
                for j in range(i - 1, max(-1, i - 6), -1):
                    if has_price[j]:
                        break
                    code = match_cond(lines[j])
                    if code:
                        break
            if code:
                buckets[code].append(val)

    lowest = {k: (round(min(v), 2) if v else None) for k, v in buckets.items()}
    counts = {k: len(v) for k, v in buckets.items()}
    return {"lowest": lowest, "counts": counts}


def _fetch_card_detail(id_product: int) -> dict:
    with STATE_LOCK:
        rec = BY_ID.get(id_product)
    if not rec:
        return {"error": "Card not found"}

    set_id = rec.get("setId") or ""
    cc_id = rec.get("ccId") or ""
    detail = {"card": rec, "image": None, "rarity": None, "number": None, "history": []}

    if set_id:
        SETS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        set_file = SETS_CACHE_DIR / f"{set_id.replace('/', '__')}.json"
        set_data = None
        if set_file.exists() and (time.time() - set_file.stat().st_mtime) < 7 * 86400:
            try:
                with set_file.open("r", encoding="utf-8") as f:
                    set_data = json.load(f)
            except Exception:
                set_data = None

        if set_data is None:
            try:
                r = requests.get(f"{CC_BASE}/sets/{set_id}.json", timeout=15)
                if r.ok:
                    set_data = r.json()
                    with set_file.open("w", encoding="utf-8") as f:
                        json.dump(set_data, f, separators=(",", ":"))
            except Exception:
                pass

        if isinstance(set_data, dict):
            cards_obj = set_data.get("cards")
            cinfo = None
            if cc_id and isinstance(cards_obj, dict):
                cinfo = cards_obj.get(cc_id)
            elif isinstance(cards_obj, list):
                if cc_id:
                    for item in cards_obj:
                        if isinstance(item, dict) and str(item.get("id") or "") == str(cc_id):
                            cinfo = item
                            break
                if cinfo is None:
                    base_q = re.split(r"\s*[\[(]", rec.get("name") or "")[0].strip().lower()
                    if base_q:
                        matches = [
                            item for item in cards_obj
                            if isinstance(item, dict)
                            and ((item.get("name") or "").strip().lower() == base_q
                                 or (item.get("englishName") or "").strip().lower() == base_q)
                        ]
                        if matches:
                            # Prefer holo/secret/rare match when Cardmarket name includes traits/holo
                            cinfo = max(
                                matches,
                                key=lambda m: ("secret" in (m.get("rarity") or "").lower(), "holo" in (m.get("rarity") or "").lower()),
                            )
            if isinstance(cinfo, dict):
                detail["rarity"] = cinfo.get("rarity")
                num_obj = cinfo.get("number")
                if isinstance(num_obj, dict):
                    detail["number"] = num_obj.get("printed") or num_obj.get("short") or cc_id
                else:
                    detail["number"] = num_obj or cc_id
                pic_obj = cinfo.get("picture")
                pic_id = None
                if isinstance(pic_obj, dict):
                    pic_id = ((pic_obj.get("front") or {}).get("image")) or pic_obj.get("image")
                elif isinstance(pic_obj, str):
                    pic_id = pic_obj
                if pic_id:
                    detail["image"] = f"https://img.cardcorpus.com/s1/480/{pic_id}.avif"
                cc_id = cc_id or str(cinfo.get("id") or "")

        if cc_id:
            try:
                hr = requests.get(f"{PRICES_CC_BASE}/history/{set_id}/{cc_id}.json", timeout=10)
                if hr.ok:
                    hjson = hr.json()
                    detail["history"] = hjson if isinstance(hjson, list) else hjson.get("history", [])
            except Exception:
                pass

    return detail


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, fmt, *args):
        # Quiet static polling logs; print API errors cleanly
        if len(args) >= 2 and str(args[1]).startswith("5"):
            super().log_message(fmt, *args)

    def _send_json(self, payload, status: int = 200) -> None:
        raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            length = 0
        if length <= 0 or length > 10_000_000:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/status":
            with STATE_LOCK:
                payload = {
                    "ready": len(CATALOG) > 0,
                    "sync": dict(SYNC_STATUS),
                    "meta": dict(META),
                }
            return self._send_json(payload)

        if parsed.path == "/api/meta":
            with STATE_LOCK:
                payload = {"meta": dict(META), "expansions": list(EXPANSIONS)}
            return self._send_json(payload)

        if parsed.path == "/api/cards":
            params = parse_qs(parsed.query)
            return self._send_json(_query_cards(params))

        if parsed.path == "/api/card_detail":
            params = parse_qs(parsed.query)
            try:
                pid = int(params.get("idProduct", ["0"])[0])
            except ValueError:
                return self._send_json({"error": "Invalid idProduct"}, 400)
            return self._send_json(_fetch_card_detail(pid))

        if parsed.path == "/api/watchlist":
            return self._send_json({"items": _load_watchlist()})

        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/sync":
            body = self._read_json_body()
            force = bool(body.get("force", True))
            threading.Thread(target=_run_sync, args=(force,), daemon=True).start()
            return self._send_json({"started": True})

        if parsed.path == "/api/parse_offers":
            body = self._read_json_body()
            text = str(body.get("text") or "")
            return self._send_json(_parse_cardmarket_offers(text))

        if parsed.path == "/api/watchlist":
            body = self._read_json_body()
            pid = body.get("id")
            if pid is None:
                return self._send_json({"error": "Missing id"}, 400)
            items = _load_watchlist()
            items = [it for it in items if it.get("id") != pid]
            items.insert(0, body)
            _save_watchlist(items)
            return self._send_json({"ok": True, "items": items})

        self.send_error(HTTPStatus.NOT_FOUND)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/watchlist":
            params = parse_qs(parsed.query)
            try:
                pid = int(params.get("id", ["0"])[0])
            except ValueError:
                return self._send_json({"error": "Invalid id"}, 400)
            items = [it for it in _load_watchlist() if it.get("id") != pid]
            _save_watchlist(items)
            return self._send_json({"ok": True, "items": items})

        self.send_error(HTTPStatus.NOT_FOUND)


def main():
    parser = argparse.ArgumentParser(description="Cardmarket Pokemon Restoration Screener")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true", help="Open UI in default browser")
    args = parser.parse_args()

    if not _load_local_cache():
        print("[init] No local catalog found — starting initial background sync...")
        threading.Thread(target=_run_sync, args=(False,), daemon=True).start()
    else:
        print(f"[init] Loaded {len(CATALOG)} cards across {len(EXPANSIONS)} expansions")

    server = ThreadingHTTPServer((args.host, args.port), AppHandler)
    url = f"http://{args.host}:{args.port}"
    print(f"[live] Cardmarket Screener running at {url}")
    if args.open:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[stop] Shutting down.")
        server.shutdown()


if __name__ == "__main__":
    main()
