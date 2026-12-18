import { Dialog } from "./Dialog";
import { FACTOR } from "../lib/risk";

interface MethodModalProps {
  open: boolean;
  onClose: () => void;
}

const PHYSICS = [
  {
    title: "Inversion lid",
    body: "Normally the air gets colder with height. When the air at 80 m is warmer than the air at 2 m, that warm layer acts as a lid and traps everything underneath.",
  },
  {
    title: "Saturated air",
    body: "When the temperature is within 2\u00b0C of the dew point, the trapped air is nearly saturated and tiny water droplets form. Visibility drops quickly.",
  },
  {
    title: "Upwind smoke",
    body: "Crop-fire smoke blown toward the road adds particles for the droplets to form on, which makes the fog thicker and slower to lift. Calm wind keeps it all in place.",
  },
];

const PIPELINE = [
  ["NASA FIRMS and Open-Meteo", "VIIRS 375 m fire hotspots, boundary-layer weather and PM2.5."],
  ["Amazon EventBridge", "Triggers ingestion on a schedule."],
  ["AWS Lambda", "Scores all 7 highways from 0 to 100."],
  ["Amazon DynamoDB", "Holds hysteresis and alert cooldown state."],
  ["Amazon S3", "Keeps fallback snapshots for when a source is down."],
  ["Amazon API Gateway", "Serves this app."],
  ["Amazon Bedrock", "Writes the route safety brief from the readings."],
  ["Amazon SNS", "Sends email alerts."],
  ["Amazon CloudWatch", "Watches the pipeline."],
];

export function MethodModal({ open, onClose }: MethodModalProps) {
  const factors = Object.values(FACTOR);
  return (
    <Dialog open={open} onClose={onClose} titleId="method-title" widthClass="max-w-2xl">
      <h2 id="method-title" className="font-display text-[34px] font-semibold leading-none">
        How InversionWatch works
      </h2>
      <p className="mt-3 max-w-[60ch] text-[14px] leading-relaxed text-fog-700">
        Every December and January, cold air settles near the ground in North India and smoke from
        crop fires gets trapped in it. The mix can drop visibility to a few metres on a highway.
        We watch for the ingredients and score each route.
      </p>

      <div className="mt-6 grid gap-5 sm:grid-cols-3">
        {PHYSICS.map((p) => (
          <div key={p.title}>
            <h3 className="text-[14px] font-semibold">{p.title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-fog-700">{p.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-7">
        <h3 className="text-[14px] font-semibold">How the 0 to 100 score is made</h3>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-fog-100" role="img" aria-label="Score weights: 35 percent inversion, 35 percent super-fog, 20 percent upwind smoke, 10 percent PM2.5">
          {factors.map((f) => (
            <div key={f.label} style={{ width: `${f.weight}%`, background: f.color }} />
          ))}
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[13px] sm:grid-cols-4">
          {factors.map((f) => (
            <li key={f.label} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: f.color }} />
              <span>
                <span className="font-semibold tabular-nums">{f.weight}%</span>{" "}
                <span className="text-fog-700">{f.label}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-7">
        <h3 className="text-[14px] font-semibold">What runs behind it</h3>
        <ul className="mt-3 border-l-2 border-fog-200 pl-4">
          {PIPELINE.map(([name, job]) => (
            <li key={name} className="relative pb-2.5 last:pb-0">
              <span className="absolute -left-[21px] top-[7px] h-2 w-2 rounded-full bg-ink" aria-hidden="true" />
              <span className="text-[13px] font-semibold">{name}</span>
              <span className="text-[13px] text-fog-700">. {job}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          data-autofocus
          onClick={onClose}
          className="rounded-lg bg-ink px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-fog-700"
        >
          Close
        </button>
      </div>
    </Dialog>
  );
}
