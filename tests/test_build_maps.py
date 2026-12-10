import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from build_maps import CITIES, douglas_peucker, polygon_area, polygon_centroid_of, ring_area  # noqa: E402


def square(size: float, lng: float = 113.0, lat: float = 23.0):
    return [[lng, lat], [lng + size, lat], [lng + size, lat + size], [lng, lat + size], [lng, lat]]


class GeometryMathTests(unittest.TestCase):
    def test_ring_area_matches_flat_approximation(self):
        # ~0.1 degree square near 23N: 0.1 * 111 km x 0.1 * 111 * cos(23) km
        area_km2 = abs(ring_area(square(0.1))) / 1_000_000
        expected = (0.1 * 111.32) * (0.1 * 111.32 * 0.9205)
        self.assertAlmostEqual(area_km2 / expected, 1.0, delta=0.02)

    def test_polygon_area_subtracts_holes(self):
        outer = square(0.1)
        hole = [[113.02, 23.02], [113.08, 23.02], [113.08, 23.08], [113.02, 23.08], [113.02, 23.02]]
        with_hole = polygon_area([outer, hole])
        without_hole = polygon_area([outer])
        self.assertGreater(without_hole, with_hole)
        self.assertAlmostEqual(with_hole / without_hole, 1 - 0.36, delta=0.03)

    def test_centroid_is_inside_the_square(self):
        lng, lat = polygon_centroid_of([[square(0.1)]])
        self.assertAlmostEqual(lng, 113.05, delta=0.005)
        self.assertAlmostEqual(lat, 23.05, delta=0.005)

    def test_simplification_keeps_endpoints_and_drops_collinear_points(self):
        line = [[113.0, 23.0], [113.0, 23.05], [113.0, 23.1], [113.0, 23.15]]
        reduced = douglas_peucker(line, 0.01)
        self.assertEqual(reduced[0], line[0])
        self.assertEqual(reduced[-1], line[-1])
        self.assertLess(len(reduced), len(line))


class PublishedPayloadTests(unittest.TestCase):
    """The published boundary payload must stay consistent with the site's city list."""

    maps = ROOT / "public" / "maps"

    def test_geojson_names_and_codes_match_city_list(self):
        payload = json.loads((self.maps / "gba-nine-cities.geojson").read_text(encoding="utf-8"))
        names = [feature["properties"]["name"] for feature in payload["features"]]
        self.assertEqual(sorted(names), sorted(CITIES))
        for feature in payload["features"]:
            properties = feature["properties"]
            self.assertEqual(properties["adcode"], CITIES[properties["name"]][0])
            self.assertEqual(feature["geometry"]["type"], "MultiPolygon")

    def test_geometry_areas_within_published_tolerance(self):
        payload = json.loads((self.maps / "city_geometry.json").read_text(encoding="utf-8"))
        self.assertEqual(payload["cityCount"], 9)
        for check in payload["checks"]:
            self.assertLessEqual(abs(check["deviation"]), 10, f"{check['city']} area deviation too large")
            self.assertEqual(check["centroid"][0] > 111 and check["centroid"][0] < 116, True)
            self.assertEqual(check["centroid"][1] > 21 and check["centroid"][1] < 24.5, True)

    def test_source_provenance_is_recorded(self):
        payload = json.loads((self.maps / "sources.json").read_text(encoding="utf-8"))
        for key in ("provider", "obtainedVia", "crs", "license"):
            self.assertTrue(payload[key], f"missing {key}")
        self.assertIn("4490", payload["crs"])


if __name__ == "__main__":
    unittest.main()
