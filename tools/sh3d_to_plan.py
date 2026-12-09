#!/usr/bin/env python3
"""Convert a Sweet Home 3D model (.sh3d) into plan.json for floorplan-card.

Usage:
    python3 tools/sh3d_to_plan.py model.sh3d -o www/floorplan/plan.json \
        --names tools/rooms.json --preview preview.svg

rooms.json maps a room id or its 1-based index (as shown in the preview)
to a display name, e.g. {"1": "Salon", "room-5022...": "Kuchnia"}.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from html import escape

WINDOW_RE = re.compile(r"okno|window", re.IGNORECASE)


def read_home_xml(path) -> ET.Element:
    with zipfile.ZipFile(path) as z:
        return ET.fromstring(z.read("Home.xml"))


def _f(el: ET.Element, attr: str, default: float | None = 0.0) -> float | None:
    value = el.get(attr)
    return default if value is None else float(value)


def _r(value: float) -> float:
    return round(value, 1)


def polygon_centroid(points) -> tuple[float, float]:
    area = cx = cy = 0.0
    n = len(points)
    for i in range(n):
        x0, y0 = points[i]
        x1, y1 = points[(i + 1) % n]
        cross = x0 * y1 - x1 * y0
        area += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    if abs(area) < 1e-9:
        return (sum(p[0] for p in points) / n, sum(p[1] for p in points) / n)
    area *= 0.5
    return (cx / (6 * area), cy / (6 * area))


def extract_plan(root: ET.Element, names: dict) -> dict:
    wall_height = _f(root, "wallHeight", 250.0)
    xs: list[float] = []
    ys: list[float] = []

    rooms = []
    for index, room in enumerate(root.iter("room"), start=1):
        pts = [(float(p.get("x")), float(p.get("y"))) for p in room.findall("point")]
        if len(pts) < 3:
            continue
        room_id = room.get("id") or f"room-{index}"
        name = names.get(room_id) or names.get(str(index)) or room.get("name")
        cx, cy = polygon_centroid(pts)
        xs.extend(p[0] for p in pts)
        ys.extend(p[1] for p in pts)
        rooms.append({
            "id": room_id,
            "index": index,
            "name": name,
            "points": [[_r(x), _r(y)] for x, y in pts],
            "center": [_r(cx), _r(cy)],
        })

    walls = []
    for wall in root.iter("wall"):
        x1, y1 = _f(wall, "xStart"), _f(wall, "yStart")
        x2, y2 = _f(wall, "xEnd"), _f(wall, "yEnd")
        thickness = _f(wall, "thickness", 10.0)
        half = thickness / 2
        xs.extend([x1 - half, x1 + half, x2 - half, x2 + half])
        ys.extend([y1 - half, y1 + half, y2 - half, y2 + half])
        walls.append({
            "x1": _r(x1), "y1": _r(y1), "x2": _r(x2), "y2": _r(y2),
            "thickness": _r(thickness),
            "height": _r(_f(wall, "height", wall_height)),
            "arc": _f(wall, "arcExtent", None),
        })

    openings = []
    for item in root.iter("doorOrWindow"):
        if item.get("visible") == "false":
            continue
        label = f"{item.get('name', '')} {item.get('catalogId', '')}"
        openings.append({
            "kind": "window" if WINDOW_RE.search(label) else "door",
            "name": item.get("name"),
            "x": _r(_f(item, "x")), "y": _r(_f(item, "y")),
            "width": _r(_f(item, "width")), "depth": _r(_f(item, "depth")),
            "angle": _f(item, "angle"),
        })

    furniture = []
    for item in root.iter():
        if item.tag not in ("pieceOfFurniture", "light", "shelfUnit") or item.get("visible") == "false":
            continue
        piece = {
            "name": item.get("name"),
            "x": _r(_f(item, "x")), "y": _r(_f(item, "y")),
            "width": _r(_f(item, "width")), "depth": _r(_f(item, "depth")),
            "height": _r(_f(item, "height")),
            "elevation": _r(_f(item, "elevation")),
            "angle": _f(item, "angle"),
        }
        if item.get("catalogId"):
            piece["catalog"] = item.get("catalogId")
        color = item.get("color") or ""
        if re.fullmatch(r"[0-9a-fA-F]{8}", color):
            piece["color"] = "#" + color[2:].lower()
        if item.tag == "light":
            piece["light"] = True
        furniture.append(piece)

    bounds = (
        {"minX": _r(min(xs)), "minY": _r(min(ys)), "maxX": _r(max(xs)), "maxY": _r(max(ys))}
        if xs else {"minX": 0, "minY": 0, "maxX": 0, "maxY": 0}
    )
    return {
        "version": 1,
        "unit": "cm",
        "wallHeight": wall_height,
        "bounds": bounds,
        "rooms": rooms,
        "walls": walls,
        "openings": openings,
        "furniture": furniture,
    }


def render_preview_svg(plan: dict) -> str:
    b = plan["bounds"]
    pad = 30
    vb = f"{b['minX'] - pad} {b['minY'] - pad} {b['maxX'] - b['minX'] + 2 * pad} {b['maxY'] - b['minY'] + 2 * pad}"
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" style="background:#1b2027">']
    for room in plan["rooms"]:
        pts = " ".join(f"{x},{y}" for x, y in room["points"])
        parts.append(f'<polygon points="{pts}" fill="#2a323d" stroke="#56606c" stroke-width="2"/>')
    for w in plan["walls"]:
        parts.append(
            f'<line x1="{w["x1"]}" y1="{w["y1"]}" x2="{w["x2"]}" y2="{w["y2"]}" '
            f'stroke="#c9d1d9" stroke-width="{w["thickness"]}"/>'
        )
    for room in plan["rooms"]:
        cx, cy = room["center"]
        label = escape(f"{room['index']}" + (f" {room['name']}" if room["name"] else ""))
        parts.append(
            f'<text x="{cx}" y="{cy}" fill="#ffd166" font-size="36" text-anchor="middle" '
            f'font-family="sans-serif">{label}</text>'
        )
    parts.append("</svg>")
    return "\n".join(parts)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("model", help="path to .sh3d file")
    parser.add_argument("-o", "--output", required=True, help="output plan.json")
    parser.add_argument("--names", help="JSON file mapping room id / index to name")
    parser.add_argument("--preview", help="write a preview SVG with room numbers")
    args = parser.parse_args(argv)

    names = {}
    if args.names:
        with open(args.names, encoding="utf-8") as fh:
            names = {str(k): v for k, v in json.load(fh).items()}

    plan = extract_plan(read_home_xml(args.model), names)
    with open(args.output, "w", encoding="utf-8") as fh:
        json.dump(plan, fh, ensure_ascii=False, separators=(",", ":"))
    if args.preview:
        with open(args.preview, "w", encoding="utf-8") as fh:
            fh.write(render_preview_svg(plan))

    unnamed = [str(r["index"]) for r in plan["rooms"] if not r["name"]]
    print(f"rooms={len(plan['rooms'])} walls={len(plan['walls'])} "
          f"openings={len(plan['openings'])} furniture={len(plan['furniture'])}")
    if unnamed:
        print(f"unnamed rooms (index): {', '.join(unnamed)}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
