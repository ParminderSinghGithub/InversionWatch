"""North India highway corridors with OSRM road-snapped geometry and 3-zone segments."""

from dataclasses import dataclass
import json
import os
from typing import Dict, List, Tuple

NORTH_INDIA_BBOX = "74.0,26.4,81.2,32.0"

_ROUTES_PATH = os.path.join(os.path.dirname(__file__), "highway_routes.json")
try:
    with open(_ROUTES_PATH, "r", encoding="utf-8") as _f:
        _ROAD_GEOMS: Dict[str, List[List[float]]] = json.load(_f)
except FileNotFoundError:
    _ROAD_GEOMS = {}


@dataclass(frozen=True)
class Corridor:
    id: str
    name: str
    highway: str
    start_label: str
    end_label: str
    length_km: int
    start: Tuple[float, float]
    midpoint: Tuple[float, float]
    end: Tuple[float, float]

    def segments(self) -> Tuple[Tuple[str, str, Tuple[float, float]], ...]:
        return (
            ("Start", self.start_label, self.start),
            ("Mid", "Mid-corridor", self.midpoint),
            ("End", self.end_label, self.end),
        )

    def to_dict(self) -> dict:
        coords = _ROAD_GEOMS.get(self.id) or [
            [self.start[1], self.start[0]],
            [self.midpoint[1], self.midpoint[0]],
            [self.end[1], self.end[0]],
        ]
        return {
            "id": self.id,
            "name": self.name,
            "highway": self.highway,
            "start_label": self.start_label,
            "end_label": self.end_label,
            "length_km": self.length_km,
            "coordinates": coords,
            "midpoint": {"lat": self.midpoint[0], "lon": self.midpoint[1]},
        }


CORRIDORS: Tuple[Corridor, ...] = (
    Corridor(
        id="delhi-agra",
        name="Delhi–Agra",
        highway="Yamuna Expy",
        start_label="Greater Noida",
        end_label="Agra",
        length_km=165,
        start=(28.5355, 77.3910),
        midpoint=(27.8500, 77.6900),
        end=(27.1767, 78.0081),
    ),
    Corridor(
        id="ludhiana-chandigarh",
        name="Ludhiana–Chandigarh",
        highway="NH-5",
        start_label="Ludhiana",
        end_label="Chandigarh",
        length_km=98,
        start=(30.9010, 75.8573),
        midpoint=(30.7850, 76.3300),
        end=(30.7333, 76.7794),
    ),
    Corridor(
        id="delhi-meerut",
        name="Delhi–Meerut",
        highway="NE-3",
        start_label="Delhi",
        end_label="Meerut",
        length_km=82,
        start=(28.6139, 77.2780),
        midpoint=(28.7520, 77.5280),
        end=(28.9845, 77.7064),
    ),
    Corridor(
        id="delhi-chandigarh",
        name="Delhi–Chandigarh",
        highway="NH-44",
        start_label="Delhi",
        end_label="Chandigarh",
        length_km=245,
        start=(28.7520, 77.1450),
        midpoint=(29.6857, 76.9905),
        end=(30.7333, 76.7794),
    ),
    Corridor(
        id="agra-lucknow",
        name="Agra–Lucknow",
        highway="Agra–Lko Expy",
        start_label="Agra",
        end_label="Lucknow",
        length_km=302,
        start=(27.1767, 78.0450),
        midpoint=(26.9650, 79.3550),
        end=(26.8467, 80.8750),
    ),
    Corridor(
        id="delhi-jaipur",
        name="Delhi–Jaipur",
        highway="NH-48",
        start_label="Delhi",
        end_label="Jaipur",
        length_km=270,
        start=(28.5150, 77.0850),
        midpoint=(27.9880, 76.3950),
        end=(26.9124, 75.7873),
    ),
    Corridor(
        id="amritsar-jalandhar",
        name="Amritsar–Jalandhar",
        highway="NH-3",
        start_label="Amritsar",
        end_label="Jalandhar",
        length_km=81,
        start=(31.6340, 74.8723),
        midpoint=(31.4800, 75.2300),
        end=(31.3260, 75.5762),
    ),
)

CORRIDOR_MAP = {c.id: c for c in CORRIDORS}
