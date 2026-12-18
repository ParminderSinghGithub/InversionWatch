import { RotateCw, Sparkles } from "lucide-react";
import type { AdvisoryResponse } from "../types";

export interface AdvisoryState {
  loading: boolean;
  error: string;
  data: AdvisoryResponse | null;
}

interface AdvisoryProps {
  state: AdvisoryState;
  onRetry: () => void;
}

function sourceLabel(model?: string): string {
  if (model && model.includes("nova-micro")) return "Written by Amazon Bedrock (Nova Micro) from the readings above";
  return "Written from the readings above";
}

export function Advisory({ state, onRetry }: AdvisoryProps) {
  const { loading, error, data } = state;
  const paragraphs = (data?.advisory ?? "").split(/\n{1,}/).map((s) => s.trim()).filter(Boolean);

  return (
    <section aria-labelledby="advisory-title" aria-busy={loading} className="rounded-2xl bg-fog-100 p-4">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-[#17705B]" />
        <h3 id="advisory-title" className="text-[14px] font-semibold">
          What drivers should do
        </h3>
      </div>

      {loading && (
        <div className="mt-3 space-y-2" aria-label="Writing the brief">
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-[92%]" />
          <div className="skeleton h-3 w-[78%]" />
        </div>
      )}

      {!loading && error && (
        <div className="mt-2.5" role="alert">
          <p className="text-[13px] text-fog-700">The brief didn&rsquo;t load. The readings above are still current.</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-fog-300 bg-white px-3 py-1.5 text-[13px] font-medium transition-colors hover:border-fog-500"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Try again
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <>
          <div className="mt-2.5 max-w-[62ch] space-y-2 text-[14px] leading-relaxed text-fog-700">
            {paragraphs.map((p, i) => (
              <p key={i} className={i === 0 ? "text-ink" : ""}>
                {p}
              </p>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-fog-500">
            {sourceLabel(data.model)}
            {data.cached ? ", saved from an earlier request" : ""}.
          </p>
        </>
      )}
    </section>
  );
}
