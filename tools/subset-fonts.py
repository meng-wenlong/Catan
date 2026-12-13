"""从仓库已有的字体生成网页用的子集。仅在更新界面文案时手动运行。"""
from pathlib import Path
import re

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FONTS = PUBLIC / "fonts"


def ui_characters():
    # 包含服务端的中文提示、日志和卡牌名。额外保留常用数字、标点和全角字母。
    chars = {chr(i) for i in range(32, 127)} | {chr(i) for i in range(0xff01, 0xff5f)}
    sources = [PUBLIC / "index.html", PUBLIC / "style.css",
               *(PUBLIC / "js").glob("*.js"), *(ROOT / "server").glob("*.js")]
    for path in sources:
        source = path.read_text(encoding="utf-8")
        source = re.sub(r"<!--.*?-->|/\*.*?\*/", "", source, flags=re.S)
        for line in source.splitlines():
            chars.update(re.split(r"^\s*//|\s+//", line, maxsplit=1)[0])
    return chars


def main():
    characters = ui_characters()
    for weight in ("Regular", "Bold", "Heavy"):
        src = FONTS / f"GlowSansSC-{weight}.woff2"
        dest = FONTS / f"GlowSansSC-UI-{weight}.woff2"
        font = TTFont(src, recalcTimestamp=False)
        codes = set(font.getBestCmap()).intersection(map(ord, characters))
        subsetter = subset.Subsetter()
        subsetter.populate(unicodes=codes)
        subsetter.subset(font)
        font.save(dest)
        assert codes <= TTFont(dest).getBestCmap().keys()
        print(f"{dest.name}  {len(codes)} characters  {dest.stat().st_size} bytes")


if __name__ == "__main__":
    main()
