import json
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Callable, Optional

import requests

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
RAW_DIR = DATA_DIR / "raw"
DIST_DATA_DIR = ROOT_DIR / "dist" / "data"

PRICE_GUIDE_URL = "https://downloads.s3.cardmarket.com/productCatalog/priceGuide/price_guide_6.json"
PRODUCTS_URL = "https://downloads.s3.cardmarket.com/productCatalog/productList/products_singles_6.json"
CC_BASE = "https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1"

CACHE_TTL_SEC = 12 * 3600


def _download_json(url: str, dest: Path, force: bool = False, timeout: int = 45, retries: int = 3) -> dict:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not force and dest.exists():
        age = time.time() - dest.stat().st_mtime
        if age < CACHE_TTL_SEC and dest.stat().st_size > 10:
            try:
                with dest.open("r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass

    last_err = None
    for attempt in range(retries):
        try:
            resp = requests.get(url, timeout=timeout)
            resp.raise_for_status()
            data = resp.json()
            tmp = dest.with_suffix(dest.suffix + ".tmp")
            with tmp.open("w", encoding="utf-8") as f:
                json.dump(data, f, separators=(",", ":"))
            tmp.replace(dest)
            return data
        except Exception as exc:
            last_err = exc
            if attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))

    raise RuntimeError(f"Failed downloading {url}: {last_err}")


def _num(val) -> Optional[float]:
    if val is None:
        return None
    try:
        v = float(val)
        return round(v, 2) if v > 0 else None
    except (TypeError, ValueError):
        return None


def _parse_year(date_str: str) -> Optional[int]:
    if not date_str or len(date_str) < 4:
        return None
    head = date_str[:4]
    if head.isdigit():
        y = int(head)
        if 1995 <= y <= 2035:
            return y
    return None


def sync_all(force: bool = False, progress_cb: Optional[Callable[[str, int], None]] = None) -> dict:
    def report(msg: str, pct: int) -> None:
        if progress_cb:
            progress_cb(msg, pct)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    report("Downloading Cardmarket Price Guide (Pokémon)...", 10)
    pg_raw = _download_json(PRICE_GUIDE_URL, RAW_DIR / "price_guide_6.json", force=force, timeout=60)

    report("Downloading Cardmarket Singles Catalog...", 28)
    ps_raw = _download_json(PRODUCTS_URL, RAW_DIR / "products_singles_6.json", force=force, timeout=60)

    report("Fetching CardCorpus expansion index & Cardmarket ID map...", 45)
    cc_index = _download_json(f"{CC_BASE}/index.json", RAW_DIR / "cc_index.json", force=force, timeout=30)
    cc_cm_raw = _download_json(f"{CC_BASE}/ids/cardmarket.json", RAW_DIR / "cc_cardmarket.json", force=force, timeout=60)
    cc_cards_map: dict = cc_cm_raw.get("cards", {})

    catalog_ids = [c["id"] for c in cc_index.get("catalogs", []) if isinstance(c, dict) and c.get("id")]
    report(f"Fetching release dates for {len(catalog_ids)} language catalogs...", 58)

    sets_meta: dict[str, dict] = {}

    def fetch_catalog(cid: str):
        url = f"{CC_BASE}/sets/{cid}.json"
        return cid, _download_json(url, RAW_DIR / f"cc_sets_{cid}.json", force=force, timeout=30)

    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(fetch_catalog, cid) for cid in catalog_ids]
        for fut in as_completed(futs):
            try:
                cid, sdata = fut.result()
            except Exception:
                continue
            for s in sdata.get("sets", []):
                sid = s.get("id")
                if not sid:
                    continue
                rel_obj = s.get("released") or {}
                rel_date = rel_obj.get("date") or ""
                era_obj = s.get("era") or {}
                sets_meta[sid] = {
                    "id": sid,
                    "name": s.get("englishName") or s.get("name") or sid,
                    "localName": s.get("name") or "",
                    "date": rel_date,
                    "year": _parse_year(rel_date),
                    "era": era_obj.get("name") or "",
                    "eraId": era_obj.get("id") or "",
                    "catalog": s.get("catalog") or cid,
                    "language": s.get("language") or cid,
                    "type": s.get("type") or "",
                }

    report("Joining prices, expansions, and release years...", 74)
    pg_by_id: dict[int, dict] = {}
    for row in pg_raw.get("priceGuides", []):
        pid = row.get("idProduct")
        if pid is not None:
            pg_by_id[int(pid)] = row

    products = ps_raw.get("products", [])

    # Vote dominant CardCorpus set for each Cardmarket idExpansion so promos/variants
    # in the same expansion inherit exact set name and release year.
    exp_votes: dict[int, dict[str, int]] = {}
    exp_date_added_min: dict[int, int] = {}
    for p in products:
        pid = p.get("idProduct")
        eid = p.get("idExpansion")
        if pid is None or eid is None:
            continue
        eid_i = int(eid)
        da_year = _parse_year(str(p.get("dateAdded") or ""))
        if da_year is not None:
            prev = exp_date_added_min.get(eid_i)
            if prev is None or da_year < prev:
                exp_date_added_min[eid_i] = da_year

        mapped = cc_cards_map.get(str(pid))
        if mapped and mapped.get("set"):
            sid = mapped["set"]
            bucket = exp_votes.setdefault(eid_i, {})
            bucket[sid] = bucket.get(sid, 0) + 1

    exp_to_set: dict[int, str] = {}
    for eid_i, counts in exp_votes.items():
        exp_to_set[eid_i] = max(counts.items(), key=lambda kv: kv[1])[0]

    report("Building local searchable catalog...", 86)
    records = []
    exp_registry: dict[int, dict] = {}

    for p in products:
        pid = p.get("idProduct")
        if pid is None:
            continue
        pid_i = int(pid)
        pg = pg_by_id.get(pid_i)
        if not pg:
            continue

        low = _num(pg.get("low"))
        trend = _num(pg.get("trend"))
        avg = _num(pg.get("avg"))
        avg1 = _num(pg.get("avg1"))
        avg7 = _num(pg.get("avg7"))
        avg30 = _num(pg.get("avg30"))

        low_h = _num(pg.get("low-holo"))
        trend_h = _num(pg.get("trend-holo"))
        avg_h = _num(pg.get("avg-holo"))
        avg1_h = _num(pg.get("avg1-holo"))
        avg7_h = _num(pg.get("avg7-holo"))
        avg30_h = _num(pg.get("avg30-holo"))

        # Keep records that have at least one buy floor or trend metric
        if not any(x is not None for x in (low, trend, avg30, low_h, trend_h, avg30_h)):
            continue

        eid = p.get("idExpansion")
        eid_i = int(eid) if eid is not None else -1

        cc_entry = cc_cards_map.get(str(pid_i))
        cc_set_id = (cc_entry or {}).get("set") or exp_to_set.get(eid_i) or ""
        cc_card_id = (cc_entry or {}).get("card") or (cc_entry or {}).get("id") or ""
        smeta = sets_meta.get(cc_set_id) if cc_set_id else None

        if smeta:
            set_name = smeta["name"]
            rel_date = smeta["date"]
            year = smeta["year"]
            era = smeta["era"]
            catalog = smeta["catalog"]
            mapped_flag = True
        else:
            set_name = f"Expansion #{eid_i}" if eid_i >= 0 else "Unknown Expansion"
            rel_date = ""
            year = exp_date_added_min.get(eid_i) or _parse_year(str(p.get("dateAdded") or ""))
            era = "Unmapped"
            catalog = "other"
            mapped_flag = False

        if eid_i not in exp_registry:
            exp_registry[eid_i] = {
                "idExpansion": eid_i,
                "setId": cc_set_id,
                "name": set_name,
                "date": rel_date,
                "year": year,
                "era": era,
                "catalog": catalog,
                "mapped": mapped_flag,
                "count": 0,
            }
        exp_registry[eid_i]["count"] += 1

        records.append({
            "id": pid_i,
            "name": p.get("name") or f"Card #{pid_i}",
            "eid": eid_i,
            "setId": cc_set_id,
            "ccId": cc_card_id,
            "set": set_name,
            "era": era,
            "cat": catalog,
            "year": year,
            "date": rel_date,
            "mapped": 1 if mapped_flag else 0,
            "low": low,
            "avg": avg,
            "trend": trend,
            "avg1": avg1,
            "avg7": avg7,
            "avg30": avg30,
            "lowH": low_h,
            "avgH": avg_h,
            "trendH": trend_h,
            "avg1H": avg1_h,
            "avg7H": avg7_h,
            "avg30H": avg30_h,
        })

    expansions_list = sorted(
        exp_registry.values(),
        key=lambda e: (e["year"] is None, e["year"] or 9999, e["name"].lower()),
    )

    if len(records) < 10000 or len(expansions_list) < 100:
        raise RuntimeError(
            f"Upstream sanity check failed: records={len(records)}, expansions={len(expansions_list)}; aborting overwrite"
        )

    years = [r["year"] for r in records if r["year"] is not None]
    meta = {
        "syncedAt": datetime.now(timezone.utc).isoformat(),
        "priceGuideCreatedAt": pg_raw.get("createdAt") or "",
        "productsCreatedAt": ps_raw.get("createdAt") or "",
        "totalRecords": len(records),
        "totalExpansions": len(expansions_list),
        "mappedRecords": sum(1 for r in records if r["mapped"]),
        "minYear": min(years) if years else 1996,
        "maxYear": max(years) if years else 2026,
        "catalogs": sorted({r["cat"] for r in records}),
    }

    report("Writing local catalog cache & compact static bundle...", 95)
    for fname, payload in (
        ("catalog.json", records),
        ("expansions.json", expansions_list),
        ("meta.json", meta),
    ):
        target = DATA_DIR / fname
        tmp = target.with_suffix(".tmp")
        with tmp.open("w", encoding="utf-8") as f:
            json.dump(payload, f, separators=(",", ":"))
        tmp.replace(target)

    # Compact array-based catalog for static web hosting (<< 25 MiB limit)
    DIST_DATA_DIR.mkdir(parents=True, exist_ok=True)
    set_table = []
    set_idx_map = {}
    compact_rows = []
    for r in records:
        skey = (r["eid"], r["setId"], r["set"], r["era"], r["cat"], r["year"], r["date"], r["mapped"])
        si = set_idx_map.get(skey)
        if si is None:
            si = len(set_table)
            set_idx_map[skey] = si
            set_table.append([r["eid"], r["setId"], r["set"], r["era"], r["cat"], r["year"], r["date"], r["mapped"]])
        compact_rows.append([
            r["id"],
            r["name"],
            si,
            r["ccId"] or "",
            r["low"],
            r["trend"],
            r["avg"],
            r["avg7"],
            r["avg30"],
            r["lowH"],
            r["trendH"],
            r["avgH"],
            r["avg7H"],
            r["avg30H"],
            r["avg1"],
            r["avg1H"],
        ])

    static_catalog = {"sets": set_table, "rows": compact_rows}
    for out_dir in (DIST_DATA_DIR,):
        for fname, payload in (
            ("catalog.min.json", static_catalog),
            ("expansions.json", expansions_list),
            ("meta.json", meta),
        ):
            target = out_dir / fname
            tmp = target.with_suffix(".tmp")
            with tmp.open("w", encoding="utf-8") as f:
                json.dump(payload, f, separators=(",", ":"))
            tmp.replace(target)

    report("Sync complete.", 100)
    return meta


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Sync Cardmarket Pokemon S3 + CardCorpus catalog")
    parser.add_argument("--force", action="store_true", help="Ignore 12h raw file cache and redownload")
    args = parser.parse_args()

    res = sync_all(force=args.force, progress_cb=lambda m, p: print(f"[{p:3d}%] {m}"))
    print(json.dumps(res, indent=2))
