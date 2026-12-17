"""Preset North India highway corridors and regional bounding box."""

from dataclasses import dataclass
from typing import Tuple


# North India bounding box: covers Punjab (Amritsar) through Delhi-NCR to Lucknow
# Format for NASA FIRMS API: west,south,east,north
NORTH_INDIA_BBOX = "74.0,26.4,81.2,32.0"


@dataclass(frozen=True)
class Corridor:
    id: str
    name: str
    highway: str
    start_label: str
    end_label: str
    length_km: int
    is_preset: bool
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
            "is_preset": self.is_preset,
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
        is_preset=True,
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
        is_preset=True,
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
        is_preset=True,
        start=(28.6139, 77.2090),
        midpoint=(28.7500, 77.4900),
        end=(28.9845, 77.7064),
    ),
    Corridor(
        id="delhi-chandigarh",
        name="Delhi–Chandigarh",
        highway="NH-44 (Panipat–Karnal–Ambala)",
        start_label="Delhi",
        end_label="Chandigarh",
        length_km=245,
        is_preset=False,
        start=(28.7041, 77.1025),
        midpoint=(29.6857, 76.9905),
        end=(30.7333, 76.7794),
    ),
    Corridor(
        id="agra-lucknow",
        name="Agra–Lucknow",
        highway="Agra–Lucknow Expressway",
        start_label="Agra",
        end_label="Lucknow",
        length_km=302,
        is_preset=False,
        start=(27.1767, 78.0081),
        midpoint=(26.9500, 79.4500),
        end=(26.8467, 80.9462),
    ),
    Corridor(
        id="delhi-jaipur",
        name="Delhi–Jaipur",
        highway="NH-48 (Gurugram–Neemrana)",
        start_label="Delhi",
        end_label="Jaipur",
        length_km=270,
        is_preset=False,
        start=(28.4595, 77.0266),
        midpoint=(27.9800, 76.3800),
        end=(26.9124, 75.7873),
    ),
    Corridor(
        id="amritsar-jalandhar",
        name="Amritsar–Jalandhar",
        highway="NH-3 (Punjab Fog Belt)",
        start_label="Amritsar",
        end_label="Jalandhar",
        length_km=81,
        is_preset=False,
        start=(31.6340, 74.8723),
        midpoint=(31.4800, 75.2300),
        end=(31.3260, 75.5762),
    ),
)

CORRIDOR_MAP = {c.id: c for c in CORRIDORS}
