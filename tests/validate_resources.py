#!/usr/bin/env python3
"""Validate structured game data and SVG assets using the Python standard library."""
from pathlib import Path
import json
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
errors = []
json_files = sorted(ROOT.glob("data/**/*.json")) + sorted(ROOT.glob("backend/**/*.json"))
svg_files = sorted(ROOT.glob("public/**/*.svg"))

for path in json_files:
    try:
        json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        errors.append(f"{path.relative_to(ROOT)}: invalid JSON: {error}")

for path in svg_files:
    try:
        root = ET.parse(path).getroot()
        if not root.tag.endswith("svg"):
            errors.append(f"{path.relative_to(ROOT)}: root element is not SVG")
    except (OSError, ET.ParseError) as error:
        errors.append(f"{path.relative_to(ROOT)}: invalid SVG: {error}")

print(f"Validated {len(json_files)} JSON data files and {len(svg_files)} SVG assets.")
for error in errors:
    print(f"FAIL: {error}")
sys.exit(bool(errors))
