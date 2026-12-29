"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { BILL_STATUS } from "@/lib/constants";
import { dateTime, rupiah, shortDate } from "@/lib/format";
import { Alert, CategoryChip, Empty, ProgressBar, Stat, StatusBadge } from "@/components/ui";

type ListBill = {
  id: string; title: string; category: string; amount: number; amountFunded: number; status: string;
  region: string; createdAt: string; duplicateOfId: string | null;
  debtor: { id: string; name: string; email: string; flagged: boolean };
  _count: { contributions: number };
};
type ListResp = { counts: Record<string, number>; totalFunded: number; flaggedUsers: number; bills: ListBill[] };
type Detail = ListBill & {
  creditorName: string; creditorAccount: string; creditorRef: string | null; story: string | null; alias: string | null;
  showFirstName: boolean; showStory: boolean; showRegion: boolean; dueDate: string | null; adminNote: string | null;
  documentMime: string; documentUrl: string; documentHashShort: string; verifiedAt: string | null;
  verifiedBy: { name: string } | null;
  debtor: ListBill["debtor"] & { createdAt: string };
  debtorStats: Record<string, number>;
  duplicateOf: { id: string; title: string; status: string; debtor: { name: string; email: string } } | null;
  signals: string[];
  contributions: { id: string; amount: number; createdAt: string; payoutRef: string; donor: { name: string; email: string } }[];
  audit: { id: string; action: string; createdAt: string; details: Record<string, unknown>; actor: { name: string; role: string } | null }[];
};

const TABS = ["PENDING", "ACTIVE", "PAID", "REJECTED", "FRAUD", "ALL"];

function AdminConsole() {
  const router = useRouter();
  const params = useSearchParams();
  const [tab, setTab] = useState("PENDING");
  const [list, setList] = useState<ListResp | null>(null);
  const [selected, setSelected] = useState<string | null>(params.get("bill"));
  const [detail, setDetail] = useState<Detail | null>(null);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(() => api<ListResp>(`/api/admin/bills?status=${tab}`).then(setList), [tab]);
  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    setDetail(null);
    setNote("");
    if (selected) api<Detail>(`/api/admin/bills/${selected}`).then(setDetail).catch((e) => setMsg({ kind: "error", text: e.message }));
  }, [selected]);

  async function review(action: "VERIFY" | "REJECT" | "FRAUD") {
    if (!detail) return;
    if (action === "FRAUD" && !window.confirm("Tandai tagihan ini sebagai penipuan? Akun debtor akan ditandai dan semua kartunya disembunyikan.")) return;
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/admin/bills/${detail.id}/review`, { method: "POST", json: { action, note: note || undefined } });
      setMsg({ kind: "success", text: { VERIFY: "Tagihan diverifikasi dan kini tayang.", REJECT: "Tagihan ditolak; debtor telah diberi tahu.", FRAUD: "Tagihan ditandai penipuan." }[action] });
      await loadList();
      setDetail(await api<Detail>(`/api/admin/bills/${detail.id}`));
      setNote("");
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function select(id: string) {
    setSelected(id);
    setMsg(null);
    router.replace(`/admin?bill=${id}`, { scroll: false });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Verifikasi tagihan</h1>
        <p className="mt-1 text-sm text-ink-soft">Periksa bukti & penagih sebelum tagihan tayang ke donatur.</p>
      </div>
      {list && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Menunggu verifikasi" value={String(list.counts.PENDING)} />
          <Stat label="Tayang" value={String(list.counts.ACTIVE)} />
          <Stat label="Lunas" value={String(list.counts.PAID)} hint={`Tersalurkan ${rupiah(list.totalFunded)}`} />
          <Stat label="Akun ditandai" value={String(list.flaggedUsers)} hint={`${list.counts.FRAUD} tagihan penipuan`} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <section className="card overflow-hidden">
          <div className="flex gap-1 overflow-x-auto border-b border-sand-dark p-2">
            {TABS.map((t) => (
              <button key={t} onClick={() => setTab(t)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${tab === t ? "bg-brand-600 text-white" : "text-ink-soft hover:bg-sand"}`}>
                {t === "ALL" ? "Semua" : BILL_STATUS[t as keyof typeof BILL_STATUS].label}
                {list && t !== "ALL" ? ` (${list.counts[t] ?? 0})` : ""}
              </button>
            ))}
          </div>
          <ul className="max-h-[70vh] divide-y divide-sand overflow-y-auto">
            {list?.bills.length === 0 && <li className="p-6 text-center text-sm text-ink-mute">Tidak ada tagihan.</li>}
            {list?.bills.map((b) => (
              <li key={b.id}>
                <button onClick={() => select(b.id)} className={`w-full px-4 py-3 text-left hover:bg-sand ${selected === b.id ? "bg-brand-50" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">{b.title}</span>
                    <span className="whitespace-nowrap text-sm font-semibold">{rupiah(b.amount)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-mute">
                    <StatusBadge status={b.status} />
                    {b.duplicateOfId && <span className="chip bg-red-100 text-red-800">⚠ Duplikat</span>}
                    {b.debtor.flagged && <span className="chip bg-red-100 text-red-800">Akun ditandai</span>}
                    <span>{b.debtor.name} · {shortDate(b.createdAt)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-4">
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          {!selected && <Empty title="Pilih tagihan">Pilih tagihan di daftar untuk melihat bukti dan detail penagih.</Empty>}
          {selected && !detail && <div className="h-64 animate-pulse rounded-2xl bg-sand-dark" />}
          {detail && (
            <div className="card space-y-5 p-6" data-testid="admin-detail">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold">{detail.title}</h2>
                    <StatusBadge status={detail.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                    <CategoryChip category={detail.category} /> <span>📍 {detail.region}</span>
                    {detail.dueDate && <span>· Jatuh tempo {shortDate(detail.dueDate)}</span>}
                  </div>
                </div>
                <div className="text-right text-2xl font-bold">{rupiah(detail.amount)}</div>
              </div>

              {detail.signals.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <div className="font-semibold">Sinyal risiko</div>
                  <ul className="mt-1 list-disc pl-5">{detail.signals.map((s) => <li key={s}>{s}</li>)}</ul>
                  {detail.duplicateOf && (
                    <button className="mt-2 text-xs font-medium underline" onClick={() => select(detail.duplicateOf!.id)}>
                      Bandingkan dengan: “{detail.duplicateOf.title}” ({detail.duplicateOf.debtor.name}, {BILL_STATUS[detail.duplicateOf.status as keyof typeof BILL_STATUS]?.label})
                    </button>
                  )}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <dl className="space-y-1.5 rounded-xl bg-sand p-4 text-sm">
                  <div className="mb-1 font-semibold">Penagih</div>
                  <div><dt className="inline text-ink-mute">Nama: </dt><dd className="inline">{detail.creditorName}</dd></div>
                  <div><dt className="inline text-ink-mute">Rek./VA: </dt><dd className="inline font-mono">{detail.creditorAccount}</dd></div>
                  <div><dt className="inline text-ink-mute">No. invoice: </dt><dd className="inline">{detail.creditorRef ?? "—"}</dd></div>
                  <div><dt className="inline text-ink-mute">Hash dokumen: </dt><dd className="inline font-mono text-xs">{detail.documentHashShort}…</dd></div>
                </dl>
                <dl className="space-y-1.5 rounded-xl bg-sand p-4 text-sm">
                  <div className="mb-1 font-semibold">Debtor (rahasia)</div>
                  <div><dt className="inline text-ink-mute">Nama: </dt><dd className="inline">{detail.debtor.name}</dd></div>
                  <div><dt className="inline text-ink-mute">Email: </dt><dd className="inline">{detail.debtor.email}</dd></div>
                  <div><dt className="inline text-ink-mute">Terdaftar: </dt><dd className="inline">{shortDate(detail.debtor.createdAt)}</dd></div>
                  <div><dt className="inline text-ink-mute">Riwayat: </dt><dd className="inline">{Object.entries(detail.debtorStats).map(([k, v]) => `${BILL_STATUS[k as keyof typeof BILL_STATUS]?.label ?? k}: ${v}`).join(" · ")}</dd></div>
                </dl>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-semibold">Bukti tagihan</span>
                  <a href={detail.documentUrl} target="_blank" rel="noreferrer" className="text-xs text-brand-700">Buka di tab baru ↗</a>
                </div>
                {detail.documentMime === "application/pdf" ? (
                  <iframe src={detail.documentUrl} title="Bukti tagihan" className="h-[420px] w-full rounded-xl border border-sand-dark bg-white" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={detail.documentUrl} alt="Bukti tagihan" className="max-h-[420px] rounded-xl border border-sand-dark" />
                )}
              </div>

              <div className="text-sm">
                <div className="font-semibold">Cerita & pengaturan tampilan</div>
                <p className="mt-1 whitespace-pre-line text-ink-soft">{detail.story ?? <i>Tidak ada cerita.</i>}</p>
                <p className="mt-2 text-xs text-ink-mute">
                  Nama samaran: {detail.alias ?? "—"} · Nama depan: {detail.showFirstName ? "tampil" : "disembunyikan"} · Cerita: {detail.showStory ? "tampil" : "disembunyikan"} · Provinsi: {detail.showRegion ? "tampil" : "disembunyikan"}
                </p>
              </div>

              {["ACTIVE", "PAID", "FRAUD"].includes(detail.status) && (
                <div className="text-sm">
                  <ProgressBar funded={detail.amountFunded} total={detail.amount} />
                  {detail.contributions.length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-ink-soft">
                      {detail.contributions.map((c) => (
                        <li key={c.id} className="flex justify-between">
                          <span>{c.donor.name} · {dateTime(c.createdAt)} · <span className="font-mono">{c.payoutRef}</span></span>
                          <b>{rupiah(c.amount)}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {detail.adminNote && <Alert>Catatan admin: {detail.adminNote}</Alert>}

              {["PENDING", "ACTIVE"].includes(detail.status) && (
                <div className="space-y-3 border-t border-sand pt-4">
                  <label className="label" htmlFor="note">Catatan (wajib untuk penolakan; dikirim ke debtor)</label>
                  <textarea id="note" className="input min-h-[70px]" value={note} onChange={(e) => setNote(e.target.value)}
                    placeholder="mis. Nomor invoice tidak cocok dengan dokumen. Mohon unggah ulang." />
                  <div className="flex flex-wrap gap-2">
                    {detail.status === "PENDING" && (
                      <>
                        <button className="btn-primary" disabled={busy} onClick={() => review("VERIFY")}>✓ Verifikasi & tayangkan</button>
                        <button className="btn-secondary" disabled={busy || !note.trim()} onClick={() => review("REJECT")}>Tolak</button>
                      </>
                    )}
                    <button className="btn-danger" disabled={busy} onClick={() => review("FRAUD")}>⚑ Tandai penipuan</button>
                  </div>
                </div>
              )}

              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">Jejak audit ({detail.audit.length})</summary>
                <ul className="mt-2 space-y-1 text-xs">
                  {detail.audit.map((a) => (
                    <li key={a.id} className="flex gap-2">
                      <span className="w-28 shrink-0 text-ink-mute">{dateTime(a.createdAt)}</span>
                      <span className="font-mono font-medium">{a.action}</span>
                      <span className="text-ink-soft">{a.actor ? `oleh ${a.actor.name}` : "sistem"}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense>
      <AdminConsole />
    </Suspense>
  );
}
