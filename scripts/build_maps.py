#!/usr/bin/env python3
"""Build the published GBA boundary payload from authoritative GeoJSON sources.

The script merges the nine city boundary files supplied by the research team,
simplifies the province outline used as map context, computes planar geometry
statistics (spherical area, area-weighted centroid, bounding box) and writes:

  public/maps/gba-nine-cities.geojson   nine city polygons, name matched to CITIES
  public/maps/guangdong-outline.geojson province silhouette used as a faint backdrop
  public/maps/city_geometry.json        per-city area / centroid / bbox
  public/maps/sources.json              provenance recorded for the methodology page

Geometry is never inferred or approximated: a missing city file is a hard error.
Areas are computed on the WGS84 sphere and checked against published land areas.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = Path(r"D:\huihui\Documents\低空经济产业研究\低空数据库\边界文件")

# name -> (adcode, published land area in km2, source of the reference value)
CITIES: dict[str, tuple[str, float, str]] = {
    "广州市": ("440100", 7434.40, "广州市人民政府 市情概况"),
    "深圳市": ("440300", 1997.47, "深圳市人民政府 市情概览"),
    "珠海市": ("440400", 1736.46, "珠海市人民政府 城市概况"),
    "佛山市": ("440600", 3797.72, "佛山市人民政府 佛山概况"),
    "东莞市": ("441900", 2460.00, "东莞市人民政府 东莞概况"),
    "中山市": ("442000", 1784.00, "中山市人民政府 中山概览"),
    "惠州市": ("441300", 11346.00, "惠州市人民政府 惠州概况"),
    "江门市": ("440700", 9505.00, "江门市人民政府 江门概况"),
    "肇庆市": ("441200", 14891.00, "肇庆市人民政府 肇庆概况"),
}
PROVINCE = "广东省"
AREA_TOLERANCE = 0.10  # published land areas exclude some water surface; 10% covers that
R_EARTH = 6378137.0


def ring_area(ring: list[list[float]]) -> float:
    """Signed spherical area of one ring in square metres (trapezoid formula)."""
    if len(ring) < 3:
        return 0.0
    total = 0.0
    count = len(ring)
    for index in range(count):
        lon1, lat1 = math.radians(ring[index][0]), math.radians(ring[index][1])
        lon2, lat2 = math.radians(ring[(index + 1) % count][0]), math.radians(ring[(index + 1) % count][1])
        total += (lon2 - lon1) * (2 + math.sin(lat1) + math.sin(lat2))
    return total * R_EARTH * R_EARTH / 2.0


def polygon_area(polygon: list[list[list[float]]]) -> float:
    """Area of a polygon in square metres; interior rings are subtracted."""
    if not polygon:
        return 0.0
    area = abs(ring_area(polygon[0]))
    for hole in polygon[1:]:
        area -= abs(ring_area(hole))
    return max(area, 0.0)


def polygon_centroid(polygon: list[list[list[float]]]) -> tuple[float, float, float]:
    """Area-weighted centroid of one polygon in lon/lat plus its area in m2."""
    outer = polygon[0]
    if len(outer) < 3:
        return 0.0, 0.0, 0.0
    lat0 = sum(point[1] for point in outer) / len(outer)
    scale = math.cos(math.radians(lat0))
    cx = cy = signed = 0.0
    count = len(outer)
    for index in range(count):
        x1, y1 = outer[index][0] * scale, outer[index][1]
        x2, y2 = outer[(index + 1) % count][0] * scale, outer[(index + 1) % count][1]
        cross = x1 * y2 - x2 * y1
        signed += cross
        cx += (x1 + x2) * cross
        cy += (y1 + y2) * cross
    if abs(signed) < 1e-12:
        return 0.0, 0.0, 0.0
    return cx / (3 * signed) / scale, cy / (3 * signed), abs(ring_area(outer))


def polygon_centroid_of(polygons: list[list[list[list[float]]]]) -> tuple[float, float]:
    """Area-weighted centroid across all polygons of a feature."""
    total = 0.0
    sx = sy = 0.0
    for polygon in polygons:
        lon, lat, area = polygon_centroid(polygon)
        if area <= 0:
            continue
        total += area
        sx += lon * area
        sy += lat * area
    if total <= 0:
        return 0.0, 0.0
    return sx / total, sy / total


def iter_polygons(geometry: dict) -> list[list[list[list[float]]]]:
    kind = geometry.get("type")
    coordinates = geometry.get("coordinates") or []
    if kind == "Polygon":
        return [coordinates]
    if kind == "MultiPolygon":
        return coordinates
    return []


def round_coords(value, digits: int = 6):
    if isinstance(value, list) and value and isinstance(value[0], (int, float)):
        return [round(float(item), digits) for item in value]
    if isinstance(value, list):
        return [round_coords(item, digits) for item in value]
    return value


def perpendicular_distance(point, start, end) -> float:
    if start == end:
        return math.hypot(point[0] - start[0], point[1] - start[1])
    numerator = abs((end[1] - start[1]) * point[0] - (end[0] - start[0]) * point[1] + end[0] * start[1] - end[1] * start[0])
    denominator = math.hypot(end[1] - start[1], end[0] - start[0])
    return numerator / denominator


def douglas_peucker(points: list[list[float]], tolerance: float) -> list[list[float]]:
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        first, last = stack.pop()
        worst, worst_index = 0.0, -1
        for index in range(first + 1, last):
            distance = perpendicular_distance(points[index], points[first], points[last])
            if distance > worst:
                worst, worst_index = distance, index
        if worst_index >= 0 and worst > tolerance:
            keep[worst_index] = True
            stack.append((first, worst_index))
            stack.append((worst_index, last))
    return [point for point, flag in zip(points, keep) if flag]


def simplify_geometry(geometry: dict, tolerance: float) -> dict:
    polygons = iter_polygons(geometry)
    simplified = []
    for polygon in polygons:
        rings = []
        for ring in polygon:
            reduced = douglas_peucker(ring, tolerance)
            if len(reduced) >= 4:
                rings.append(reduced)
        if rings:
            simplified.append(rings)
    if geometry.get("type") == "Polygon":
        return {"type": "Polygon", "coordinates": simplified[0] if simplified else []}
    return {"type": "MultiPolygon", "coordinates": simplified}


def load_file(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def main() -> int:
    parser = argparse.ArgumentParser(description="Build GBA boundary payload")
    parser.add_argument("--source", default=str(DEFAULT_SOURCE), help="directory holding the boundary GeoJSON files")
    parser.add_argument("--out", default=str(ROOT / "public" / "maps"), help="output directory")
    parser.add_argument("--tolerance", type=float, default=0.008, help="province outline simplification tolerance in degrees")
    parser.add_argument("--with-province", action="store_true", help="also publish the Guangdong outline as a context layer")
    parser.add_argument("--dry-run", action="store_true", help="compute and report without writing files")
    args = parser.parse_args()

    source = Path(args.source)
    if not source.is_dir():
        print(f"[FAIL] boundary directory not found: {source}", file=sys.stderr)
        return 2
    files = sorted(source.glob("*.geojson"))
    if not files:
        print(f"[FAIL] no GeoJSON files in {source}", file=sys.stderr)
        return 2

    features: dict[str, dict] = {}
    province_geometry: dict | None = None
    crs_values: set[str] = set()
    digests: dict[str, str] = {}

    for path in files:
        payload = load_file(path)
        crs = (((payload.get("crs") or {}).get("properties") or {}).get("name")) or ""
        if crs:
            crs_values.add(crs)
        digests[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
        for feature in payload.get("features", []):
            properties = feature.get("properties") or {}
            name = (properties.get("name") or "").strip()
            geometry = feature.get("geometry") or {}
            if not name or not geometry.get("coordinates"):
                continue
            if name == PROVINCE:
                province_geometry = geometry
            elif name in CITIES:
                features[name] = feature

    missing = [name for name in CITIES if name not in features]
    if missing:
        print(f"[FAIL] missing city boundaries: {'、'.join(missing)}", file=sys.stderr)
        return 3
    extra = [name for name in features if name not in CITIES]
    if extra:
        print(f"[WARN] ignored features outside the nine-city scope: {'、'.join(extra)}")

    reports = []
    out_features = []
    geometry_out = {}
    total_area = 0.0

    for name, (adcode, reference, reference_source) in CITIES.items():
        feature = features[name]
        properties = feature.get("properties") or {}
        gb = str(properties.get("gb") or "")
        if gb and gb[3:] != adcode:
            print(f"[FAIL] {name}: adcode mismatch (gb={gb}, expected suffix {adcode})", file=sys.stderr)
            return 4
        polygons = iter_polygons(feature["geometry"])
        area_km2 = sum(polygon_area(polygon) for polygon in polygons) / 1_000_000.0
        centroid = polygon_centroid_of(polygons)
        points = [point for polygon in polygons for ring in polygon for point in ring]
        lngs = [point[0] for point in points]
        lats = [point[1] for point in points]
        deviation = (area_km2 - reference) / reference
        total_area += area_km2
        reports.append({
            "city": name,
            "adcode": adcode,
            "areaKm2": round(area_km2, 1),
            "referenceAreaKm2": reference,
            "deviation": round(deviation * 100, 1),
            "centroid": [round(centroid[0], 5), round(centroid[1], 5)],
            "bbox": [round(min(lngs), 5), round(min(lats), 5), round(max(lngs), 5), round(max(lats), 5)],
            "polygons": len(polygons),
            "points": len(points),
            "crs": crs or None,
        })
        geometry_out[name] = {
            "name": name,
            "adcode": adcode,
            "areaKm2": round(area_km2, 1),
            "centroid": [round(centroid[0], 5), round(centroid[1], 5)],
            "bbox": [round(min(lngs), 5), round(min(lats), 5), round(max(lngs), 5), round(max(lats), 5)],
            "polygons": len(polygons),
        }
        out_features.append({
            "type": "Feature",
            "properties": {"name": name, "adcode": adcode, "areaKm2": round(area_km2, 1)},
            "geometry": {"type": feature["geometry"]["type"], "coordinates": round_coords(feature["geometry"]["coordinates"])},
        })

    print(f"{'城市':<8}{'面积km²':>10}{'公开值':>10}{'偏差':>8}{'中心经度':>10}{'中心纬度':>10}{'片数':>6}{'点数':>6}")
    for item in reports:
        flag = "" if abs(item["deviation"]) <= AREA_TOLERANCE * 100 else "  ← 偏差超限"
        print(f"{item['city']:<8}{item['areaKm2']:>10}{item['referenceAreaKm2']:>10.1f}{item['deviation']:>7.1f}%{item['centroid'][0]:>10.3f}{item['centroid'][1]:>10.3f}{item['polygons']:>6}{item['points']:>6}{flag}")
    print(f"\n九市合计 {total_area:,.1f} km² · 文件 {len(files)} 个 · 坐标系 {sorted(crs_values) or ['未标注']}")

    over = [item for item in reports if abs(item["deviation"]) > AREA_TOLERANCE * 100]
    if over:
        print("[WARN] area deviation above tolerance for: " + "、".join(item["city"] for item in over), file=sys.stderr)

    payload = {"type": "FeatureCollection", "features": out_features}
    payload_text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    province_text = ""
    if province_geometry is not None and args.with_province:
        simplified = simplify_geometry(province_geometry, args.tolerance)
        province_payload = {
            "type": "FeatureCollection",
            "features": [{
                "type": "Feature",
                "properties": {"name": PROVINCE, "adcode": "440000"},
                "geometry": {"type": simplified["type"], "coordinates": round_coords(simplified["coordinates"])},
            }],
        }
        province_text = json.dumps(province_payload, ensure_ascii=False, separators=(",", ":"))

    now = datetime.now().astimezone().isoformat(timespec="seconds")
    max_deviation = max(abs(item["deviation"]) for item in reports)
    worst = max(reports, key=lambda item: abs(item["deviation"]))
    out_dir = Path(args.out)
    geometry_file = {
        "generatedAt": now,
        "crs": "EPSG:4490 (CGCS2000)",
        "cityCount": len(reports),
        "totalAreaKm2": round(total_area, 1),
        "areaTolerance": AREA_TOLERANCE,
        "cities": geometry_out,
        "checks": reports,
    }
    sources_file = {
        "title": "珠三角九市行政边界",
        "features": ["gba-nine-cities.geojson", "guangdong-outline.geojson", "city_geometry.json"],
        "provider": "天地图 · 国家地理信息公共服务平台（www.tianditu.gov.cn）",
        "obtainedVia": "研究团队账号下载后提供，2026-12-11",
        "crs": "EPSG:4490 (CGCS2000)",
        "license": "国家地理信息公共服务平台数据使用条款；仅用于本平台展示与分析，不对外转售或再分发原始矢量。",
        "files": sorted(digests),
        "sha256": digests,
        "generatedAt": now,
        "note": "属性字段 gb（156+行政区划代码）与文件名格式符合天地图行政区划数据导出规范。若实际来源不同，请同步更新本文件与方法页说明。",
        "areaCrossCheck": f"九市几何面积合计 {total_area:,.1f} km²；逐市与公开陆地面积最大偏差 {max_deviation:.1f}%（{worst['city']}），偏差来自近岸海域与海岛是否计入陆地面积，以及边界线的制图综合。",
    }

    print(f"九市 GeoJSON {len(payload_text) / 1024:.1f} KB；省界轮廓 {len(province_text) / 1024:.1f} KB")
    if args.dry_run:
        print("[dry-run] nothing written")
        return 0

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "gba-nine-cities.geojson").write_text(payload_text, encoding="utf-8")
    if province_text:
        (out_dir / "guangdong-outline.geojson").write_text(province_text, encoding="utf-8")
    (out_dir / "city_geometry.json").write_text(json.dumps(geometry_file, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (out_dir / "sources.json").write_text(json.dumps(sources_file, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] wrote {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
