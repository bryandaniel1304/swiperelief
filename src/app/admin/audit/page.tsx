"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { dateTime, rupiah } from "@/lib/format";
import { Alert } from "@/components/ui";

type Log = {
  id: string; action: string; entityType: string; entityId: string; createdAt: string;
  details: Record<string, unknown>; actor: { name: string; role: string } | null;
};

const ACTIONS = ["", "PAYMENT", "BILL_PAID", "BILL_CREATED", "BILL_VERIFIED", "BILL_REJECTED", "BILL_FRAUD", "DUPLICATE_DETECTED", "DOCUMENT_VIEWED", "PRIVACY_UPDATED", "THANK_YOU_SENT", "USER_REGISTERED"];

export default function AuditPage() {
  const [action, setAction] = useState("PAYMENT");
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLogs(null);
    api<Log[]>(`/api/admin/audit?take=200${action ? `&action=${action}` : ""}`).then(setLogs).catch((e) => setError(e.message));
  }, [action]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Log audit</h1>
          <p className="mt-1 text-sm text-ink-soft">Catatan append-only untuk setiap pelunasan, verifikasi, dan akses dokumen.</p>
        </div>
        <select className="input w-60" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter tindakan">
          {ACTIONS.map((a) => <option key={a} value={a}>{a || "Semua tindakan"}</option>)}
        </select>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-sand-dark bg-sand text-xs uppercase tracking-wide text-ink-mute">
            <tr>
              <th className="px-4 py-3">Waktu</th>
              <th className="px-4 py-3">Tindakan</th>
              <th className="px-4 py-3">Pelaku</th>
              <th className="px-4 py-3">Entitas</th>
              <th className="px-4 py-3">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-sand">
            {logs?.map((l) => (
              <tr key={l.id} className="align-top">
                <td className="whitespace-nowrap px-4 py-3 text-ink-soft">{dateTime(l.createdAt)}</td>
                <td className="px-4 py-3 font-mono text-xs font-semibold">{l.action}</td>
                <td className="px-4 py-3">{l.actor ? `${l.actor.name} (${l.actor.role})` : <span className="text-ink-mute">sistem</span>}</td>
                <td className="px-4 py-3 font-mono text-xs text-ink-soft">
                  <a href={l.entityType === "Bill" ? `/admin?bill=${l.entityId}` : "#"} className="hover:text-brand-700">{l.entityType}:{l.entityId.slice(-6)}</a>
                </td>
                <td className="px-4 py-3 text-xs text-ink-soft">
                  {typeof l.details.amount === "number" && <b className="mr-2 text-ink">{rupiah(l.details.amount)}</b>}
                  {Object.entries(l.details)
                    .filter(([k]) => !["amount", "seed"].includes(k))
                    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
                    .join(" · ")}
                </td>
              </tr>
            ))}
            {logs?.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-ink-mute">Tidak ada entri.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
