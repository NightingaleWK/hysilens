"""Validate the complete generated WebView data bundle before packaging."""

import argparse
from collections import Counter
import json
from pathlib import Path
import re


DEFAULT_WEB_ROOT = Path(__file__).resolve().parents[1] / "web"
GROUPS = {
    "G1": (52, "警告"),
    "G2": (51, "禁止"),
    "G3": (25, "指令"),
    "G4": (11, "提示"),
    "E2": (22, "禁止"),
    "E3": (13, "指令"),
    "E4": (19, "警告"),
    "E5": (26, "提示"),
    "F": (7, None),
}
SOURCES = {"G": "GB 2894—2025", "E": "GB/T 29481—2013", "F": "GB 26860—2011（补充）"}
PRIORITIES = {"核心": 60, "重点": 66, "扩展": 57, "对照": 43}
CHANGES = {"新增": 37, "图样修改": 34, "名称变更": 9}
CATEGORIES = {"禁止", "警告", "指令", "提示"}
REQUIRED_TEXT = ("id", "source", "code", "ref", "name", "category", "purpose", "place", "oral", "priority", "basis")
SIGN_ID = re.compile(r"(G[1-4]|E[2-5]|F)-[0-9]{2}")
SHA256 = re.compile(r"[0-9a-f]{64}")


def load_json(text):
    def unique_properties(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"Duplicate JSON property: {key}")
            result[key] = value
        return result

    return json.loads(text, object_pairs_hook=unique_properties)


def image_extension(data):
    if (
        len(data) >= 45
        and data[:16] == b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
        and int.from_bytes(data[16:20], "big") > 0
        and int.from_bytes(data[20:24], "big") > 0
        and data[-12:] == b"\x00\x00\x00\x00IEND\xaeB\x60\x82"
    ):
        return "png"
    if len(data) > 16 and data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"):
        return "jpg"
    raise ValueError("Expected a complete PNG or JPEG image")


def validate_item(item, data_dir, expected_kind):
    if not isinstance(item, dict):
        raise ValueError("Each catalog item must be an object")
    sign_id = item.get("id")
    if not isinstance(sign_id, str) or not SIGN_ID.fullmatch(sign_id):
        raise ValueError(f"Invalid item ID: {sign_id!r}")
    for key in REQUIRED_TEXT:
        if not isinstance(item.get(key), str) or not item[key].strip():
            raise ValueError(f"{sign_id} has no valid {key}")
    if not isinstance(item.get("note"), str):
        raise ValueError(f"{sign_id} has no valid note")
    for key in ("printed", "page"):
        if type(item.get(key)) is not int or item[key] <= 0:
            raise ValueError(f"{sign_id} has an invalid {key}")
    for key in ("flags", "images", "links"):
        values = item.get(key)
        if not isinstance(values, list) or any(not isinstance(v, str) or not v for v in values):
            raise ValueError(f"{sign_id} has invalid {key}")
        if len(set(values)) != len(values):
            raise ValueError(f"{sign_id} has a duplicate value in {key}")
    group = sign_id.split("-", 1)[0]
    _, category = GROUPS[group]
    if item["category"] not in CATEGORIES or (category and item["category"] != category):
        raise ValueError(f"{sign_id} has the wrong category")
    if item["priority"] not in PRIORITIES:
        raise ValueError(f"{sign_id} has an unknown priority")
    if expected_kind == "study" and item["source"] != SOURCES[sign_id[0]]:
        raise ValueError(f"{sign_id} has the wrong source")
    if sign_id in item["links"]:
        raise ValueError(f"{sign_id} links to itself")
    if not item["images"]:
        raise ValueError(f"{sign_id} has no images")

    image_files = set()
    for number, image in enumerate(item["images"], 1):
        if not re.fullmatch(rf"data/images/{sign_id}-{number}\.(jpg|png)", image):
            raise ValueError(f"{sign_id} image {number} has an unexpected path: {image}")
        part = Path(image).name
        path = data_dir / "images" / part
        if path.is_symlink() or not path.is_file():
            raise ValueError(f"{sign_id} image {number} is missing")
        if path.suffix != "." + image_extension(path.read_bytes()):
            raise ValueError(f"{sign_id} image {number} has the wrong file extension")
        image_files.add(part)
    return image_files


def validate(data_dir, expected_kind):
    catalog = load_json((data_dir / "signs.json").read_text(encoding="utf-8"))
    if not isinstance(catalog, dict):
        raise ValueError("Catalog must be an object")
    if type(catalog.get("schemaVersion")) is not int or catalog["schemaVersion"] != 1:
        raise ValueError("Unsupported catalog schema")
    edition = catalog.get("contentVersion")
    if not isinstance(edition, str) or not re.fullmatch(r"[0-9]{4}-(?:0[1-9]|1[0-2])", edition):
        raise ValueError("Catalog is missing a valid content version")
    if catalog.get("kind") != expected_kind:
        raise ValueError(f"Expected a {expected_kind} catalog, got {catalog.get('kind')!r}")
    provenance = catalog.get("provenance")
    if not isinstance(provenance, dict):
        raise ValueError("Missing catalog provenance")
    if expected_kind == "study":
        if provenance.get("method") not in ("html-import", "reconstructed"):
            raise ValueError("Unexpected study source method")
        if not isinstance(provenance.get("inputSha256"), str) or not SHA256.fullmatch(provenance["inputSha256"]):
            raise ValueError("Missing study source SHA-256")
        if "pdfSha256" in provenance and (
            not isinstance(provenance["pdfSha256"], str) or not SHA256.fullmatch(provenance["pdfSha256"])
        ):
            raise ValueError("Invalid reference PDF SHA-256")
    elif provenance.get("method") != "fixture":
        raise ValueError("Fixture provenance does not match")
    items = catalog.get("items")
    if not isinstance(items, list) or not items:
        raise ValueError("Catalog has no items")

    ids = set()
    images = set()
    for item in items:
        images.update(validate_item(item, data_dir, expected_kind))
        sign_id = item["id"]
        if sign_id in ids:
            raise ValueError(f"Duplicate item ID: {sign_id}")
        ids.add(sign_id)
    for item in items:
        missing = set(item["links"]) - ids
        if missing:
            raise ValueError(f"{item['id']} has unknown related IDs: {', '.join(sorted(missing))}")
    image_directory = data_dir / "images"
    if image_directory.is_symlink() or {path.name for path in image_directory.iterdir()} != images:
        raise ValueError("Images directory does not match the catalog")

    if expected_kind == "study":
        expected_ids = {
            f"{group}-{index:02d}"
            for group, (count, _) in GROUPS.items()
            for index in range(1, count + 1)
        }
        if ids != expected_ids:
            raise ValueError(f"Missing IDs: {sorted(expected_ids - ids)}; additional IDs: {sorted(ids - expected_ids)}")
        if Counter(item["priority"] for item in items) != PRIORITIES:
            raise ValueError("Study priority counts do not match the December 2026 catalog")
        for change, count in CHANGES.items():
            if sum(change in item["flags"] for item in items) != count:
                raise ValueError(f"Expected {count} items marked {change}")
        by_id = {item["id"]: item for item in items}
        if by_id["G1-07"]["name"] != "当心触电" or len(by_id["G4-01"]["images"]) != 2:
            raise ValueError("The reference warning sign or dual-image entry is inconsistent")
        for sign_id in sorted(ids):
            if sign_id.startswith("F-") and "式样示意·非原图" not in by_id[sign_id]["flags"]:
                raise ValueError(f"{sign_id} is missing its supplemental illustration label")

    return catalog


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--web-root", type=Path, default=DEFAULT_WEB_ROOT)
    parser.add_argument("--fixture", action="store_true", help="Expect artificial CI test material")
    options = parser.parse_args()
    try:
        result = validate(options.web_root / "data", "fixture" if options.fixture else "study")
    except (OSError, ValueError) as error:
        parser.exit(1, f"Content validation failed: {error}\n")
    print(f"Validated {len(result['items'])} {result['kind']} items for {result['contentVersion']}.")


if __name__ == "__main__":
    main()
