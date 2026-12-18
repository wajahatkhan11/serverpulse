"""Generates valid 32-bit RGBA PNG and Windows ICO application icons for ServerPulse Tauri builds."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path


def make_rgba_png(width: int, height: int) -> bytes:
    """Create a clean 32-bit RGBA PNG icon featuring the ServerPulse pulse mark on a #2563EB background."""
    rows = bytearray()
    for y in range(height):
        rows.append(0)  # filter type 0 (None)
        for x in range(width):
            nx = x / max(1, width - 1)
            ny = y / max(1, height - 1)
            # Rounded border check
            margin = 0.06
            if nx < margin or nx > 1 - margin or ny < margin or ny > 1 - margin:
                rows.extend((0, 0, 0, 0))
                continue
            # Pulse waveform line in white across center
            pulse_y = 0.5
            if 0.30 <= nx <= 0.42:
                pulse_y = 0.5 - (nx - 0.30) * 2.2
            elif 0.42 < nx <= 0.56:
                pulse_y = 0.236 + (nx - 0.42) * 3.6
            elif 0.56 < nx <= 0.68:
                pulse_y = 0.74 - (nx - 0.56) * 2.0

            if 0.16 <= nx <= 0.84 and abs(ny - pulse_y) <= max(0.035, 1.5 / width):
                rows.extend((255, 255, 255, 255))
            else:
                rows.extend((37, 99, 235, 255))  # #2563EB

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)  # 8-bit depth, color_type=6 (RGBA)
    idat = zlib.compress(bytes(rows), level=9)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def make_ico_from_png(png_bytes: bytes, size: int = 32) -> bytes:
    header = struct.pack("<HHH", 0, 1, 1)
    w_byte = 0 if size >= 256 else size
    entry = struct.pack("<BBBBHHII", w_byte, w_byte, 0, 0, 1, 32, len(png_bytes), 6 + 16)
    return header + entry + png_bytes


def main() -> None:
    icons_dir = Path(__file__).resolve().parents[1] / "desktop" / "src-tauri" / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)
    png32 = make_rgba_png(32, 32)
    png128 = make_rgba_png(128, 128)
    png256 = make_rgba_png(256, 256)
    (icons_dir / "32x32.png").write_bytes(png32)
    (icons_dir / "128x128.png").write_bytes(png128)
    (icons_dir / "128x128@2x.png").write_bytes(png256)
    (icons_dir / "icon.ico").write_bytes(make_ico_from_png(png256, 256))
    print(f"Generated ServerPulse RGBA icons in {icons_dir}")


if __name__ == "__main__":
    main()
