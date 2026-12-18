"""Milestone 4 Tauri Desktop Application Configuration & Bundle Asset Verification Tests."""

from __future__ import annotations

import json
import struct
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def test_tauri_v2_config_reuses_react_frontend_build():
    conf_path = PROJECT_ROOT / "desktop" / "src-tauri" / "tauri.conf.json"
    assert conf_path.exists()
    conf = json.loads(conf_path.read_text(encoding="utf-8"))

    assert conf["productName"] == "ServerPulse"
    assert conf["identifier"] == "com.wajahat.serverpulse"
    assert conf["build"]["devUrl"] == "http://localhost:3000"
    assert conf["build"]["frontendDist"] == "../../frontend/build"

    resolved_dist = (conf_path.parent / conf["build"]["frontendDist"]).resolve()
    assert resolved_dist == (PROJECT_ROOT / "frontend" / "build").resolve()


def test_tauri_cargo_and_rgba_icons_valid():
    cargo_toml = (PROJECT_ROOT / "desktop" / "src-tauri" / "Cargo.toml").read_text(encoding="utf-8")
    assert 'name = "serverpulse-desktop"' in cargo_toml
    assert "tauri-build" in cargo_toml

    icons_dir = PROJECT_ROOT / "desktop" / "src-tauri" / "icons"
    for png_name, expected_w in [("32x32.png", 32), ("128x128.png", 128), ("128x128@2x.png", 256)]:
        data = (icons_dir / png_name).read_bytes()
        assert data[:8] == b"\x89PNG\r\n\x1a\n"
        # IHDR starts at byte 16: width (4B), height (4B), bit_depth (1B), color_type (1B == 6 RGBA)
        width, height, bit_depth, color_type = struct.unpack(">IIBB", data[16:26])
        assert width == expected_w
        assert height == expected_w
        assert bit_depth == 8
        assert color_type == 6, "Tauri requires 32-bit RGBA PNG icons (color_type=6)"

    ico_bytes = (icons_dir / "icon.ico").read_bytes()
    reserved, ico_type, img_count = struct.unpack("<HHH", ico_bytes[:6])
    assert reserved == 0 and ico_type == 1 and img_count >= 1
