import { useState, type FormEvent } from "react";
import { BellRing, CircleCheck } from "lucide-react";
import { subscribeAlerts } from "../api";
import { Dialog } from "./Dialog";

interface AlertModalProps {
  open: boolean;
  onClose: () => void;
}

export function AlertModal({ open, onClose }: AlertModalProps) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ email: string; message: string } | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await subscribeAlerts(email.trim());
      setDone({ email: res.email || email.trim(), message: res.message });
      setEmail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Subscription failed. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} titleId="alert-title">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-night text-lamp">
        <BellRing className="h-5 w-5" />
      </div>
      <h2 id="alert-title" className="mt-4 font-display text-[30px] font-semibold leading-none">
        Get fog alerts by email
      </h2>
      <p className="mt-3 max-w-[46ch] text-[14px] leading-relaxed text-fog-700">
        We email you when any of the 7 highways reaches High or Critical. After an alert, that
        highway stays quiet for 3 hours unless it gets worse, so your inbox isn&rsquo;t flooded.
      </p>

      {done ? (
        <div className="mt-5 rounded-xl border border-[#17705B]/25 bg-[#E6F4EF] p-4" role="status">
          <div className="flex items-start gap-3">
            <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#17705B]" />
            <div className="text-[13px] leading-relaxed text-[#124F41]">
              <p className="font-semibold">{done.email} is on the list.</p>
              <p className="mt-1">{done.message}</p>
              <p className="mt-1">
                Amazon SNS sends a confirmation link first. Open it to start receiving alerts.
              </p>
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => setDone(null)}
              className="rounded-lg border border-[#17705B]/30 px-3 py-1.5 text-[13px] font-medium text-[#124F41] transition-colors hover:bg-white/60"
            >
              Add another email
            </button>
            <button
              type="button"
              data-autofocus
              onClick={onClose}
              className="rounded-lg bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-fog-700"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5">
          <label htmlFor="alert-email" className="text-[13px] font-medium">
            Email address
          </label>
          <input
            id="alert-email"
            data-autofocus
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-fog-300 bg-white px-3.5 py-2.5 text-[14px] placeholder:text-fog-500/70 focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/25"
          />
          {error && (
            <p role="alert" className="mt-2.5 rounded-lg bg-[#F8DCE4] px-3 py-2 text-[13px] text-[#7C0B2A]">
              {error}
            </p>
          )}
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3.5 py-2 text-[13px] font-medium text-fog-700 transition-colors hover:bg-fog-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-ink px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-fog-700 disabled:opacity-55"
            >
              {loading ? "Subscribing\u2026" : "Subscribe"}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
