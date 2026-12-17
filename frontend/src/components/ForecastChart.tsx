import type { ForecastPoint } from "../types";

interface ForecastChartProps {
  points: ForecastPoint[];
}

export function ForecastChart({ points }: ForecastChartProps) {
  if (!points || points.length < 2) return null;

  const w = 320;
  const h = 76;
  const padX = 12;
  const padY = 10;

  const invVals = points.map((p) => p.inversion_delta_c);
  const visVals = points.map((p) => p.visibility_m / 1000);

  const minInv = Math.min(-1, ...invVals);
  const maxInv = Math.max(4, ...invVals);
  const maxVis = Math.max(6, ...visVals);

  const xAt = (i: number) =>
    padX + (i / (points.length - 1)) * (w - padX * 2);

  const invPath = points
    .map((p, i) => {
      const norm = (p.inversion_delta_c - minInv) / (maxInv - minInv || 1);
      const y = h - padY - norm * (h - padY * 2);
      return `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  const visPath = points
    .map((p, i) => {
      const norm = (p.visibility_m / 1000) / (maxVis || 1);
      const y = h - padY - norm * (h - padY * 2);
      return `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 p-3 backdrop-blur">
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold uppercase tracking-wider text-slate-300">
          Next 6h Trajectory
        </span>
        <div className="flex items-center gap-3 text-[10px]">
          <span className="flex items-center gap-1 text-amber-300">
            <span className="h-1.5 w-3 rounded-full bg-amber-400" />
            Inversion (ΔT)
          </span>
          <span className="flex items-center gap-1 text-sky-300">
            <span className="h-1.5 w-3 rounded-full bg-sky-400" />
            Visibility (km)
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full overflow-visible">
        <path
          d={visPath}
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2"
          strokeDasharray="4 3"
          strokeLinecap="round"
        />
        <path
          d={invPath}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {points.map((p, i) => {
          const norm = (p.inversion_delta_c - minInv) / (maxInv - minInv || 1);
          const y = h - padY - norm * (h - padY * 2);
          return (
            <circle
              key={p.time_utc}
              cx={xAt(i)}
              cy={y}
              r="3"
              fill="#f59e0b"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>

      <div className="mt-1 flex justify-between text-[10px] font-mono text-slate-400">
        {points.map((p) => (
          <div key={p.time_utc} className="text-center">
            <div>{p.time_utc.slice(11, 16)}</div>
            <div className="text-amber-300">
              {p.inversion_delta_c >= 0 ? "+" : ""}
              {p.inversion_delta_c}°
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
