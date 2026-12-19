import { ArrowDown, CloudFog, Flame, Layers, RefreshCw } from "lucide-react";
import type { CorridorsSnapshot } from "../types";
import { formatIST } from "../lib/risk";
import { Logo } from "./Logo";

interface HeroSectionProps {
  snapshot: CorridorsSnapshot | null;
  syncing: boolean;
  onSync: () => void;
  onExploreMap: () => void;
}

export function HeroSection({ snapshot, syncing, onSync, onExploreMap }: HeroSectionProps) {
  const firmsLive = snapshot?.firms_meta?.status === "live";

  return (
    <section
      aria-label="Introduction"
      className="relative flex h-dvh shrink-0 snap-start snap-always flex-col justify-between overflow-hidden bg-[#070B14] px-5 py-4 text-white sm:px-10 sm:py-5"
    >
      {/* Atmospheric fog-lamp radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 h-[440px] w-[760px] -translate-x-1/2 rounded-full bg-amber-500/12 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 right-1/4 h-[360px] w-[600px] rounded-full bg-sky-500/10 blur-[120px]"
      />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-2">
          {snapshot && (
            <div className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[12px] text-slate-200 backdrop-blur sm:flex">
              <span
                className={`h-2 w-2 rounded-full ${firmsLive ? "bg-emerald-400" : "bg-amber-400"}`}
              />
              <span>{firmsLive ? "Updated" : "Backup"}</span>
              <span className="font-medium text-white tabular-nums">
                {formatIST(snapshot.generated_at)} IST
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onSync}
            disabled={syncing || !snapshot}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-[13px] font-medium text-slate-200 backdrop-blur transition hover:bg-white/15 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{syncing ? "Updating…" : "Refresh"}</span>
          </button>
          <button
            type="button"
            onClick={onExploreMap}
            className="h-9 rounded-xl border border-white/15 bg-white/10 px-4 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            Highway Map
          </button>
        </div>
      </header>

      {/* Center Hero */}
      <div className="relative z-10 mx-auto mb-3 flex w-full max-w-5xl flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1 text-[12px] font-medium text-amber-300">
          North India Winter Road Safety
        </div>

        <h1 className="mt-3 max-w-3xl font-display text-[34px] font-bold leading-[1.06] tracking-tight text-white sm:text-[50px]">
          Know where the fog hits &mdash;{" "}
          <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-400 bg-clip-text text-transparent">
            6 hours before you drive into it.
          </span>
        </h1>

        <p className="mt-2.5 max-w-xl text-[14px] leading-relaxed text-slate-300 sm:text-[16px]">
          Every winter, silent temperature traps turn North India&rsquo;s expressways into zero-visibility zones. Check your route before you leave.
        </p>

        {/* 3 Tactile 3D-feel cards */}
        <div className="mt-5 grid w-full grid-cols-1 gap-3 text-left sm:mt-6 sm:grid-cols-3 sm:gap-4">
          <div className="rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-4 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30">
              <Layers className="h-4.5 w-4.5" />
            </div>
            <h2 className="mt-2.5 text-[15px] font-semibold text-white">1. The Invisible Lid</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-300">
              Warm air overhead locks freezing mist right on the asphalt instead of letting it rise.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-4 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-400/15 text-orange-300 ring-1 ring-orange-400/30">
              <Flame className="h-4.5 w-4.5" />
            </div>
            <h2 className="mt-2.5 text-[15px] font-semibold text-white">2. Smoke on the Wind</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-300">
              NASA satellites catch active fires upwind before drifting haze thickens the fog.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.08] to-white/[0.02] p-4 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-md">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-400/15 text-sky-300 ring-1 ring-sky-400/30">
              <CloudFog className="h-4.5 w-4.5" />
            </div>
            <h2 className="mt-2.5 text-[15px] font-semibold text-white">3. Every Stretch + GPS</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-300">
              Scores the start, middle, and end of 7 highways &mdash; or your exact spot &mdash; 6 hours ahead.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExploreMap}
          className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-500 px-6 py-3 text-[14px] font-bold text-slate-950 shadow-[0_12px_30px_-6px_rgba(245,158,11,0.5)] transition hover:brightness-110 active:translate-y-px"
        >
          <span>Explore Highway Map</span>
          <ArrowDown className="h-4 w-4 animate-bounce" />
        </button>
      </div>

      {/* Bottom crisp scroll cue */}
      <footer className="relative z-10 pb-2 text-center text-[12px] font-medium text-slate-300">
        Scroll down for the interactive North India highway map
      </footer>
    </section>
  );
}
