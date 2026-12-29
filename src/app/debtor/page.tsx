"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { LIMITS } from "@/lib/constants";
import { dateTime, rupiah, shortDate } from "@/lib/format";
import BillCard from "@/components/BillCard";
import { maskSensitive } from "@/lib/bills";
import { Alert, CategoryChip, Empty, ProgressBar, StatusBadge } from "@/components/ui";

type Contribution = {
  id: string;
  amount: number;
  createdAt: string;
  donorLabel: string;
  thankYou: { message: string; createdAt: string } | null;
};
type MyBill = {
  id: string;
  title: string;
  category: string;
  amount: number;
  amountFunded: number;
  region: string;
  dueDate: string | null;
  creditorName: string;
  story: string | null;
  alias: string | null;
  showFirstName: boolean;
  showStory: boolean;
  showRegion: boolean;
  status: string;
  adminNote: string | null;
  createdAt: string;
  paidAt: string | null;
  contributions: Contribution[];
};

function ThankYouForm({ c, onSent }: { c: Contribution; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (c.thankYou)
    return <div className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-900">💌 Terkirim: “{c.thankYou.message}”</div>;
  if (!open)
    return (
      <button className="mt-1 text-xs font-medium text-brand-700" onClick={() => setOpen(true)}>
        Kirim pesan terima kasih (opsional)
      </button>
    );
  return (
    <div className="mt-2 space-y-2">
      <textarea
        className="input min-h-[70px]"
        maxLength={LIMITS.THANK_YOU_MAX}
        placeholder="Tulis pesan singkat. Hindari mencantumkan nomor telepon atau kontak pribadi."
        value={msg}
        onChange={(e) => setMsg(e.target.value)}
      />
      {err && <p className="text-xs text-red-700">{err}</p>}
      <div className="flex gap-2">
        <button
          className="btn-primary px-3 py-1.5 text-xs"
          disabled={busy || msg.trim().length < 2}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/api/contributions/${c.id}/thanks`, { method: "POST", json: { message: msg } });
              onSent();
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Kirim
        </button>
        <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setOpen(false)}>Batal</button>
      </div>
    </div>
  );
}

function PrivacyPanel({ bill, onSaved, firstName }: { bill: MyBill; onSaved: () => void; firstName: string }) {
  const [s, setS] = useState({ alias: bill.alias ?? "", showFirstName: bill.showFirstName, showStory: bill.showStory, showRegion: bill.showRegion });
  const [msg, setMsg] = useState<string | null>(null);
  const preview = {
    id: bill.id,
    title: bill.title,
    category: bill.category,
    amount: bill.amount,
    amountFunded: bill.amountFunded,
    remaining: bill.amount - bill.amountFunded,
    region: s.showRegion ? bill.region : "Indonesia",
    story: s.showStory && bill.story ? maskSensitive(bill.story) : null,
    displayName: s.alias.trim() || (s.showFirstName ? firstName : "Anonim"),
    dueDate: bill.dueDate,
  };
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_300px]">
      <div className="space-y-3 text-sm">
        <div className="font-semibold">Apa yang ditampilkan ke donatur</div>
        <div>
          <label className="label" htmlFor={`alias-${bill.id}`}>Nama samaran (opsional)</label>
          <input id={`alias-${bill.id}`} className="input" maxLength={40} placeholder="mis. Ibu penjahit" value={s.alias} onChange={(e) => setS({ ...s, alias: e.target.value })} />
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={s.showFirstName} onChange={(e) => setS({ ...s, showFirstName: e.target.checked })} /> Tampilkan nama depan saya</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={s.showStory} onChange={(e) => setS({ ...s, showStory: e.target.checked })} /> Tampilkan cerita</label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={s.showRegion} onChange={(e) => setS({ ...s, showRegion: e.target.checked })} /> Tampilkan provinsi</label>
        <p className="text-xs text-ink-mute">Dokumen tagihan, nama penagih, dan nama lengkap Anda tidak pernah ditampilkan ke donatur.</p>
        <button
          className="btn-primary"
          onClick={async () => {
            await api(`/api/bills/${bill.id}`, { method: "PATCH", json: { ...s, alias: s.alias || null } });
            setMsg("Pengaturan tersimpan");
            onSaved();
          }}
        >
          Simpan pengaturan
        </button>
        {msg && <span className="ml-3 text-xs text-brand-700">{msg}</span>}
      </div>
      <div>
        <div className="mb-2 text-xs font-medium text-ink-mute">Pratinjau kartu</div>
        <div className="h-[460px]"><BillCard card={preview} preview /></div>
      </div>
    </div>
  );
}

function DebtorDashboard() {
  const { data: session } = useSession();
  const submitted = useSearchParams().get("submitted");
  const [bills, setBills] = useState<MyBill[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openPrivacy, setOpenPrivacy] = useState<string | null>(null);

  const load = useCallback(() => api<MyBill[]>("/api/bills").then(setBills).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const activeCount = bills?.filter((b) => ["PENDING", "ACTIVE"].includes(b.status)).length ?? 0;
  const atLimit = activeCount >= LIMITS.MAX_ACTIVE_BILLS_PER_ACCOUNT;
  const firstName = (session?.user.name ?? "").split(" ")[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Tagihan saya</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {activeCount} dari {LIMITS.MAX_ACTIVE_BILLS_PER_ACCOUNT} slot tagihan aktif terpakai.
          </p>
        </div>
        {atLimit ? (
          <span className="text-sm text-ink-mute">Batas tagihan aktif tercapai</span>
        ) : (
          <Link href="/debtor/new" className="btn-primary">+ Ajukan tagihan</Link>
        )}
      </div>
      {submitted && <Alert kind="success">Tagihan berhasil dikirim dan sedang menunggu verifikasi. Kami akan memberi tahu Anda setelah ditinjau.</Alert>}
      {error && <Alert kind="error">{error}</Alert>}
      {bills?.length === 0 && (
        <Empty title="Belum ada tagihan">Ajukan tagihan pertama Anda. Tim kami akan memverifikasinya sebelum ditampilkan ke donatur.</Empty>
      )}

      <div className="space-y-4">
        {bills?.map((b) => (
          <article key={b.id} className="card p-5" data-testid="my-bill">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">{b.title}</h2>
                  <StatusBadge status={b.status} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                  <CategoryChip category={b.category} />
                  <span>Penagih: {b.creditorName}</span>
                  <span>· Diajukan {shortDate(b.createdAt)}</span>
                  {b.dueDate && <span>· Jatuh tempo {shortDate(b.dueDate)}</span>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xl font-bold">{rupiah(b.amount)}</div>
                {b.status === "PAID" && <div className="text-xs text-brand-700">Lunas {shortDate(b.paidAt)}</div>}
              </div>
            </div>

            {b.status === "PENDING" && (
              <div className="mt-4"><Alert>Sedang ditinjau tim verifikasi. Biasanya selesai dalam 1×24 jam (simulasi).</Alert></div>
            )}
            {["REJECTED", "FRAUD"].includes(b.status) && b.adminNote && (
              <div className="mt-4"><Alert kind="error">Catatan tim verifikasi: {b.adminNote}</Alert></div>
            )}
            {["ACTIVE", "PAID"].includes(b.status) && (
              <div className="mt-4"><ProgressBar funded={b.amountFunded} total={b.amount} /></div>
            )}

            {b.contributions.length > 0 && (
              <div className="mt-4 rounded-xl bg-sand p-4">
                <div className="mb-2 text-sm font-semibold">Bantuan masuk ({b.contributions.length})</div>
                <ul className="space-y-3">
                  {b.contributions.map((c) => (
                    <li key={c.id} className="text-sm">
                      <div className="flex justify-between">
                        <span>{c.donorLabel} · <span className="text-ink-mute">{dateTime(c.createdAt)}</span></span>
                        <b>{rupiah(c.amount)}</b>
                      </div>
                      <ThankYouForm c={c} onSent={load} />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-ink-mute">Semua dana dibayarkan langsung ke penagih.</p>
              </div>
            )}

            {["PENDING", "ACTIVE"].includes(b.status) && (
              <div className="mt-4 border-t border-sand pt-3">
                <button className="text-sm font-medium text-brand-700" onClick={() => setOpenPrivacy(openPrivacy === b.id ? null : b.id)}>
                  {openPrivacy === b.id ? "Tutup pengaturan privasi" : "Atur privasi & pratinjau kartu"}
                </button>
                {openPrivacy === b.id && <div className="mt-4"><PrivacyPanel bill={b} onSaved={load} firstName={firstName} /></div>}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

export default function DebtorPage() {
  return (
    <Suspense>
      <DebtorDashboard />
    </Suspense>
  );
}
