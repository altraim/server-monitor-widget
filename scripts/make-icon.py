#!/usr/bin/env python3
"""Generate the Windows icon for the server monitor widget."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
SCALE = 4
SIZE = 256 * SCALE


def rounded_bar(draw, box, color, radius):
    draw.rounded_rectangle(box, radius=radius, fill=color)


def build_icon():
    image = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    margin = 12 * SCALE
    radius = 56 * SCALE
    draw.rounded_rectangle(
        (margin, margin, SIZE - margin, SIZE - margin),
        radius=radius,
        fill=(11, 14, 19, 255),
        outline=(48, 56, 68, 255),
        width=3 * SCALE,
    )

    # Status dot
    dot = 9 * SCALE
    draw.ellipse((44 * SCALE, 36 * SCALE, 44 * SCALE + dot, 36 * SCALE + dot), fill=(98, 166, 138, 255))

    bars = [
        (68, 0.55, (123, 163, 154, 255)),
        (108, 0.38, (164, 151, 123, 255)),
        (148, 0.72, (147, 134, 161, 255)),
        (188, 0.48, (176, 127, 109, 255)),
    ]
    track_left = 44 * SCALE
    track_right = 212 * SCALE
    track_height = 18 * SCALE

    for y, fill_ratio, color in bars:
        top = y * SCALE
        draw.rounded_rectangle(
            (track_left, top, track_right, top + track_height),
            radius=track_height // 2,
            fill=(28, 33, 41, 255),
        )
        fill_right = track_left + (track_right - track_left) * fill_ratio
        draw.rounded_rectangle(
            (track_left, top, fill_right, top + track_height),
            radius=track_height // 2,
            fill=color,
        )

    return image.resize((256, 256), Image.Resampling.LANCZOS)


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    icon = build_icon()
    icon.save(ASSETS / "icon.png")
    icon.save(
        ASSETS / "icon.ico",
        format="ICO",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )
    print(f"created {ASSETS / 'icon.ico'}")


if __name__ == "__main__":
    main()
