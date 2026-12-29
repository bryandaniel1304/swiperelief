"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { rupiah, shortDate } from "@/lib/format";
import { Alert, CategoryChip, Empty, ProgressBar, Stat, StatusBadge } from "@/components/ui";

type Impact = {
  summary: { totalGiven: number; peopleHelped: number; billsSupported: number; billsPaidOff: number; contributions: number; thankYous: number };
  byCategory: { category: string; label: string; amount: number }[];
  history: {
    id: string; amount: number; createdAt: string; payoutRef: string; showName: boolean;
    bill: { id: string; title: string; category: string; region: string; status: string; percent: number };
    thankYou: { message: string; createdAt: string } | null;
  }[];
};

export default function ImpactPage() {
  const [data, setData] = useState<Impact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showName, setShowName] = useState<boolean | null>(null);

  useEffect(() => {
    api<Impact>("/api/donor/impact").then(setData).catch((e) => setError(e.message));
    api<{ showNameToRecipients: boolean }>("/api/me").then((m) => setShowName(m.showNameToRecipients)).catch(() => {});
  }, []);

  async function togglePref(v: boolean) {
    setShowName(v);
    await api("/api/me", { method: "PATCH", json: { showNameToRecipients: v } });
  }

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <div className="h-40 animate-pulse rounded-2xl bg-sand-dark" />;
  const s = data.summary;
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.amount));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Dampak saya</h1>
        <p className="mt-1 text-sm text-ink-soft">Ringkasan pribadi — tidak dibandingkan dengan donatur lain.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Total dilunasi" value={rupiah(s.totalGiven)} hint={`${s.contributions} pembayaran`} />
        <Stat label="Orang dibantu" value={String(s.peopleHelped)} />
        <Stat label="Tagihan didukung" value={String(s.billsSupported)} hint={`${s.billsPaidOff} sudah lunas`} />
        <Stat label="Pesan terima kasih" value={String(s.thankYous)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card overflow-hidden">
          <div className="border-b border-sand-dark px-5 py-4 font-semibold">Riwayat bantuan</div>
          {data.history.length === 0 ? (
            <div className="p-6">
              <Empty title="Belum ada riwayat">
                <Link href="/donor" className="text-brand-700">Mulai jelajahi tagihan →</Link>
              </Empty>
            </div>
          ) : (
            <ul className="divide-y divide-sand">
              {data.history.map((h) => (
                <li key={h.id} className="space-y-2 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{h.bill.title}</span>
                    <StatusBadge status={h.bill.status} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                    <CategoryChip category={h.bill.category} />
                    <span>📍 {h.bill.region}</span>
                    <span>· {shortDate(h.createdAt)}</span>
                    <span className="font-mono">· {h.payoutRef}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex-1"><ProgressBar funded={h.bill.percent} total={100} compact /></div>
                    <div className="text-sm font-semibold">{rupiah(h.amount)}</div>
                  </div>
                  {h.thankYou && (
                    <blockquote className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
                      💌 “{h.thankYou.message}”
                    </blockquote>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            <div className="mb-3 font-semibold">Per kategori</div>
            <div className="space-y-3">
              {data.byCategory.map((c) => (
                <div key={c.category}>
                  <div className="flex justify-between text-xs"><span>{c.label}</span><span className="font-medium">{rupiah(c.amount)}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-sand-dark">
                    <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(c.amount / maxCat) * 100}%` }} />
                  </div>
                </div>
              ))}
              {data.byCategory.length === 0 && <div className="text-sm text-ink-mute">Belum ada data.</div>}
            </div>
          </div>
          {showName !== null && (
            <label className="card flex items-start gap-3 p-5 text-sm">
              <input type="checkbox" className="mt-1 accent-brand-600" checked={showName} onChange={(e) => togglePref(e.target.checked)} />
              <span>
                <b>Tampilkan nama saya ke penerima</b> secara default.
                <span className="block text-xs text-ink-mute">Bisa diubah pada setiap pembayaran.</span>
              </span>
            </label>
          )}
        </aside>
      </div>
    </div>
  );
}
