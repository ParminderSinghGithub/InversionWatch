import { ArrowDown, CloudFog, Flame, Layers } from "lucide-react";
import type { CorridorsSnapshot } from "../types";
import { formatIST } from "../lib/risk";
import { Logo } from "./Logo";

interface HeroSectionProps {
  snapshot: CorridorsSnapshot | null;
  onExploreMap: () => void;
}

export function HeroSection({ snapshot, onExploreMap }: HeroSectionProps) {
  const firmsLive = snapshot?.firms_meta?.status === "live";

  return (
    <section
      aria-label="Introduction"
      className="relative flex h-dvh shrink-0 snap-start snap-always flex-col justify-between overflow-hidden bg-[#070B14] px-5 py-5 text-white sm:px-10 sm:py-7"
    >
      {/* Atmospheric fog-lamp radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-[480px] w-[780px] -translate-x-1/2 rounded-full bg-amber-500/12 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/4 h-[380px] w-[620px] rounded-full bg-sky-500/10 blur-[120px]"
      />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between">
        <Logo />
        <div className="flex items-center gap-3">
          {snapshot && (
            <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[12px] text-slate-300 backdrop-blur sm:flex">
              <span
                className={`h-2 w-2 rounded-full ${firmsLive ? "bg-emerald-400" : "bg-amber-400"}`}
              />
              <span>{firmsLive ? "Live satellite & weather" : "Cached snapshot"}</span>
              <span className="text-white/25">&middot;</span>
              <span className="font-medium text-white tabular-nums">
                {formatIST(snapshot.generated_at)} IST
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onExploreMap}
            className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            Open Live Map
          </button>
        </div>
      </header>

      {/* Center Hero */}
      <div className="relative z-10 mx-auto my-auto flex w-full max-w-5xl flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3.5 py-1 text-[12px] font-medium text-amber-300">
          North India Winter Highway Safety
        </div>

        <h1 className="mt-4 max-w-3xl font-display text-[38px] font-bold leading-[1.06] tracking-tight text-white sm:text-[56px]">
          See the fog before it{" "}
          <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
            blinds the highway.
          </span>
        </h1>

        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-300 sm:text-[17px]">
          Winter pileups happen when warm air traps smoke and wet mist right at road level.
          Check visibility, fog traps, and driving advice across 7 major North India routes — up to 6 hours ahead.
        </p>

        {/* 3 Tactile 3D-feel How It Works cards */}
        <div className="mt-7 grid w-full grid-cols-1 gap-3.5 text-left sm:mt-9 sm:grid-cols-3 sm:gap-5">
          <div className="rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-5 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
              <Layers className="h-5 w-5" />
            </div>
            <h2 className="mt-3.5 text-[15px] font-semibold text-white">1. Warm Air Lid</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
              Spots when warmer air overhead acts like a lid, locking cold mist and exhaust onto the road.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-5 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-400/15 text-orange-300 ring-1 ring-orange-400/30">
              <Flame className="h-5 w-5" />
            </div>
            <h2 className="mt-3.5 text-[15px] font-semibold text-white">2. Upwind Smoke Radar</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
              Watches NASA satellite fire hotspots and wind direction to catch smoke drifting onto highways.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-5 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
              <CloudFog className="h-5 w-5" />
            </div>
            <h2 className="mt-3.5 text-[15px] font-semibold text-white">3. 6-Hour Route Warning</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
              Checks start, mid, and end stretches of every highway plus your exact GPS spot before you drive.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExploreMap}
          className="mt-7 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 px-6 py-3.5 text-[14px] font-bold text-slate-950 shadow-[0_12px_30px_-6px_rgba(245,158,11,0.5)] transition hover:brightness-110 active:translate-y-px sm:mt-9"
        >
          <span>Explore Live Highway Map</span>
          <ArrowDown className="h-4 w-4 animate-bounce" />
        </button>
      </div>

      {/* Bottom subtle hint */}
      <footer className="relative z-10 text-center text-[12px] text-slate-500">
        Scroll down for the interactive North India highway map
      </footer>
    </section>
  );
}
