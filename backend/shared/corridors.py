"""North India highway corridors with multi-waypoint road geometry and bounding box."""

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
    waypoints: Tuple[Tuple[float, float], ...]
    midpoint: Tuple[float, float]

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "highway": self.highway,
            "start_label": self.start_label,
            "end_label": self.end_label,
            "length_km": self.length_km,
            "coordinates": [[lon, lat] for lat, lon in self.waypoints],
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
        midpoint=(27.8500, 77.6900),
        waypoints=(
            (28.5355, 77.3910),  # Noida / Greater Noida Zero Point
            (28.4310, 77.5150),  # Pari Chowk / Dankaur
            (28.2750, 77.5620),  # Jewar
            (28.0550, 77.6280),  # Tappal / Bajna
            (27.8500, 77.6900),  # Mant / Vrindavan
            (27.6120, 77.7450),  # Mathura / Baldeo
            (27.4100, 77.8400),  # Sadabad / Khandauli
            (27.2350, 77.9650),  # Etmadpur
            (27.1767, 78.0081),  # Agra
        ),
    ),
    Corridor(
        id="ludhiana-chandigarh",
        name="Ludhiana–Chandigarh",
        highway="NH-5",
        start_label="Ludhiana",
        end_label="Chandigarh",
        length_km=98,
        midpoint=(30.7850, 76.3300),
        waypoints=(
            (30.9010, 75.8573),  # Ludhiana
            (30.8620, 75.9950),  # Sahnewal / Kohara
            (30.8310, 76.1450),  # Samrala
            (30.8020, 76.2980),  # Khamanon
            (30.7850, 76.4250),  # Morinda
            (30.7610, 76.5650),  # Gharuan / Kharar
            (30.7420, 76.6850),  # Mohali
            (30.7333, 76.7794),  # Chandigarh
        ),
    ),
    Corridor(
        id="delhi-meerut",
        name="Delhi–Meerut",
        highway="NE-3",
        start_label="Delhi",
        end_label="Meerut",
        length_km=82,
        midpoint=(28.7500, 77.4900),
        waypoints=(
            (28.6139, 77.2780),  # Sarai Kale Khan / Akshardham
            (28.6450, 77.3650),  # Indirapuram
            (28.6780, 77.4620),  # Dasna
            (28.7520, 77.5280),  # Bhojpur
            (28.8420, 77.5890),  # Modinagar / Partapur
            (28.9280, 77.6520),  # Kashi Toll
            (28.9845, 77.7064),  # Meerut
        ),
    ),
    Corridor(
        id="delhi-chandigarh",
        name="Delhi–Chandigarh",
        highway="NH-44",
        start_label="Delhi",
        end_label="Chandigarh",
        length_km=245,
        midpoint=(29.6857, 76.9905),
        waypoints=(
            (28.7520, 77.1450),  # Singhu Border
            (28.9931, 77.0151),  # Sonipat / Murthal
            (29.3909, 76.9635),  # Panipat
            (29.6857, 76.9905),  # Karnal
            (29.9695, 76.8783),  # Kurukshetra / Pipli
            (30.3752, 76.7821),  # Ambala
            (30.5850, 76.8250),  # Zirakpur
            (30.7333, 76.7794),  # Chandigarh
        ),
    ),
    Corridor(
        id="agra-lucknow",
        name="Agra–Lucknow",
        highway="Agra–Lko Expy",
        start_label="Agra",
        end_label="Lucknow",
        length_km=302,
        midpoint=(26.9500, 79.4500),
        waypoints=(
            (27.1767, 78.0450),  # Agra Ring Road
            (27.1450, 78.4100),  # Firozabad / Shikohabad
            (27.0420, 78.8950),  # Saifai / Karhal
            (26.9650, 79.3550),  # Kannauj / Tirwa
            (26.8950, 79.8850),  # Bilhaur / Bangarmau
            (26.8620, 80.4450),  # Unnao / Hasanganj
            (26.8467, 80.8750),  # Lucknow
        ),
    ),
    Corridor(
        id="delhi-jaipur",
        name="Delhi–Jaipur",
        highway="NH-48",
        start_label="Delhi",
        end_label="Jaipur",
        length_km=270,
        midpoint=(27.9800, 76.3800),
        waypoints=(
            (28.5150, 77.0850),  # Dhaula Kuan / Gurugram
            (28.3520, 76.9350),  # Manesar
            (28.1850, 76.7950),  # Dharuhera / Bawal
            (27.9880, 76.3950),  # Neemrana / Behror
            (27.7020, 76.1950),  # Kotputli
            (27.3920, 75.9750),  # Shahpura
            (26.9124, 75.7873),  # Jaipur
        ),
    ),
    Corridor(
        id="amritsar-jalandhar",
        name="Amritsar–Jalandhar",
        highway="NH-3",
        start_label="Amritsar",
        end_label="Jalandhar",
        length_km=81,
        midpoint=(31.4800, 75.2300),
        waypoints=(
            (31.6340, 74.8723),  # Amritsar
            (31.5920, 75.0150),  # Jandiala Guru
            (31.5250, 75.1580),  # Beas
            (31.4480, 75.3120),  # Kartarpur
            (31.3260, 75.5762),  # Jalandhar
        ),
    ),
)

CORRIDOR_MAP = {c.id: c for c in CORRIDORS}
