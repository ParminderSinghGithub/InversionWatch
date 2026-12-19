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

const CARDS = [
  {
    title: "The Invisible Lid",
    body: "Warm air overhead locks freezing mist right on the asphalt instead of letting it rise.",
    icon: Layers,
    iconBox: "bg-amber-400/15 text-amber-300 ring-amber-400/30",
    hoverBorder: "hover:border-amber-400/40",
  },
  {
    title: "Smoke on the Wind",
    body: "NASA satellites catch active fires upwind before drifting haze thickens the fog.",
    icon: Flame,
    iconBox: "bg-orange-400/15 text-orange-300 ring-orange-400/30",
    hoverBorder: "hover:border-orange-400/40",
  },
  {
    title: "Every Stretch + GPS",
    body: "Scores the start, middle, and end of each corridor \u2014 or your exact spot \u2014 6 hours ahead.",
    icon: CloudFog,
    iconBox: "bg-sky-400/15 text-sky-300 ring-sky-400/30",
    hoverBorder: "hover:border-sky-400/40",
  },
];

export function HeroSection({ snapshot, syncing, onSync, onExploreMap }: HeroSectionProps) {
  const firmsLive = snapshot?.firms_meta?.status === "live";

  return (
    <section
      aria-label="Introduction"
      className="relative flex h-dvh shrink-0 snap-start snap-always flex-col justify-between overflow-hidden bg-[#070B14] px-5 py-4 text-white sm:px-10 sm:py-5"
    >
      {/* Subtle atmospheric coordinate grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.045]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 75% 65% at 50% 45%, #000 35%, transparent 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 75% 65% at 50% 45%, #000 35%, transparent 100%)",
        }}
      />

      {/* Atmospheric fog-lamp glow + clearly visible drifting winter mist ribbons */}
      <div
        aria-hidden="true"
        className="hero-breathe pointer-events-none absolute -top-36 left-1/2 h-[460px] w-[860px] rounded-full bg-amber-500/20 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="fog-a pointer-events-none absolute bottom-12 -left-1/4 h-[180px] w-[95%] rounded-full bg-gradient-to-r from-transparent via-sky-300/22 to-transparent blur-[52px]"
      />
      <div
        aria-hidden="true"
        className="fog-b pointer-events-none absolute -bottom-10 -right-1/4 h-[210px] w-[95%] rounded-full bg-gradient-to-r from-transparent via-amber-300/16 to-transparent blur-[56px]"
      />
      <div
        aria-hidden="true"
        className="fog-a pointer-events-none absolute top-1/3 left-[10%] h-[120px] w-[60%] rounded-full bg-gradient-to-r from-transparent via-slate-200/12 to-transparent blur-[48px]"
      />

      {/* Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <Logo />
        <div className="flex items-center gap-2">
          {snapshot && (
            <div className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[12px] text-slate-200 shadow-inner backdrop-blur-md sm:flex">
              <span className="relative flex h-2 w-2">
                {firmsLive && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    firmsLive ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </span>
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
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[13px] font-medium text-slate-200 backdrop-blur-md transition hover:border-white/30 hover:bg-white/15 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{syncing ? "Updating\u2026" : "Refresh"}</span>
          </button>
          <button
            type="button"
            onClick={onExploreMap}
            className="h-9 rounded-xl border border-white/20 bg-white/10 px-4 text-[13px] font-semibold text-white shadow-sm backdrop-blur-md transition hover:border-white/35 hover:bg-white/20"
          >
            View Map
          </button>
        </div>
      </header>

      {/* Center Hero */}
      <div className="relative z-10 mx-auto mb-2 flex w-full max-w-5xl flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1 text-[12px] font-medium tracking-wide text-amber-300 shadow-[0_0_24px_rgba(245,158,11,0.15)]">
          North India Winter Road Safety
        </div>

        <h1 className="mt-3 max-w-3xl font-display text-[34px] font-bold leading-[1.04] tracking-tight text-white sm:text-[52px]">
          Know where the fog hits &mdash;{" "}
          <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 bg-clip-text text-transparent drop-shadow-[0_0_25px_rgba(245,158,11,0.2)]">
            6 hours before you drive into it.
          </span>
        </h1>

        <p className="mt-2.5 max-w-xl text-[14px] leading-relaxed text-slate-300 sm:text-[16px]">
          Every winter, silent temperature traps turn North India&rsquo;s expressways into zero-visibility zones. Check your route before you leave.
        </p>

        {/* Quick-glance telemetry strip */}
        <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-slate-300">
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 backdrop-blur">
            7 Expressways &amp; NH Routes
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 backdrop-blur">
            21 Road Zones Monitored
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 backdrop-blur">
            NASA FIRMS + Open-Meteo
          </span>
        </div>

        {/* 3 Tactile 3D-feel cards */}
        <div className="mt-5 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-3 sm:gap-4">
          {CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className={`group relative overflow-hidden rounded-2xl border border-white/10 border-t-white/25 bg-gradient-to-b from-white/[0.09] via-white/[0.04] to-white/[0.015] p-4 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md transition duration-300 hover:-translate-y-1 ${card.hoverBorder}`}
              >
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ring-1 transition-transform duration-300 group-hover:scale-105 ${card.iconBox}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h2 className="mt-3 text-[15px] font-semibold text-white">{card.title}</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-300">{card.body}</p>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onExploreMap}
          className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-amber-300/40 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-6 py-3 text-[14px] font-bold text-slate-950 shadow-[0_14px_34px_-6px_rgba(245,158,11,0.55),inset_0_1px_0_rgba(255,255,255,0.6)] transition hover:-translate-y-0.5 hover:brightness-105 active:translate-y-px"
        >
          <span>Explore Highway Map</span>
          <ArrowDown className="h-4 w-4 animate-bounce" />
        </button>
      </div>

      {/* Bottom crisp scroll cue (plain line, no box) */}
      <footer className="relative z-10 pb-2 text-center text-[12px] font-medium text-slate-300/90">
        Scroll down to inspect all 7 North India routes
      </footer>
    </section>
  );
}
