import { BILL_STATUS, CATEGORIES, type BillStatus, type Category } from "@/lib/constants";
import { rupiah } from "@/lib/format";

export function ProgressBar({ funded, total, compact = false }: { funded: number; total: number; compact?: boolean }) {
  const pct = Math.min(100, Math.round((funded / Math.max(total, 1)) * 100));
  return (
    <div>
      <div className={`w-full overflow-hidden rounded-full bg-sand-dark ${compact ? "h-1.5" : "h-2.5"}`}>
        <div
          className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-700"
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {!compact && (
        <div className="mt-1.5 flex justify-between text-xs text-ink-soft">
          <span>
            Terkumpul <b className="text-ink">{rupiah(funded)}</b>
          </span>
          <span>{pct}%</span>
        </div>
      )}
    </div>
  );
}

const TONES: Record<string, string> = {
  amber: "bg-amber-100 text-amber-800",
  brand: "bg-brand-100 text-brand-800",
  green: "bg-emerald-600 text-white",
  gray: "bg-gray-100 text-gray-700",
  red: "bg-red-100 text-red-800",
};

export function StatusBadge({ status }: { status: string }) {
  const s = BILL_STATUS[status as BillStatus] ?? { label: status, tone: "gray" };
  return <span className={`chip ${TONES[s.tone]}`}>{status === "PAID" ? "✓ " : ""}{s.label}</span>;
}

export function CategoryChip({ category }: { category: string }) {
  const c = CATEGORIES[category as Category] ?? CATEGORIES.OTHER;
  return (
    <span className="chip bg-sand text-ink-soft">
      <span aria-hidden>{c.icon}</span> {c.label}
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-5">
      <div className="text-xs font-medium uppercase tracking-wide text-ink-mute">{label}</div>
      <div className="mt-1 text-2xl font-bold text-ink">{value}</div>
      {hint && <div className="mt-1 text-xs text-ink-soft">{hint}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <div className="text-3xl" aria-hidden>
        🌿
      </div>
      <div className="font-semibold">{title}</div>
      {children && <div className="max-w-md text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Alert({ kind = "info", children }: { kind?: "info" | "error" | "success"; children: React.ReactNode }) {
  const cls = {
    info: "border-brand-200 bg-brand-50 text-brand-800",
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  }[kind];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}
