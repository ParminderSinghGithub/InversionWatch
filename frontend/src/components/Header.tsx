import { BellRing, CircleHelp, LocateFixed, RefreshCw } from "lucide-react";
import type { CorridorsSnapshot } from "../types";
import { formatIST } from "../lib/risk";
import { Logo } from "./Logo";

interface HeaderProps {
  snapshot: CorridorsSnapshot | null;
  syncing: boolean;
  onSync: () => void;
  onAlerts: () => void;
  onMethod: () => void;
  onLocation: () => void;
}

export function Header({ snapshot, syncing, onSync, onAlerts, onMethod, onLocation }: HeaderProps) {
  const firms = snapshot?.firms_meta;
  const firmsLive = firms?.status === "live";

  return (
    <header className="flex items-center justify-between gap-4 border-b border-fog-200 bg-fog-50 px-4 py-3 sm:px-5">
      <Logo />

      <div className="flex items-center gap-1.5 sm:gap-2">
        {snapshot && (
          <div className="mr-2 hidden items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] text-fog-700 shadow-[0_0_0_1px_var(--color-fog-200)] lg:flex">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${firmsLive ? "bg-[#2E9E83]" : "bg-[#EFA81E]"}`}
            />
            <span>{firmsLive ? "Live" : "Backup"}</span>
            <span className="text-fog-300">&middot;</span>
            <span className="font-medium text-ink tabular-nums">{formatIST(snapshot.generated_at)} IST</span>
          </div>
        )}

        <button
          type="button"
          onClick={onLocation}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-fog-300 bg-white px-2.5 text-[13px] font-medium text-fog-700 transition-colors hover:border-fog-500 hover:text-ink"
        >
          <LocateFixed className="h-4 w-4 text-[#17705B]" />
          <span className="hidden md:inline">Check my area</span>
        </button>
        <button
          type="button"
          onClick={onMethod}
          className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-fog-700 transition-colors hover:bg-fog-100 hover:text-ink"
        >
          <CircleHelp className="h-4 w-4" />
          <span className="hidden sm:inline">Guide</span>
        </button>
        <button
          type="button"
          onClick={onSync}
          disabled={syncing || !snapshot}
          className="flex h-9 items-center gap-1.5 rounded-lg border border-fog-300 bg-white px-3 text-[13px] font-medium transition-colors hover:border-fog-500 disabled:opacity-55"
        >
          <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">{syncing ? "Updating\u2026" : "Refresh"}</span>
        </button>
        <button
          type="button"
          onClick={onAlerts}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-fog-700"
        >
          <BellRing className="h-4 w-4 text-lamp" />
          <span className="hidden sm:inline">Fog alerts</span>
        </button>
      </div>
    </header>
  );
}
