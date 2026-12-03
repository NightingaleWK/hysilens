"""Write a synthetic offline study HTML file for import tests."""

import argparse
from base64 import b64encode
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from import_content import fixture_items


def write_html(output):
    with TemporaryDirectory(prefix="hysilens-fixture-") as directory:
        images = Path(directory)
        items = fixture_items(images)
        for item in items:
            item["images"] = [
                "data:image/png;base64," + b64encode((images / Path(path).name).read_bytes()).decode("ascii")
                for path in item["images"]
            ]
    payload = json.dumps(items, ensure_ascii=False)
    output.write_text(
        '<!doctype html>\n<meta charset="utf-8">\n<title>Hysilens 测试资料</title>\n'
        f"<script>\nconst DATA = {payload};\n</script>\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    write_html(args.output)


if __name__ == "__main__":
    main()
