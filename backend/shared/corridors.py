"""Preset North India highway corridors and regional bounding box."""

from dataclasses import dataclass
from typing import Tuple


# North India bounding box: covers Punjab, Haryana, Delhi-NCR, and Western UP
# Format for NASA FIRMS API: west,south,east,north
NORTH_INDIA_BBOX = "74.0,26.8,78.8,31.5"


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

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "highway": self.highway,
            "start_label": self.start_label,
            "end_label": self.end_label,
            "length_km": self.length_km,
            "coordinates": [
                [self.start[1], self.start[0]],
                [self.midpoint[1], self.midpoint[0]],
                [self.end[1], self.end[0]],
            ],
            "midpoint": {"lat": self.midpoint[0], "lon": self.midpoint[1]},
        }


CORRIDORS: Tuple[Corridor, ...] = (
    Corridor(
        id="delhi-agra",
        name="Delhi–Agra",
        highway="Yamuna Expressway",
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
        highway="NH-5 / NH-44",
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
        highway="Delhi–Meerut Expressway (NE-3)",
        start_label="Delhi (Sarai Kale Khan)",
        end_label="Meerut",
        length_km=82,
        start=(28.6139, 77.2090),
        midpoint=(28.7500, 77.4900),
        end=(28.9845, 77.7064),
    ),
)

CORRIDOR_MAP = {c.id: c for c in CORRIDORS}
