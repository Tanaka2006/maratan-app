"""共有プレビュー画像（app/api/og）用に、必要な文字だけを含むフォントを作る。

作品名・地域名・固定の文言に使う文字だけを Zen Maru Gothic（@fontsource の分割フォント）から集め、
1つの TTF にまとめて app/_data/og-font-900.ttf に書き出す。作品や地域を増やしたら実行し直す：

    python3 scripts/build-og-font.py
"""
import json
import pathlib
import re
import sys

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ROOT / "node_modules/@fontsource/zen-maru-gothic/files"
OUT = ROOT / "app/_data/og-font-900.ttf"
WEIGHT = 900

# 画像に固定で出す文言（app/api/og/route.tsx と合わせる）
FIXED = "まちぽ聖地巡礼コース物語の場所から、まちを歩こう。地元の味・文化にふれる寄り道つき位置確認済みか所作品地域…『』（）・ー〜！？!?&＆☆★♪"


def needed_chars() -> set[str]:
    works = json.loads((ROOT / "app/_data/research-works-preview.json").read_text())
    works = works if isinstance(works, list) else works["works"]
    text = FIXED + "".join(work["title"] + "".join(work["regions"]) for work in works)
    chars = set(text) | {chr(code) for code in range(0x20, 0x7F)}
    return {char for char in chars if not char.isspace() or char == " "}


def main() -> None:
    chars = needed_chars()
    codepoints = {ord(char) for char in chars}
    parts = []
    for path in sorted(FILES.glob(f"zen-maru-gothic-*-{WEIGHT}-normal.woff")):
        if not re.match(rf"zen-maru-gothic-\d+-{WEIGHT}-normal\.woff$", path.name) and "latin" not in path.name:
            continue
        font = TTFont(path)
        covered = codepoints & set(font.getBestCmap())
        if not covered:
            continue
        options = subset.Options()
        options.flavor = None
        options.layout_features = []
        options.notdef_outline = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=covered)
        subsetter.subset(font)
        font.flavor = None
        out = ROOT / f".og-font-part-{len(parts)}.ttf"
        font.save(out)
        parts.append(out)
    if not parts:
        sys.exit("フォントが見つかりません。npm ci を実行してください。")
    merged = Merger().merge([str(part) for part in parts])
    merged.save(OUT)
    for part in parts:
        part.unlink()
    missing = sorted(char for char in chars if ord(char) not in TTFont(OUT).getBestCmap() and not char.isspace())
    print(f"{OUT.relative_to(ROOT)}: {OUT.stat().st_size // 1024}KB, {len(chars)}文字", f"（フォントにない文字：{''.join(missing)}）" if missing else "")


if __name__ == "__main__":
    main()
