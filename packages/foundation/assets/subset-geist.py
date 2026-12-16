#!/usr/bin/env python3
"""
Write Geist-Variable-latin.woff2: Geist-Variable.woff2 cut down to Latin and
Vietnamese. Pages declare it with GEIST_LATIN_RANGE (src/icons.ts) on top of
the full font, so other scripts still load the full file only when used.

Prerequisites:
    pip install fonttools brotli

Usage:
    python3 subset-geist.py
"""

import os
import sys

try:
    from fontTools.ttLib import TTFont
    from fontTools.subset import Subsetter, Options, parse_unicodes
except ImportError:
    print("fonttools not found. Install with: pip install fonttools brotli")
    sys.exit(1)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(SCRIPT_DIR, "Geist-Variable.woff2")
OUTPUT = os.path.join(SCRIPT_DIR, "Geist-Variable-latin.woff2")

# Keep in sync with GEIST_LATIN_RANGE in src/icons.ts. The script prints the
# remaining characters for GEIST_REST_RANGE.
UNICODE_RANGE = (
    "U+0000-00FF,U+0102-0103,U+0110-0111,U+0128-0129,U+0131,U+0152-0153,"
    "U+0168-0169,U+0192,U+01A0-01A1,U+01AF-01B0,U+02BB-02BC,U+02C6,U+02DA,U+02DC,"
    "U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,"
    "U+2000-206F,U+20AB-20AC,U+2122,U+2190-2193,U+2212,U+2215,U+25D0,U+2600,U+FEFF,U+FFFD"
)


def format_ranges(codepoints: list[int]) -> str:
    ranges: list[str] = []
    start = prev = None
    for cp in codepoints + [None]:
        if start is not None and cp == prev + 1:
            prev = cp
            continue
        if start is not None:
            ranges.append(f"U+{start:04X}" if start == prev else f"U+{start:04X}-{prev:04X}")
        start = prev = cp
    return ", ".join(ranges)


def main() -> None:
    font = TTFont(SOURCE)
    keep = set(parse_unicodes(UNICODE_RANGE))
    print("GEIST_REST_RANGE:", format_ranges(sorted(set(font.getBestCmap()) - keep)))

    options = Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.name_IDs = ["*"]

    subsetter = Subsetter(options=options)
    subsetter.populate(unicodes=keep)
    subsetter.subset(font)

    font.save(OUTPUT)
    print(f"✓ {OUTPUT}: {os.path.getsize(OUTPUT) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
