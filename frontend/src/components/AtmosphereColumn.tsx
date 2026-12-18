import { useMemo } from "react";
import { clamp, formatVisibility, seeded, signed } from "../lib/risk";
import { useEased } from "../lib/useEased";

export interface AirFrame {
  key: string;
  label: string;
  timeIso: string;
  deltaC: number;
  dewDepC: number;
  visibilityM: number;
  pm25: number;
  temp2mC?: number;
  temp80mC?: number;
}

interface AtmosphereColumnProps {
  frame: AirFrame;
  windSpeedMs: number;
  smokeScore: number;
  upwindHotspots: number;
}

const W = 400;
const H = 312;
const CAR_X = 66;
const LID_Y = 92;
const GROUND_Y = 236;

export function AtmosphereColumn({ frame, windSpeedMs, smokeScore, upwindHotspots }: AtmosphereColumnProps) {
  const vis = useEased(frame.visibilityM);
  const delta = useEased(frame.deltaC);
  const smoke = useEased(smokeScore);

  const fogOpacity = 0.08 + 0.82 * Math.pow(1 - clamp(vis / 4000, 0, 1), 0.6);
  const lidOpacity = 0.1 + 0.8 * clamp(delta / 4, 0, 1);
  const visEnd = CAR_X + clamp(vis / 5000, 0, 1) * (W - CAR_X - 16);
  const saturated = frame.dewDepC < 2;
  const hasLid = frame.deltaC > 0;

  const stars = useMemo(() => {
    const rnd = seeded(7);
    return Array.from({ length: 16 }, () => ({
      x: rnd() * W,
      y: 8 + rnd() * (LID_Y - 36),
      r: 0.5 + rnd() * 0.9,
      o: 0.25 + rnd() * 0.5,
    }));
  }, []);

  const particleCount = upwindHotspots > 0 ? Math.max(4, Math.round(clamp(smoke / 100, 0, 1) * 28)) : Math.round(clamp(smoke / 100, 0, 1) * 10);
  const drift = clamp(30 / (windSpeedMs + 0.5), 7, 42);
  const particles = useMemo(() => {
    const rnd = seeded(23);
    return Array.from({ length: 28 }, () => ({
      x: 70 + rnd() * (W - 80),
      y: 118 + rnd() * 108,
      r: 1.2 + rnd() * 2.4,
      o: 0.4 + rnd() * 0.45,
      delay: rnd(),
    }));
  }, []);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="block w-full rounded-xl"
      role="img"
      aria-label={`Air column: ${hasLid ? "warm air lid" : "no inversion"}, ${saturated ? "saturated" : "dry"} air, visibility ${formatVisibility(frame.visibilityM)}.`}
    >
      <defs>
        <linearGradient id="ac-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#08121A" />
          <stop offset="1" stopColor="#13273A" />
        </linearGradient>
        <linearGradient id="ac-lid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F3B63F" stopOpacity="0" />
          <stop offset="0.5" stopColor="#F3B63F" stopOpacity="1" />
          <stop offset="1" stopColor="#F3B63F" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ac-cold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1B3347" />
          <stop offset="1" stopColor="#10202E" />
        </linearGradient>
        <linearGradient id="ac-veil" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#DCE8F0" stopOpacity="0" />
          <stop offset="0.35" stopColor="#DCE8F0" stopOpacity="0.85" />
          <stop offset="1" stopColor="#DCE8F0" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="ac-beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F3B63F" stopOpacity="0.55" />
          <stop offset="1" stopColor="#F3B63F" stopOpacity="0" />
        </linearGradient>
        <filter id="ac-blur-s" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter id="ac-blur-l" x="-30%" y="-80%" width="160%" height="260%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
      </defs>

      {/* clear air above the lid */}
      <rect width={W} height={LID_Y + 20} fill="url(#ac-sky)" />
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={s.o} />
      ))}

      {/* cold trapped layer */}
      <rect y={LID_Y + 20} width={W} height={GROUND_Y - LID_Y - 20} fill="url(#ac-cold)" />

      {/* warm lid */}
      <g opacity={hasLid ? lidOpacity : 0.1}>
        <rect y={LID_Y - 22} width={W} height={60} fill="url(#ac-lid)" filter="url(#ac-blur-s)" />
        <rect y={LID_Y - 1} width={W} height={2.5} fill="#F3B63F" />
      </g>

      {/* fog */}
      <g opacity={fogOpacity}>
        <g className="fog-a">
          <ellipse cx="90" cy="150" rx="150" ry="30" fill="#DCE8F0" filter="url(#ac-blur-l)" />
          <ellipse cx="300" cy="190" rx="170" ry="34" fill="#DCE8F0" filter="url(#ac-blur-l)" />
        </g>
        <g className="fog-b">
          <ellipse cx="200" cy="128" rx="190" ry="24" fill="#E8F0F5" filter="url(#ac-blur-s)" opacity="0.8" />
          <ellipse cx="110" cy="214" rx="160" ry="26" fill="#E8F0F5" filter="url(#ac-blur-s)" opacity="0.9" />
          <ellipse cx="330" cy="120" rx="120" ry="20" fill="#DCE8F0" filter="url(#ac-blur-s)" opacity="0.7" />
        </g>
      </g>

      {/* smoke from upwind fires */}
      <g>
        {particles.slice(0, particleCount).map((p, i) => (
          <circle
            key={i}
            className="smoke"
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill="#C98B55"
            opacity={p.o}
            style={{ animationDuration: `${drift}s`, animationDelay: `${-p.delay * drift}s` }}
          />
        ))}
      </g>

      {/* ground and road */}
      <rect y={GROUND_Y} width={W} height={H - GROUND_Y} fill="#0A131B" />
      <rect y={GROUND_Y + 6} width={W} height="30" fill="#1C2A36" />
      <line x1="0" x2={W} y1={GROUND_Y + 21} y2={GROUND_Y + 21} stroke="#5B6B78" strokeWidth="1.5" strokeDasharray="10 10" />

      {/* headlight beam to the edge of visibility */}
      <polygon
        points={`${CAR_X},${GROUND_Y + 19} ${visEnd},${GROUND_Y + 10} ${visEnd},${GROUND_Y + 32}`}
        fill="url(#ac-beam)"
      />
      <rect x="22" y={GROUND_Y + 12} width="44" height="18" rx="5" fill="#C6D2DA" />
      <rect x="30" y={GROUND_Y + 15} width="22" height="7" rx="2" fill="#0F1C26" opacity="0.65" />
      <circle cx={CAR_X - 2} cy={GROUND_Y + 17} r="2.4" fill="#FFE9B0" />
      <circle cx={CAR_X - 2} cy={GROUND_Y + 25} r="2.4" fill="#FFE9B0" />

      {/* everything beyond visibility disappears into the fog */}
      <rect
        x={visEnd - 22}
        y={GROUND_Y - 4}
        width={Math.max(0, W - visEnd + 22)}
        height={H - GROUND_Y + 4}
        fill="url(#ac-veil)"
        opacity={0.35 + fogOpacity * 0.65}
      />

      {/* visibility ruler */}
      <g stroke="#F3B63F" strokeWidth="2" strokeLinecap="round">
        <line x1={CAR_X} x2={visEnd} y1={H - 12} y2={H - 12} />
        <line x1={CAR_X} x2={CAR_X} y1={H - 17} y2={H - 7} />
        <line x1={visEnd} x2={visEnd} y1={H - 17} y2={H - 7} />
      </g>
      <text
        x={CAR_X}
        y={H - 20}
        fontSize="12"
        fontWeight="600"
        fill="#F3B63F"
        stroke="#0A131B"
        strokeWidth="3"
        paintOrder="stroke"
      >
        You can see {formatVisibility(frame.visibilityM)}
      </text>

      {/* height scale on the left */}
      <g fontSize="12" fill="#E9F0F4" stroke="#0F1C26" strokeWidth="3" paintOrder="stroke">
        <text x="10" y={LID_Y - 8} fontWeight="600">80 m{frame.temp80mC !== undefined ? `  ${frame.temp80mC}\u00b0C` : ""}</text>
        <text x="10" y={GROUND_Y - 8} fontWeight="600">2 m{frame.temp2mC !== undefined ? `  ${frame.temp2mC}\u00b0C` : ""}</text>
      </g>
      <g stroke="#E9F0F4" strokeOpacity="0.55" strokeWidth="1.2" fill="none">
        <path d={`M30 ${LID_Y + 4} V${GROUND_Y - 22}`} />
        <path d={`M26 ${LID_Y + 4} H34 M26 ${GROUND_Y - 22} H34`} />
      </g>
      <g transform={`translate(30 ${(LID_Y + GROUND_Y) / 2 - 12})`}>
        <rect x="-22" y="-10" width="44" height="22" rx="6" fill="#0F1C26" stroke="#F3B63F" strokeOpacity={hasLid ? 0.9 : 0.25} />
        <text textAnchor="middle" y="5" fontSize="12" fontWeight="700" fill={hasLid ? "#F3B63F" : "#9DB0BD"}>
          {signed(frame.deltaC)}&deg;
        </text>
      </g>

      {/* state labels on the right */}
      <g fontSize="12" fontWeight="600" textAnchor="end" stroke="#0F1C26" strokeWidth="3" paintOrder="stroke">
        <text x={W - 10} y="24" fill="#E9F0F4">
          {frame.deltaC >= 1.5 ? "Warm lid is trapping the air below" : hasLid ? "Weak lid: some trapping" : "No lid: air can mix upward"}
        </text>
        <text x={W - 10} y="40" fill="#9DB0BD" fontWeight="500">
          Wind {windSpeedMs} m/s{windSpeedMs < 2 ? ", nearly still" : ""}
        </text>
        <text x={W - 10} y={GROUND_Y - 8} fill={saturated ? "#9CC4DE" : "#9DB0BD"}>
          {saturated ? "Saturated" : "Drier air"}, T−Td {frame.dewDepC}&deg;C
        </text>
      </g>
    </svg>
  );
}
