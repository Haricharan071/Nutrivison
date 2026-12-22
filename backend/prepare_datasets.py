"""
prepare_datasets.py - Unify all datasets in datasets/ into:
1. Persistent nutrition memory:
   - backend/data/indb_nutrition.json (from Anuvaad_INDB_2024.11.xlsx)
   - backend/data/packaged_foods.json (from archive (2).zip -> packaged_foods_india.csv)
2. Unified, deduplicated, clean ImageFolder dataset in backend/_staging_dataset/{train,val}/:
   - archive (1).zip (239 classes)
   - archive.zip (80 classes)
   - indian-food-dataset.ndjson (51 classes with bounding-box crops)
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import os
import random
import re
import threading
import time
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATASETS_DIR = PROJECT_ROOT / "datasets"
BACKEND_DIR = Path(__file__).resolve().parent
DATA_DIR = BACKEND_DIR / "data"
STAGING_DIR = BACKEND_DIR / "_staging_dataset"
RAW_ALL_DIR = STAGING_DIR / "all"

# Canonical label merge map to eliminate spelling duplicates and unify across datasets
CANONICAL_MAP: Dict[str, str] = {
    "bagels": "bagel",
    "burger": "hamburger",
    "carrot": "carrots",
    "chicken_razala": "chicken_rezala",
    "chow_mein": "chowmein",
    "daal_puri": "dal_puri",
    "doughnut": "donuts",
    "gujhia": "gujiya",
    "gulab_jamunn": "gulab_jamun",
    "hot_dogs": "hot_dog",
    "kaathi_rolls": "kathi_roll",
    "kebab": "kebabs",
    "kuzhi_paniyaram": "paniyaram",
    "malapua": "malpua",
    "misi_roti": "missi_roti",
    "misti_doi": "mishti_doi",
    "naan_bread": "naan",
    "navrattan_korma": "navratan_korma",
    "onion_pakoda": "onion_pakora",
    "paani_puri": "pani_puri",
    "pan_cake": "pancakes",
    "pan-fried_prawns": "pan_fried_prawns",
    "qubani_ka_meetha": "khubani_ka_meetha",
    "ras_malai": "rasmalai",
    "rice_cooked": "rice",
    "sheer_korma": "sheer_khurma",
    "steamed_momo": "momos",
    "taco": "tacos",
    "waffle": "waffles",
}


def canonicalize_label(raw: str) -> str:
    s = raw.strip().lower().replace(" ", "_").replace("-", "_")
    s = re.sub(r"_+", "_", s).strip("_")
    return CANONICAL_MAP.get(s, s)


def _safe_float(v: Any, default: float = 0.0) -> float:
    try:
        if v is None or v == "":
            return default
        return float(v)
    except Exception:
        return default


def export_anuvaad_indb() -> int:
    """Parse Anuvaad_INDB_2024.11.xlsx using stdlib XML and save to backend/data/indb_nutrition.json."""
    xlsx_path = DATASETS_DIR / "Anuvaad_INDB_2024.11.xlsx"
    if not xlsx_path.exists():
        print("[Prep] Anuvaad_INDB_2024.11.xlsx not found, skipping.")
        return 0

    with zipfile.ZipFile(xlsx_path) as z:
        ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        ss_root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        strings = ["".join(t.text or "" for t in si.findall(".//m:t", ns)) for si in ss_root.findall("m:si", ns)]

        sh_root = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        rows: List[List[str]] = []
        for row_el in sh_root.findall(".//m:row", ns):
            # Map column letters to handle sparse cells accurately
            row_map: Dict[int, str] = {}
            max_col = 0
            for c in row_el.findall("m:c", ns):
                ref = c.attrib.get("r", "")
                col_letters = "".join(ch for ch in ref if ch.isalpha())
                col_idx = 0
                for ch in col_letters:
                    col_idx = col_idx * 26 + (ord(ch.upper()) - ord("A") + 1)
                col_idx = max(0, col_idx - 1)
                max_col = max(max_col, col_idx)
                t = c.attrib.get("t")
                v = c.find("m:v", ns)
                if v is None:
                    val = ""
                elif t == "s":
                    val = strings[int(v.text)]
                else:
                    val = v.text or ""
                row_map[col_idx] = val
            rows.append([row_map.get(i, "") for i in range(max_col + 1)])

    if not rows:
        return 0

    header = [h.strip() for h in rows[0]]
    col = {name: i for i, name in enumerate(header)}

    def get(r: List[str], key: str, default: str = "") -> str:
        idx = col.get(key)
        if idx is None or idx >= len(r):
            return default
        return r[idx]

    records: List[Dict[str, Any]] = []
    for r in rows[1:]:
        name = get(r, "food_name").strip()
        if not name:
            continue

        # Prefer unit serving if available, otherwise per 100g
        kcal_100 = _safe_float(get(r, "energy_kcal"))
        unit_kcal = _safe_float(get(r, "unit_serving_energy_kcal"))
        servings_unit = get(r, "servings_unit").strip()

        if unit_kcal > 0 and servings_unit:
            portion_grams = int(round((unit_kcal / kcal_100) * 100.0)) if kcal_100 > 0 else 100
            portion_grams = max(15, min(1000, portion_grams))
            portion_str = f"1 {servings_unit} ({portion_grams}g)"
            cal = int(round(unit_kcal))
            prot = round(_safe_float(get(r, "unit_serving_protein_g")), 1)
            carb = round(_safe_float(get(r, "unit_serving_carb_g")), 1)
            fat = round(_safe_float(get(r, "unit_serving_fat_g")), 1)
            fiber = round(_safe_float(get(r, "unit_serving_fibre_g")), 1)
            sugar = round(_safe_float(get(r, "unit_serving_freesugar_g")), 1)
            vita = int(round(_safe_float(get(r, "unit_serving_vita_ug"))))
            vitc = round(_safe_float(get(r, "unit_serving_vitc_mg")), 1)
            ca = int(round(_safe_float(get(r, "unit_serving_calcium_mg"))))
            fe = round(_safe_float(get(r, "unit_serving_iron_mg")), 1)
            k = int(round(_safe_float(get(r, "unit_serving_potassium_mg"))))
            na = int(round(_safe_float(get(r, "unit_serving_sodium_mg"))))
        else:
            portion_grams = 100
            portion_str = "100g"
            cal = int(round(kcal_100))
            prot = round(_safe_float(get(r, "protein_g")), 1)
            carb = round(_safe_float(get(r, "carb_g")), 1)
            fat = round(_safe_float(get(r, "fat_g")), 1)
            fiber = round(_safe_float(get(r, "fibre_g")), 1)
            sugar = round(_safe_float(get(r, "freesugar_g")), 1)
            vita = int(round(_safe_float(get(r, "vita_ug"))))
            vitc = round(_safe_float(get(r, "vitc_mg")), 1)
            ca = int(round(_safe_float(get(r, "calcium_mg"))))
            fe = round(_safe_float(get(r, "iron_mg")), 1)
            k = int(round(_safe_float(get(r, "potassium_mg"))))
            na = int(round(_safe_float(get(r, "sodium_mg"))))

        code = get(r, "food_code").strip() or f"indb_{len(records)}"
        clean_alias = re.sub(r"\([^)]*\)", "", name).strip().lower()
        aliases = [name.lower()]
        if clean_alias and clean_alias != name.lower():
            aliases.append(clean_alias)

        records.append({
            "id": f"indb_{code}",
            "name": name,
            "brand": "Anuvaad INDB 2024",
            "category": "Indian Cuisine",
            "portion": portion_str,
            "portionGrams": portion_grams,
            "calories": cal,
            "protein": prot,
            "carbs": carb,
            "fat": fat,
            "fiber": fiber,
            "sugar": sugar,
            "micronutrients": {
                "vitaminA_mcg": vita,
                "vitaminC_mg": vitc,
                "calcium_mg": ca,
                "iron_mg": fe,
                "potassium_mg": k,
                "sodium_mg": na,
            },
            "aliases": aliases,
        })

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out = DATA_DIR / "indb_nutrition.json"
    out.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[Prep] Exported {len(records)} Anuvaad INDB foods -> {out}")
    return len(records)


def export_packaged_foods() -> int:
    """Parse archive (2).zip -> packaged_foods_india.csv into backend/data/packaged_foods.json."""
    zip_path = DATASETS_DIR / "archive (2).zip"
    if not zip_path.exists():
        print("[Prep] archive (2).zip not found, skipping.")
        return 0

    records: List[Dict[str, Any]] = []
    with zipfile.ZipFile(zip_path) as z:
        with z.open("packaged_foods_india.csv") as f:
            reader = csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig", errors="replace"))
            for idx, row in enumerate(reader):
                name = (row.get("Item name") or "").strip()
                if not name:
                    continue
                brand = (row.get("Brand_Name") or "Packaged").strip().title()
                cat = (row.get("Category") or "Packaged Food").strip().title()
                sub = (row.get("Sub_Category") or "").strip().title()
                serving = int(round(_safe_float(row.get("Serving_Size_g"), 100.0))) or 100

                records.append({
                    "id": f"pkg_{row.get('S.No') or idx}",
                    "name": f"{name} ({brand})" if brand and brand.lower() not in name.lower() else name,
                    "brand": brand,
                    "category": f"{cat}" + (f" - {sub}" if sub and sub.lower() != cat.lower() else ""),
                    "portion": f"{serving}g",
                    "portionGrams": serving,
                    "calories": int(round(_safe_float(row.get("Calories_kcal")))),
                    "protein": round(_safe_float(row.get("Proteins_g")), 1),
                    "carbs": round(_safe_float(row.get("Carbohydrates_g")), 1),
                    "fat": round(_safe_float(row.get("Total_Fat_g")), 1),
                    "fiber": round(_safe_float(row.get("Dietary_Fiber_g")), 1),
                    "sugar": round(_safe_float(row.get("Sugar_g")), 1),
                    "micronutrients": {
                        "vitaminA_mcg": 0,
                        "vitaminC_mg": round(_safe_float(row.get("Vitamin")), 1),
                        "calcium_mg": int(round(_safe_float(row.get("Calcium_mg")))),
                        "iron_mg": round(_safe_float(row.get("Iron_mg")), 1),
                        "potassium_mg": 0,
                        "sodium_mg": int(round(_safe_float(row.get("Sodium_mg")))),
                    },
                    "aliases": [name.lower()],
                })

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out = DATA_DIR / "packaged_foods.json"
    out.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[Prep] Exported {len(records)} packaged foods -> {out}")
    return len(records)


def unpack_zip_datasets(seen_hashes: set) -> Dict[str, int]:
    """Extract valid images from archive (1).zip and archive.zip into RAW_ALL_DIR with SHA1 dedup."""
    counts: Dict[str, int] = defaultdict(int)
    valid_exts = {".jpg", ".jpeg", ".png", ".webp"}
    RAW_ALL_DIR.mkdir(parents=True, exist_ok=True)

    # 1. archive.zip (4000 images across 80 classes)
    z_small = DATASETS_DIR / "archive.zip"
    if z_small.exists():
        t0 = time.time()
        added = 0
        with zipfile.ZipFile(z_small) as z:
            for info in z.infolist():
                if info.is_dir():
                    continue
                parts = info.filename.split("/")
                if len(parts) < 4:
                    continue
                ext = Path(info.filename).suffix.lower()
                if ext not in valid_exts:
                    continue
                cls = canonicalize_label(parts[2])
                data = z.read(info.filename)
                if len(data) < 512:
                    continue
                h = hashlib.sha1(data).hexdigest()
                if h in seen_hashes:
                    continue
                seen_hashes.add(h)
                cls_dir = RAW_ALL_DIR / cls
                cls_dir.mkdir(parents=True, exist_ok=True)
                out_file = cls_dir / f"a0_{h[:16]}{ext}"
                out_file.write_bytes(data)
                counts[cls] += 1
                added += 1
        print(f"[Prep] archive.zip: extracted {added} unique images in {time.time()-t0:.1f}s")

    # 2. archive (1).zip (156k images across 239 folders)
    z_big = DATASETS_DIR / "archive (1).zip"
    if z_big.exists():
        t0 = time.time()
        added = 0
        skipped_dup = 0
        with zipfile.ZipFile(z_big) as z:
            for idx, info in enumerate(z.infolist()):
                if info.is_dir():
                    continue
                parts = info.filename.split("/")
                if len(parts) < 3:
                    continue
                ext = Path(info.filename).suffix.lower()
                if ext not in valid_exts:
                    continue
                cls = canonicalize_label(parts[1])
                data = z.read(info.filename)
                if len(data) < 512:
                    continue
                h = hashlib.sha1(data).hexdigest()
                if h in seen_hashes:
                    skipped_dup += 1
                    continue
                seen_hashes.add(h)
                cls_dir = RAW_ALL_DIR / cls
                cls_dir.mkdir(parents=True, exist_ok=True)
                out_file = cls_dir / f"a1_{h[:16]}{ext}"
                out_file.write_bytes(data)
                counts[cls] += 1
                added += 1
                if added % 25000 == 0:
                    print(f"[Prep] archive (1).zip progress: {added} extracted ({skipped_dup} dups skipped)...")
        print(f"[Prep] archive (1).zip: extracted {added} unique images ({skipped_dup} dups skipped) in {time.time()-t0:.1f}s")

    return counts


def download_ndjson_dataset(
    existing_counts: Dict[str, int],
    seen_hashes: set,
    target_per_class: int = 800,
    max_workers: int = 40,
) -> int:
    """
    Download images from indian-food-dataset.ndjson, prioritizing new classes and
    underrepresented classes up to `target_per_class` total images per class.
    Crops bounding boxes when an image has multiple distinct classes.
    """
    ndjson_path = DATASETS_DIR / "indian-food-dataset.ndjson"
    if not ndjson_path.exists():
        print("[Prep] indian-food-dataset.ndjson not found, skipping.")
        return 0

    try:
        from PIL import Image, ImageOps
        has_pil = True
    except ImportError:
        has_pil = False

    with open(ndjson_path, "r", encoding="utf-8") as f:
        header = json.loads(f.readline())
        raw_cls_map = header["class_names"]
        items = [json.loads(line) for line in f]

    # Select items whose classes still benefit from more samples
    class_needed: Dict[str, int] = defaultdict(int)
    selected_records: List[Dict[str, Any]] = []

    # Sort items so single-box items come first (cleaner crops)
    items.sort(key=lambda x: len((x.get("annotations") or {}).get("boxes") or []))

    for obj in items:
        boxes = (obj.get("annotations") or {}).get("boxes") or []
        if not boxes:
            continue
        wanted_boxes = []
        for b in boxes:
            cid = str(int(b[0]))
            raw_name = raw_cls_map.get(cid, "")
            if not raw_name:
                continue
            cls = canonicalize_label(raw_name)
            cur = existing_counts.get(cls, 0) + class_needed[cls]
            if cur < target_per_class:
                wanted_boxes.append((cls, b))
        if wanted_boxes:
            for cls, _ in wanted_boxes:
                class_needed[cls] += 1
            selected_records.append({"url": obj["url"], "boxes": wanted_boxes})

    print(f"[Prep] ndjson: downloading {len(selected_records)} images across {len(class_needed)} classes (PIL={has_pil})...")
    lock = threading.Lock()
    saved = 0
    failed = 0
    t0 = time.time()

    def process_one(rec: Dict[str, Any]) -> int:
        nonlocal saved, failed
        url = rec["url"]
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=12) as resp:
                raw = resp.read()
        except Exception:
            with lock:
                failed += 1
            return 0

        if len(raw) < 512:
            return 0

        local_saved = 0
        if has_pil:
            try:
                img = Image.open(io.BytesIO(raw))
                img = ImageOps.exif_transpose(img).convert("RGB")
                w, h = img.size
            except Exception:
                return 0

            boxes = rec["boxes"]
            # If image has 1 box and it covers most of image, keep full image; else crop box with 8% pad
            for idx, (cls, box) in enumerate(boxes):
                _, xc, yc, bw, bh = box
                if len(boxes) == 1 and bw * bh >= 0.55:
                    crop = img
                else:
                    pad_w, pad_h = bw * 0.08, bh * 0.08
                    x1 = max(0, int((xc - bw / 2 - pad_w) * w))
                    y1 = max(0, int((yc - bh / 2 - pad_h) * h))
                    x2 = min(w, int((xc + bw / 2 + pad_w) * w))
                    y2 = min(h, int((yc + bh / 2 + pad_h) * h))
                    if x2 - x1 < 40 or y2 - y1 < 40:
                        continue
                    crop = img.crop((x1, y1, x2, y2))

                buf = io.BytesIO()
                crop.save(buf, format="JPEG", quality=90)
                jb = buf.getvalue()
                digest = hashlib.sha1(jb).hexdigest()
                with lock:
                    if digest in seen_hashes:
                        continue
                    seen_hashes.add(digest)
                cls_dir = RAW_ALL_DIR / cls
                cls_dir.mkdir(parents=True, exist_ok=True)
                (cls_dir / f"nd_{digest[:16]}.jpg").write_bytes(jb)
                local_saved += 1
        else:
            # Fallback without PIL: only save single-class images directly
            distinct_cls = {c for c, _ in rec["boxes"]}
            if len(distinct_cls) == 1:
                cls = next(iter(distinct_cls))
                digest = hashlib.sha1(raw).hexdigest()
                with lock:
                    if digest in seen_hashes:
                        return 0
                    seen_hashes.add(digest)
                cls_dir = RAW_ALL_DIR / cls
                cls_dir.mkdir(parents=True, exist_ok=True)
                (cls_dir / f"nd_{digest[:16]}.jpg").write_bytes(raw)
                local_saved += 1

        with lock:
            saved += local_saved
        return local_saved

    with ThreadPoolExecutor(max_workers=max_workers) as ex:
        futures = [ex.submit(process_one, rec) for rec in selected_records]
        done_cnt = 0
        for _ in as_completed(futures):
            done_cnt += 1
            if done_cnt % 1500 == 0:
                print(f"[Prep] ndjson progress: {done_cnt}/{len(selected_records)} URLs | saved={saved} failed={failed} ({time.time()-t0:.1f}s)")

    print(f"[Prep] ndjson complete: saved={saved} crops, failed={failed} in {time.time()-t0:.1f}s")
    return saved


def _validate_one(f: Path) -> Optional[Path]:
    from PIL import Image
    try:
        with Image.open(f) as im:
            w, h = im.size
            if w < 32 or h < 32:
                return None
            im.verify()
        return f
    except Exception:
        return None


def create_train_val_split(val_ratio: float = 0.15, seed: int = 42) -> Tuple[int, int, int]:
    """
    Validate all images in RAW_ALL_DIR using multi-threaded PIL (removes corrupt/tiny images)
    and create a deterministic stratified train/val split in STAGING_DIR/{train,val}.
    Resumes cleanly for any class that still has files in RAW_ALL_DIR.
    """
    import shutil

    train_dir = STAGING_DIR / "train"
    val_dir = STAGING_DIR / "val"
    train_dir.mkdir(parents=True, exist_ok=True)
    val_dir.mkdir(parents=True, exist_ok=True)

    rng = random.Random(seed)
    n_train = 0
    n_val = 0
    n_bad = 0
    classes = sorted([d for d in RAW_ALL_DIR.iterdir() if d.is_dir()], key=lambda p: p.name)

    with ThreadPoolExecutor(max_workers=16) as ex:
        for idx, cls_dir in enumerate(classes, 1):
            files = [f for f in cls_dir.iterdir() if f.is_file()]
            t_cls = train_dir / cls_dir.name
            v_cls = val_dir / cls_dir.name

            if not files:
                # Already split completely in an earlier run
                if t_cls.exists():
                    n_train += len(list(t_cls.iterdir()))
                if v_cls.exists():
                    n_val += len(list(v_cls.iterdir()))
                continue

            # If partial files exist in train/val for this unfinished class, move them back first
            for partial_dir in (t_cls, v_cls):
                if partial_dir.exists():
                    for pf in partial_dir.iterdir():
                        if pf.is_file():
                            os.replace(str(pf), str(cls_dir / pf.name))
                    files = [f for f in cls_dir.iterdir() if f.is_file()]

            results = list(ex.map(_validate_one, files))
            valid_files: List[Path] = []
            for orig, res in zip(files, results):
                if res is not None:
                    valid_files.append(res)
                else:
                    n_bad += 1
                    try:
                        orig.unlink()
                    except Exception:
                        pass

            if len(valid_files) < 5:
                continue

            rng.shuffle(valid_files)
            val_count = max(2, int(round(len(valid_files) * val_ratio)))
            val_files = valid_files[:val_count]
            tr_files = valid_files[val_count:]

            t_cls.mkdir(parents=True, exist_ok=True)
            v_cls.mkdir(parents=True, exist_ok=True)

            for f in tr_files:
                os.replace(str(f), str(t_cls / f.name))
                n_train += 1
            for f in val_files:
                os.replace(str(f), str(v_cls / f.name))
                n_val += 1

            if idx % 40 == 0 or idx == len(classes):
                print(f"[Prep] Split progress: {idx}/{len(classes)} classes | train={n_train} val={n_val} bad_removed={n_bad}", flush=True)

    return len(classes), n_train, n_val


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--skip-ndjson", action="store_true")
    parser.add_argument("--only-ndjson", action="store_true")
    parser.add_argument("--only-split", action="store_true")
    parser.add_argument("--target-per-class", type=int, default=800)
    args = parser.parse_args()

    if not args.only_ndjson and not args.only_split:
        export_anuvaad_indb()
        export_packaged_foods()
        seen_hashes: set = set()
        counts = unpack_zip_datasets(seen_hashes)
    else:
        counts = defaultdict(int)
        seen_hashes = set()
        if RAW_ALL_DIR.exists():
            for d in RAW_ALL_DIR.iterdir():
                if d.is_dir():
                    files = list(d.iterdir())
                    counts[d.name] = len(files)

    if not args.skip_ndjson and not args.only_split:
        download_ndjson_dataset(counts, seen_hashes, target_per_class=args.target_per_class, max_workers=40)

    if args.only_split or (not args.skip_ndjson and not args.only_ndjson):
        create_train_val_split()

    total_classes = len([d for d in (STAGING_DIR / "train").iterdir() if d.is_dir()]) if (STAGING_DIR / "train").exists() else 0
    print(f"[Prep] Done! Classes ready for training: {total_classes}")


if __name__ == "__main__":
    main()
