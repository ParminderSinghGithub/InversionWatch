export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_0_8px_rgba(245,158,11,0.35)]"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          fill="#0B1222"
          stroke="#1E293B"
          strokeWidth="1.5"
        />
        {/* Warm capping inversion layer */}
        <path
          d="M7 13C11.5 10 15.5 15 20 12C23.5 9.8 26.5 11.5 29 13"
          stroke="#F59E0B"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Trapped fog / highway horizon */}
        <path
          d="M7 20H29"
          stroke="#38BDF8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="3 3"
        />
        <path
          d="M9 25.5H27"
          stroke="#64748B"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Thermal hotspot pulse */}
        <circle cx="26" cy="11" r="2.5" fill="#EF4444" />
      </svg>
      <div>
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-bold tracking-tight text-white">
            InversionWatch
          </span>
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            North India
          </span>
        </div>
        <p className="text-[11px] text-slate-400">
          Super-Fog &amp; Thermal Inversion Radar
        </p>
      </div>
    </div>
  );
}
