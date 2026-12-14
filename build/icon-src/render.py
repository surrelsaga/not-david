#!/usr/bin/env python3
"""Render Statue Heist 32x32 pixel-art grids to macOS HIG 1024x1024 app icons and preview sheets.

Every grid pixel maps strictly to the 27-colour PAL palette in src/renderer/src/art/palette.ts.
"""

from __future__ import annotations

import argparse
import math
import re
import sys
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

RGB = Tuple[int, int, int]
RGBA = Tuple[int, int, int, int]

SRC_DIR = Path(__file__).resolve().parent
OUT_DIR = SRC_DIR.parent
PREVIEWS_DIR = OUT_DIR / "previews"
REPO_ROOT = OUT_DIR.parent.parent
PALETTE_TS = REPO_ROOT / "src" / "renderer" / "src" / "art" / "palette.ts"

CANVAS_SIZE = 1024
PLATE_SIZE = 824
GUTTER = (CANVAS_SIZE - PLATE_SIZE) // 2  # 100 px
GRID_SIZE = 32
PREVIEW_SIZES = [512, 256, 128, 64, 32, 16]
DRAFTS = [1, 2, 3]
DRAFT_TITLES = {
    1: "Draft 1: Marble Crook",
    2: "Draft 2: Golden Painting",
    3: "Draft 3: The Freeze",
}

DARK_BG = (28, 27, 36, 255)
PANEL_BG = (38, 37, 50, 255)
PANEL_BORDER = (72, 68, 96, 255)
DOCK_DARK = (26, 26, 31, 255)
DOCK_LIGHT = (230, 230, 235, 255)
TEXT_LIGHT = (242, 235, 222, 255)
TEXT_MUTED = (176, 170, 188, 255)
TEXT_DARK = (32, 30, 42, 255)


def load_palette(palette_path: Path = PALETTE_TS) -> Dict[str, RGB]:
    text = palette_path.read_text(encoding="utf-8")
    match = re.search(r"export const PAL\s*=\s*\{(.*?)\}\s*as const", text, re.DOTALL)
    if not match:
        raise RuntimeError(f"Could not locate PAL object in {palette_path}")
    body = match.group(1)
    pairs = re.findall(r"(\w+)\s*:\s*0x([0-9a-fA-F]{6})", body)
    palette: Dict[str, RGB] = {}
    for name, hex_str in pairs:
        val = int(hex_str, 16)
        palette[name] = ((val >> 16) & 0xFF, (val >> 8) & 0xFF, val & 0xFF)
    if len(palette) != 27:
        raise RuntimeError(f"Expected 27 PAL colours in {palette_path}, found {len(palette)}")
    return palette


def parse_grid(grid_path: Path, palette: Dict[str, RGB]) -> Image.Image:
    legend: Dict[str, str] = {}
    rows: List[str] = []
    for lineno, raw_line in enumerate(grid_path.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("legend:"):
            spec = line[len("legend:") :].strip()
            if "=" not in spec:
                raise ValueError(f"{grid_path}:{lineno}: invalid legend entry {spec!r}")
            ch, pal_name = spec.split("=", 1)
            if len(ch) != 1:
                raise ValueError(f"{grid_path}:{lineno}: legend key must be 1 char, got {ch!r}")
            pal_name = pal_name.strip()
            if pal_name not in palette:
                raise ValueError(f"{grid_path}:{lineno}: unknown PAL colour {pal_name!r}")
            if ch in legend:
                raise ValueError(f"{grid_path}:{lineno}: duplicate legend key {ch!r}")
            legend[ch] = pal_name
        else:
            rows.append(line)

    if len(rows) != GRID_SIZE:
        raise ValueError(f"{grid_path}: expected {GRID_SIZE} rows, got {len(rows)}")

    img = Image.new("RGB", (GRID_SIZE, GRID_SIZE))
    pixels = img.load()
    for y, row in enumerate(rows):
        if len(row) != GRID_SIZE:
            raise ValueError(f"{grid_path}: row {y} has length {len(row)}, expected {GRID_SIZE}")
        for x, ch in enumerate(row):
            if ch not in legend:
                raise ValueError(f"{grid_path}: unmapped char {ch!r} at ({x}, {y})")
            pixels[x, y] = palette[legend[ch]]
    return img


def make_squircle_mask(size: int = PLATE_SIZE, exponent: float = 5.0, ss: int = 4) -> Image.Image:
    """Create a 4x supersampled Apple-style continuous-curvature squircle mask (|x|^5 + |y|^5 <= 1)."""
    hi = size * ss
    half = hi / 2.0
    mask_hi = Image.new("L", (hi, hi), 0)
    buf = bytearray(hi * hi)
    inv_half = 1.0 / half
    # Precompute |dx/half|^p for symmetry/speed.
    d_pow = [abs((x + 0.5 - half) * inv_half) ** exponent for x in range(hi)]
    for y in range(hi):
        yp = d_pow[y]
        row_off = y * hi
        if yp <= 1.0:
            rem = 1.0 - yp
            for x in range(hi):
                if d_pow[x] <= rem:
                    buf[row_off + x] = 255
    mask_hi.frombytes(bytes(buf))
    return mask_hi.resize((size, size), Image.Resampling.LANCZOS)


def apply_rim_bevel(plate_rgba: Image.Image, mask: Image.Image) -> Image.Image:
    """Apply subtle 2px top highlight and bottom shadow strictly along the squircle perimeter."""
    w, h = plate_rgba.size
    m_bytes = mask.tobytes()
    out = plate_rgba.copy()

    # Build top-rim and bottom-rim alpha masks from shifted mask differences (2 px thick).
    top_buf = bytearray(w * h)
    bot_buf = bytearray(w * h)
    for y in range(w):
        row = y * w
        for x in range(w):
            a = m_bytes[row + x]
            if a == 0:
                continue
            above = m_bytes[(y - 2) * w + x] if y >= 2 else 0
            below = m_bytes[(y + 2) * w + x] if y + 2 < h else 0
            if a > above:
                top_buf[row + x] = min(255, int((a - above) * 0.14))
            if a > below:
                bot_buf[row + x] = min(255, int((a - below) * 0.24))

    top_overlay = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    top_overlay.putalpha(Image.frombytes("L", (w, h), bytes(top_buf)))

    bot_overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bot_overlay.putalpha(Image.frombytes("L", (w, h), bytes(bot_buf)))

    out = Image.alpha_composite(out, top_overlay)
    out = Image.alpha_composite(out, bot_overlay)
    out.putalpha(mask)
    return out


def render_macos_master(grid_img: Image.Image, mask: Image.Image) -> Image.Image:
    """Scale 32x32 nearest-neighbour 26x (832x832), center-crop to 824x824, mask, and add HIG shadow."""
    scaled = grid_img.resize((GRID_SIZE * 26, GRID_SIZE * 26), Image.Resampling.NEAREST)
    # 832 -> 824 center crop (4 px off each side) avoids any mixels inside the plate.
    plate_rgb = scaled.crop((4, 4, 4 + PLATE_SIZE, 4 + PLATE_SIZE))
    plate_rgba = plate_rgb.convert("RGBA")
    plate_rgba.putalpha(mask)
    plate_rgba = apply_rim_bevel(plate_rgba, mask)

    canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))

    # Ambient drop shadow (HIG overhead light, soft diffuse).
    ambient_alpha = mask.point(lambda p: int(p * 0.30))
    ambient_layer = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    ambient_shape = Image.new("RGBA", (PLATE_SIZE, PLATE_SIZE), (0, 0, 0, 255))
    ambient_shape.putalpha(ambient_alpha)
    ambient_layer.paste(ambient_shape, (GUTTER, GUTTER + 14))
    ambient_layer = ambient_layer.filter(ImageFilter.GaussianBlur(radius=18))

    # Tighter contact shadow directly under the plate.
    contact_alpha = mask.point(lambda p: int(p * 0.18))
    contact_layer = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    contact_shape = Image.new("RGBA", (PLATE_SIZE, PLATE_SIZE), (0, 0, 0, 255))
    contact_shape.putalpha(contact_alpha)
    contact_layer.paste(contact_shape, (GUTTER, GUTTER + 4))
    contact_layer = contact_layer.filter(ImageFilter.GaussianBlur(radius=5))

    canvas = Image.alpha_composite(canvas, ambient_layer)
    canvas = Image.alpha_composite(canvas, contact_layer)
    canvas.paste(plate_rgba, (GUTTER, GUTTER), plate_rgba)
    return canvas


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/System/Library/Fonts/Menlo.ttc",
        "/System/Library/Fonts/SFNSMono.ttf",
        "/Library/Fonts/Menlo.ttc",
    ]
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def build_sizes_sheet(
    draft_num: int,
    grid_img: Image.Image,
    master_1024: Image.Image,
    previews: Dict[int, Image.Image],
) -> Image.Image:
    """Create sizes-<n>.png showing 1024..16 side by side plus Dark/Light Dock swatches and 4x raw pixel zoom."""
    font_title = load_font(26)
    font_label = load_font(16)
    font_small = load_font(13)

    sheet_w = 2360
    sheet_h = 1384
    sheet = Image.new("RGBA", (sheet_w, sheet_h), DARK_BG)
    draw = ImageDraw.Draw(sheet)

    draw.text((48, 34), f"{DRAFT_TITLES[draft_num]} — All macOS Sizes & Readability Check", font=font_title, fill=TEXT_LIGHT)
    draw.text(
        (48, 70),
        "32x32 PAL pixel master -> 26x nearest-neighbour -> 824px HIG squircle on 1024px canvas + BOX downsamples",
        font=font_label,
        fill=TEXT_MUTED,
    )

    # Top row: 1024, 512, 256, 128, 64, 32, 16 aligned along a common baseline.
    all_imgs = [(1024, master_1024)] + [(s, previews[s]) for s in PREVIEW_SIZES]
    baseline_y = 1146
    x = 48
    gap = 28
    for size, im in all_imgs:
        y = baseline_y - size
        # Subtle slot card behind each preview
        pad = 10 if size >= 256 else 8
        card_y0 = max(108, y - pad)
        draw.rounded_rectangle(
            (x - pad, card_y0, x + size + pad, baseline_y + 38),
            radius=12,
            fill=PANEL_BG,
            outline=PANEL_BORDER,
            width=1,
        )
        sheet.alpha_composite(im, (x, y))
        label = f"{size}px"
        bbox = draw.textbbox((0, 0), label, font=font_small)
        tw = bbox[2] - bbox[0]
        draw.text((x + (size - tw) // 2, baseline_y + 12), label, font=font_small, fill=TEXT_LIGHT)
        x += size + gap + (pad * 2 if size < 128 else 14)

    # Bottom strip: Dark Dock, Light Dock, and 3x raw pixel master (96x96).
    strip_y = 1200
    swatch_h = 148

    def draw_dock_swatch(sx: int, bg: RGBA, fg: RGBA, title: str) -> int:
        sw = 390
        draw.rounded_rectangle((sx, strip_y, sx + sw, strip_y + swatch_h), radius=16, fill=bg, outline=PANEL_BORDER, width=1)
        draw.text((sx + 18, strip_y + 14), title, font=font_small, fill=fg)
        cur_x = sx + 22
        for sz in (64, 32, 16):
            im = previews[sz]
            iy = strip_y + 52 + (64 - sz) // 2
            sheet.alpha_composite(im, (cur_x, iy))
            draw.text((cur_x + sz + 8, strip_y + 76), f"{sz}", font=font_small, fill=fg)
            cur_x += sz + 46
        return sx + sw + 28

    nx = 48
    nx = draw_dock_swatch(nx, DOCK_DARK, TEXT_LIGHT, "Dark Dock (64 / 32 / 16 px)")
    nx = draw_dock_swatch(nx, DOCK_LIGHT, TEXT_DARK, "Light Dock (64 / 32 / 16 px)")

    # Raw 32x32 master zoomed 3x (96x96) + 1x (32x32) with clear headroom under title.
    raw_box_w = 450
    draw.rounded_rectangle((nx, strip_y, nx + raw_box_w, strip_y + swatch_h), radius=16, fill=PANEL_BG, outline=PANEL_BORDER, width=1)
    draw.text((nx + 18, strip_y + 14), "Raw 32x32 Grid (3x = 96px + 1x = 32px)", font=font_small, fill=TEXT_LIGHT)
    raw_3x = grid_img.resize((96, 96), Image.Resampling.NEAREST).convert("RGBA")
    raw_1x = grid_img.convert("RGBA")
    sheet.alpha_composite(raw_3x, (nx + 22, strip_y + 40))
    sheet.alpha_composite(raw_1x, (nx + 140, strip_y + 72))
    draw.text((nx + 194, strip_y + 80), "Zero mixels, 27 PAL colours", font=font_small, fill=TEXT_MUTED)

    return sheet


def build_compare_sheet(
    masters: Dict[int, Image.Image],
    previews: Dict[int, Dict[int, Image.Image]],
) -> Image.Image:
    """Create compare.png showing all 3 drafts at 1024px side by side and at 32px (plus 16/64px) on Dark & Light Docks."""
    font_title = load_font(36)
    font_sub = load_font(20)
    font_col = load_font(26)
    font_small = load_font(16)

    margin = 48
    col_gap = 44
    col_w = CANVAS_SIZE
    sheet_w = margin * 2 + col_w * 3 + col_gap * 2
    sheet_h = 1440

    sheet = Image.new("RGBA", (sheet_w, sheet_h), DARK_BG)
    draw = ImageDraw.Draw(sheet)

    draw.text((margin, 32), "Statue Heist — App Icon Draft Comparison", font=font_title, fill=TEXT_LIGHT)
    draw.text(
        (margin, 80),
        "Top: 1024x1024 macOS HIG masters (824px squircle + shadow)   |   Bottom: 1:1 64px / 32px / 16px Dock readability",
        font=font_sub,
        fill=TEXT_MUTED,
    )

    for idx, d in enumerate(DRAFTS):
        x0 = margin + idx * (col_w + col_gap)
        card_top = 132
        draw.rounded_rectangle(
            (x0 - 12, card_top - 12, x0 + col_w + 12, sheet_h - 36),
            radius=22,
            fill=PANEL_BG,
            outline=PANEL_BORDER,
            width=2,
        )
        draw.text((x0 + 18, card_top + 6), DRAFT_TITLES[d], font=font_col, fill=TEXT_LIGHT)

        # Full 1024x1024 master
        master_y = card_top + 48
        sheet.alpha_composite(masters[d], (x0, master_y))

        # Dock comparison bar directly underneath
        dock_y = master_y + CANVAS_SIZE + 16
        dock_h = 186
        half_w = (col_w - 20) // 2

        for s_idx, (bg, fg, label) in enumerate(
            [
                (DOCK_DARK, TEXT_LIGHT, "Dark Dock (1:1)"),
                (DOCK_LIGHT, TEXT_DARK, "Light Dock (1:1)"),
            ]
        ):
            dx = x0 + s_idx * (half_w + 20)
            draw.rounded_rectangle((dx, dock_y, dx + half_w, dock_y + dock_h), radius=16, fill=bg, outline=PANEL_BORDER, width=1)
            draw.text((dx + 20, dock_y + 16), label, font=font_small, fill=fg)

            # Emphasize 32px centered, flanked by 64px and 16px
            cx = dx + 36
            for sz, tag in ((64, "64"), (32, "32px"), (16, "16")):
                im = previews[d][sz]
                iy = dock_y + 58 + (64 - sz) // 2
                if sz == 32:
                    # Hug the 32px target readout cleanly
                    draw.rounded_rectangle((cx - 8, iy - 8, cx + sz + 8, iy + sz + 8), radius=8, outline=(120, 114, 156, 255), width=1)
                sheet.alpha_composite(im, (cx, iy))
                tb = draw.textbbox((0, 0), tag, font=font_small)
                tw = tb[2] - tb[0]
                draw.text((cx + (sz - tw) // 2, dock_y + 138), tag, font=font_small, fill=fg)
                cx += sz + 64

    return sheet


def export_iconset(draft_num: int, out_dir: Path, masters: Dict[int, Image.Image]) -> None:
    """Export an Apple .iconset directory ready for `iconutil -c icns`."""
    master = masters[draft_num]
    out_dir.mkdir(parents=True, exist_ok=True)
    specs = [
        ("icon_16x16.png", 16),
        ("icon_16x16@2x.png", 32),
        ("icon_32x32.png", 32),
        ("icon_32x32@2x.png", 64),
        ("icon_128x128.png", 128),
        ("icon_128x128@2x.png", 256),
        ("icon_256x256.png", 256),
        ("icon_256x256@2x.png", 512),
        ("icon_512x512.png", 512),
        ("icon_512x512@2x.png", 1024),
    ]
    for filename, sz in specs:
        im = master if sz == 1024 else master.resize((sz, sz), Image.Resampling.BOX)
        im.save(out_dir / filename)


def export_ico(draft_num: int, out_path: Path, grid_img: Image.Image) -> None:
    """Export a crisp full-bleed multi-resolution Windows .ico from the 32x32 pixel master."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ico_base = grid_img.resize((256, 256), Image.Resampling.NEAREST).convert("RGBA")
    ico_base.save(
        out_path,
        format="ICO",
        sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)],
    )


def render_all() -> None:
    palette = load_palette()
    mask = make_squircle_mask(PLATE_SIZE, exponent=5.0, ss=4)
    PREVIEWS_DIR.mkdir(parents=True, exist_ok=True)

    grids: Dict[int, Image.Image] = {}
    masters: Dict[int, Image.Image] = {}
    previews: Dict[int, Dict[int, Image.Image]] = {}

    for d in DRAFTS:
        grid_path = SRC_DIR / f"draft-{d}.grid"
        grid_img = parse_grid(grid_path, palette)
        master = render_macos_master(grid_img, mask)
        master.save(OUT_DIR / f"draft-{d}.png")

        draft_previews: Dict[int, Image.Image] = {}
        for sz in PREVIEW_SIZES:
            prev = master.resize((sz, sz), Image.Resampling.BOX)
            prev.save(PREVIEWS_DIR / f"draft-{d}-{sz}.png")
            draft_previews[sz] = prev

        grids[d] = grid_img
        masters[d] = master
        previews[d] = draft_previews

        sizes_sheet = build_sizes_sheet(d, grid_img, master, draft_previews)
        sizes_sheet.save(OUT_DIR / f"sizes-{d}.png")

    compare_sheet = build_compare_sheet(masters, previews)
    compare_sheet.save(OUT_DIR / "compare.png")


def main(argv: List[str]) -> int:
    parser = argparse.ArgumentParser(description="Render Statue Heist app icon drafts and export iconsets/ico.")
    parser.add_argument("--export-iconset", nargs=2, metavar=("DRAFT_NUM", "OUT_DIR"), help="Export .iconset directory for draft 1..3")
    parser.add_argument("--export-ico", nargs=2, metavar=("DRAFT_NUM", "OUT_PATH"), help="Export Windows .ico for draft 1..3")
    args = parser.parse_args(argv)

    if args.export_iconset:
        d = int(args.export_iconset[0])
        if d not in DRAFTS:
            raise ValueError(f"Draft must be 1..3, got {d}")
        palette = load_palette()
        mask = make_squircle_mask(PLATE_SIZE, exponent=5.0, ss=4)
        grid_img = parse_grid(SRC_DIR / f"draft-{d}.grid", palette)
        master = render_macos_master(grid_img, mask)
        export_iconset(d, Path(args.export_iconset[1]), {d: master})
        print(f"Exported iconset for draft {d} to {args.export_iconset[1]}")
        return 0

    if args.export_ico:
        d = int(args.export_ico[0])
        if d not in DRAFTS:
            raise ValueError(f"Draft must be 1..3, got {d}")
        palette = load_palette()
        grid_img = parse_grid(SRC_DIR / f"draft-{d}.grid", palette)
        export_ico(d, Path(args.export_ico[1]), grid_img)
        print(f"Exported Windows ICO for draft {d} to {args.export_ico[1]}")
        return 0

    render_all()
    print(f"Rendered all 3 drafts, previews, sizes sheets, and compare.png in {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
