#!/usr/bin/env python3
"""Web-optimize protocol page scans into figures/ and generate PWA icons."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

INBOX = Path("/Users/leeyinglarrysoo/Library/Mobile Documents/iCloud~md~obsidian/Documents/Larry/00-INBOX")
PREFIX = "fig-ICU-Hyperglycemia-Protocol-2024"
OUT = Path("/Users/leeyinglarrysoo/icu-glucose-pwa/figures")
ICONS = Path("/Users/leeyinglarrysoo/icu-glucose-pwa/icons")

# printed page -> source scan file stem
PAGE_MAP = {
    1: "p01", 2: "01", 3: "02", 4: "03", 5: "04", 6: "p06", 7: "05",
    8: "p08", 9: "p09", 10: "06", 11: "07", 12: "08", 13: "09",
    14: "10", 15: "11", 16: "12", 17: "13", 18: "14", 19: "15",
}

MAXW = 1500
for page, stem in PAGE_MAP.items():
    src = INBOX / f"{PREFIX}-{stem}.png"
    img = Image.open(src).convert("RGB")
    if img.width > MAXW:
        h = round(img.height * MAXW / img.width)
        img = img.resize((MAXW, h), Image.LANCZOS)
    dst = OUT / f"page-{page:02d}.webp"
    img.save(dst, "WEBP", quality=78, method=6)
    print(f"page {page:02d} <- {stem}  {dst.stat().st_size//1024} KB")

total = sum(f.stat().st_size for f in OUT.glob("*.webp"))
print(f"figures total: {total//1024} KB")

# --- icons: simple drop + rising glucose-curve glyph ---
def make_icon(size, maskable=False):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    teal = (13, 110, 124, 255)
    # background rounded square
    pad = 0 if maskable else int(size * 0.06)
    r = int(size * 0.18)
    d.rounded_rectangle([pad, pad, size - pad, size - pad], radius=r, fill=teal)
    # white "G" + curve
    inset = size * 0.20
    # rising line (glucose trend)
    pts = [
        (inset, size * 0.70),
        (size * 0.40, size * 0.55),
        (size * 0.58, size * 0.62),
        (size - inset, size * 0.30),
    ]
    d.line(pts, fill=(255, 255, 255, 255), width=max(2, int(size * 0.05)), joint="curve")
    # droplet dot
    dr = size * 0.07
    cx, cy = size - inset, size * 0.30
    d.ellipse([cx - dr, cy - dr, cx + dr, cy + dr], fill=(255, 255, 255, 255))
    # label
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", int(size * 0.26))
    except Exception:
        font = ImageFont.load_default()
    d.text((size * 0.16, size * 0.16), "BG", font=font, fill=(255, 255, 255, 255))
    return img

for s in (192, 512):
    make_icon(s).save(ICONS / f"icon-{s}.png")
    print(f"icon-{s}.png")
make_icon(512, maskable=True).save(ICONS / "icon-maskable.png")
make_icon(180).save(ICONS / "apple-touch-icon.png")
print("icons done")
