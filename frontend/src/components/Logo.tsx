export function Logo() {
  return (
    <div className="flex items-center gap-3">
      <svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true" className="shrink-0">
        <rect width="40" height="40" rx="10" fill="#0E1A23" />
        <path d="M7 13H33" stroke="#F3B63F" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M7 19H27" stroke="#9CC4DE" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M11 24H33" stroke="#9CC4DE" strokeWidth="2.4" strokeLinecap="round" opacity=".5" />
        <path d="M7 31H33" stroke="#EAF0F3" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="5 4" />
      </svg>
      <div className="leading-none">
        <div className="font-display text-[25px] font-semibold tracking-[0.005em]">InversionWatch</div>
        <p className="mt-1 hidden text-[12px] text-fog-500 md:block">
          Super-fog early warning for North India highways
        </p>
      </div>
    </div>
  );
}
