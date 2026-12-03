"""Import an offline study page as catalog JSON and local image files."""

import argparse
from base64 import b64decode
from binascii import Error as Base64Error
import fcntl
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import struct
from tempfile import TemporaryDirectory
import zlib

from check_content import DEFAULT_WEB_ROOT, SIGN_ID, image_extension, load_json, validate


DATA_DECLARATION = re.compile(r"\bconst\s+DATA\s*=\s*(?=\[)")
IMAGE_URL = re.compile(r"data:image/(jpeg|png);base64,([A-Za-z0-9+/=]+)")


class StudyPage(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.in_script = False
        self.lists = []

    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self.in_script = True

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_script = False

    def handle_data(self, data):
        if not self.in_script:
            return
        for match in DATA_DECLARATION.finditer(data):
            items, end = json.JSONDecoder().raw_decode(data, match.end())
            if not data[end:].lstrip().startswith(";"):
                raise ValueError("DATA declaration must contain one static JSON array")
            self.lists.append(load_json(data[match.end():end]))


def study_items(source, is_html):
    text = source.decode("utf-8-sig")
    if not is_html:
        return load_json(text)
    page = StudyPage()
    page.feed(text)
    page.close()
    if len(page.lists) != 1:
        raise ValueError("Expected one embedded const DATA JSON array in the study page")
    return page.lists[0]


def save_images(data_urls, sign_id, images_dir):
    if not isinstance(data_urls, list):
        raise ValueError(f"{sign_id} has no image array")
    paths = []
    for index, uri in enumerate(data_urls, 1):
        match = IMAGE_URL.fullmatch(uri) if isinstance(uri, str) else None
        if not match:
            raise ValueError(f"{sign_id} image {index} is not an embedded JPEG or PNG")
        try:
            data = b64decode(match[2], validate=True)
        except Base64Error as error:
            raise ValueError(f"{sign_id} image {index} has invalid base64") from error
        extension = image_extension(data)
        if extension != {"jpeg": "jpg", "png": "png"}[match[1]]:
            raise ValueError(f"{sign_id} image {index} has an incorrect media type")
        filename = f"{sign_id}-{index}.{extension}"
        (images_dir / filename).write_bytes(data)
        paths.append(f"data/images/{filename}")
    return paths


def fixture_image(index):
    # Abstract test pattern. It intentionally does not depict any official sign.
    width, height = 72, 54
    ink = (68 + index * 11, 73 + index * 7, 126 + index * 6)
    light = (228, 235, 243)
    pixels = bytearray()
    for row in range(height):
        pixels.append(0)
        for column in range(width):
            striped = 6 < row < 47 and (column + row + index * 3) % 20 < 6
            pixels.extend(ink if striped else light)

    def chunk(kind, block):
        return struct.pack(">I", len(block)) + kind + block + struct.pack(">I", zlib.crc32(kind + block))

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(pixels))
        + chunk(b"IEND", b"")
    )


def fixture_items(images_dir):
    samples = (
        ("G1-01", "警告", "核心", ["图样修改"], []),
        ("G1-07", "警告", "核心", ["名称变更"], ["E4-02"]),
        ("G2-08", "禁止", "核心", ["新增"], []),
        ("G3-17", "指令", "核心", [], []),
        ("G4-01", "提示", "核心", [], []),
        ("F-01", "禁止", "核心", ["式样示意·非原图"], []),
        ("E4-02", "警告", "对照", [], ["G1-07"]),
        ("E5-22", "提示", "重点", [], []),
        ("G2-11", "禁止", "扩展", ["图样修改", "名称变更"], []),
    )
    items = []
    for index, (sign_id, category, priority, flags, links) in enumerate(samples):
        images = []
        for number in range(1, 3 if sign_id == "G4-01" else 2):
            filename = f"{sign_id}-{number}.png"
            (images_dir / filename).write_bytes(fixture_image(index + number))
            images.append(f"data/images/{filename}")
        items.append({
            "id": sign_id,
            "source": "界面测试资料",
            "code": sign_id,
            "printed": index + 1,
            "page": index + 1,
            "ref": f"界面测试资料 · {sign_id}",
            "name": f"测试{category}标志 {sign_id}",
            "category": category,
            "purpose": "用于检查图册和练习交互",
            "place": "界面测试中",
            "oral": f"这是 {sign_id}，用于验证{category}分类和口述答题流程。",
            "priority": priority,
            "flags": flags,
            "basis": "自动化测试",
            "note": "自制测试图样。",
            "images": images,
            "links": links,
        })
    return items


def build_data(data_dir, html=None, reconstructed=None, pdf=None):
    images_dir = data_dir / "images"
    images_dir.mkdir(parents=True)
    source = html or reconstructed
    if source is None:
        method = "fixture"
        provenance = {"method": method}
        items = fixture_items(images_dir)
    else:
        method = "html-import" if html else "reconstructed"
        content = source.read_bytes()
        provenance = {"method": method, "inputSha256": hashlib.sha256(content).hexdigest()}
        if pdf:
            pdf_bytes = pdf.read_bytes()
            if not pdf_bytes.startswith(b"%PDF-"):
                raise ValueError("The reference file does not start with a PDF header")
            provenance["pdfSha256"] = hashlib.sha256(pdf_bytes).hexdigest()
        items = study_items(content, is_html=html is not None)
        if not isinstance(items, list):
            raise ValueError("Study input did not contain a JSON array")
        for item in items:
            sign_id = item.get("id") if isinstance(item, dict) else None
            if not isinstance(sign_id, str) or not SIGN_ID.fullmatch(sign_id):
                raise ValueError(f"Invalid source item ID: {sign_id!r}")
            item["images"] = save_images(item.get("images"), sign_id, images_dir)
    kind = "fixture" if method == "fixture" else "study"
    catalog = {
        "schemaVersion": 1,
        "contentVersion": "2026-12",
        "kind": kind,
        "provenance": provenance,
        "items": items,
    }
    (data_dir / "signs.json").write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    validate(data_dir, kind)
    return catalog


def import_catalog(web_root, html=None, reconstructed=None, pdf=None):
    web_root.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix=".hysilens-data-", dir=web_root.parent) as temp:
        work = Path(temp)
        staging = work / "data"
        catalog = build_data(staging, html, reconstructed, pdf)
        target = web_root / "data"
        backup = work / "previous"
        lock_path = web_root.parent / f".{web_root.name}-content.lock"
        with lock_path.open("a") as lock:
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
            had_previous = target.exists()
            if had_previous:
                target.rename(backup)
            try:
                staging.rename(target)
            except OSError:
                if had_previous:
                    backup.rename(target)
                raise
    return catalog


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sources = parser.add_mutually_exclusive_group(required=True)
    sources.add_argument("--html", type=Path, help="Original confirmed offline study HTML")
    sources.add_argument("--reconstructed-json", type=Path, help="Study entries recovered from known source standards")
    sources.add_argument("--fixture", action="store_true", help="Generate abstract test visuals and test entries")
    parser.add_argument("--pdf", type=Path, help="Related reference PDF to record in the input manifest")
    parser.add_argument("--web-root", type=Path, default=DEFAULT_WEB_ROOT)
    options = parser.parse_args()
    if options.fixture and options.pdf:
        parser.error("--pdf requires a study input")
    try:
        catalog = import_catalog(options.web_root, options.html, options.reconstructed_json, options.pdf)
    except (OSError, ValueError) as error:
        parser.exit(1, f"Content import failed: {error}\n")
    print(f"Imported {len(catalog['items'])} {catalog['kind']} items into {options.web_root / 'data'}.")


if __name__ == "__main__":
    main()
