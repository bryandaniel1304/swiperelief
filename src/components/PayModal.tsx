"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "@/lib/client";
import { rupiah } from "@/lib/format";
import { LIMITS } from "@/lib/constants";
import type { CardData } from "./BillCard";
import { ProgressBar } from "./ui";

type Receipt = {
  payoutRef: string;
  amount: number;
  payoutTo: string;
  payoutAccount: string;
  status: "PAID" | "ACTIVE";
  amountFunded: number;
  remaining: number;
  percent: number;
};

const PRESETS = [50_000, 100_000, 250_000, 500_000, 1_000_000];

export default function PayModal({
  card,
  onClose,
  onPaid,
}: {
  card: CardData | null;
  onClose: () => void;
  onPaid: (receipt: Receipt) => void;
}) {
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [custom, setCustom] = useState("");
  const [showName, setShowName] = useState(false);
  const [step, setStep] = useState<"choose" | "confirm" | "done">("choose");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    if (card) {
      setMode("full");
      setCustom("");
      setStep("choose");
      setError(null);
      setReceipt(null);
      api<{ showNameToRecipients: boolean }>("/api/me")
        .then((m) => setShowName(m.showNameToRecipients))
        .catch(() => {});
    }
  }, [card]);

  if (!card) return null;
  const remaining = card.remaining;
  const amount = mode === "full" ? remaining : Number(custom.replace(/\D/g, "")) || 0;
  const minAllowed = Math.min(LIMITS.MIN_CONTRIBUTION, remaining);
  const amountError =
    amount < minAllowed ? `Minimal ${rupiah(minAllowed)}` : amount > remaining ? `Maksimal ${rupiah(remaining)}` : null;

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Receipt>(`/api/bills/${card!.id}/pay`, { method: "POST", json: { amount, showName } });
      setReceipt(r);
      setStep("done");
      window.dispatchEvent(new Event("sr:refresh-notifications"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function finish() {
    if (receipt) onPaid(receipt);
  }

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => (step === "done" ? finish() : !busy && onClose())}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Bantu lunasi tagihan"
          className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-card sm:rounded-3xl"
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          onClick={(e) => e.stopPropagation()}
        >
          {step === "choose" && (
            <>
              <h2 className="text-lg font-bold">Bantu lunasi tagihan</h2>
              <p className="mt-1 text-sm text-ink-soft">{card.title}</p>
              <div className="mt-5 space-y-3">
                <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${mode === "full" ? "border-brand-500 bg-brand-50" : "border-sand-dark"}`}>
                  <input type="radio" className="mt-1 accent-brand-600" checked={mode === "full"} onChange={() => setMode("full")} />
                  <div>
                    <div className="font-semibold">Lunasi sisa tagihan</div>
                    <div className="text-sm text-ink-soft">{rupiah(remaining)} — tagihan langsung berstatus Lunas.</div>
                  </div>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${mode === "partial" ? "border-brand-500 bg-brand-50" : "border-sand-dark"}`}>
                  <input type="radio" className="mt-1 accent-brand-600" checked={mode === "partial"} onChange={() => setMode("partial")} />
                  <div className="flex-1">
                    <div className="font-semibold">Bantu sebagian (patungan)</div>
                    <div className="text-sm text-ink-soft">Bersama donatur lain hingga lunas.</div>
                    {mode === "partial" && (
                      <div className="mt-3 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {PRESETS.filter((p) => p < remaining).map((p) => (
                            <button
                              type="button"
                              key={p}
                              onClick={() => setCustom(String(p))}
                              className={`chip border ${Number(custom) === p ? "border-brand-500 bg-white text-brand-700" : "border-sand-dark bg-white"}`}
                            >
                              {rupiah(p)}
                            </button>
                          ))}
                        </div>
                        <input
                          className="input"
                          inputMode="numeric"
                          placeholder="Jumlah lain, mis. 150000"
                          value={custom ? Number(custom).toLocaleString("id-ID") : ""}
                          onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
                          aria-label="Jumlah bantuan"
                        />
                      </div>
                    )}
                  </div>
                </label>
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm text-ink-soft">
                <input type="checkbox" className="accent-brand-600" checked={showName} onChange={(e) => setShowName(e.target.checked)} />
                Tampilkan nama saya kepada penerima (default: anonim)
              </label>
              {mode === "partial" && custom && amountError && <p className="mt-2 text-sm text-red-700">{amountError}</p>}
              <div className="mt-6 flex gap-3">
                <button className="btn-secondary flex-1" onClick={onClose}>
                  Batal
                </button>
                <button className="btn-primary flex-1" disabled={Boolean(amountError)} onClick={() => setStep("confirm")}>
                  Lanjut
                </button>
              </div>
            </>
          )}

          {step === "confirm" && (
            <>
              <h2 className="text-lg font-bold">Konfirmasi pembayaran</h2>
              <dl className="mt-4 space-y-2 rounded-2xl bg-sand p-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Jumlah</dt>
                  <dd className="font-bold">{rupiah(amount)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Dibayarkan ke</dt>
                  <dd className="text-right font-medium">Penagih terverifikasi</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-soft">Identitas Anda</dt>
                  <dd>{showName ? "Ditampilkan ke penerima" : "Anonim"}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-ink-mute">
                Dana dikirim langsung ke rekening penagih, bukan ke peminta bantuan, untuk memastikan bantuan tepat sasaran.
                <b> Ini pembayaran simulasi</b> — tidak ada uang sungguhan yang berpindah.
              </p>
              {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              <div className="mt-6 flex gap-3">
                <button className="btn-secondary flex-1" disabled={busy} onClick={() => setStep("choose")}>
                  Kembali
                </button>
                <button className="btn-primary flex-1" disabled={busy} onClick={pay}>
                  {busy ? "Memproses…" : `Bayar ${rupiah(amount)} (simulasi)`}
                </button>
              </div>
            </>
          )}

          {step === "done" && receipt && (
            <div className="text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-2xl">✓</div>
              <h2 className="mt-3 text-lg font-bold">
                {receipt.status === "PAID" ? "Tagihan kini lunas" : "Bantuan Anda tercatat"}
              </h2>
              <p className="mt-1 text-sm text-ink-soft">
                {rupiah(receipt.amount)} telah dibayarkan ke {receipt.payoutTo.toLowerCase()} ({receipt.payoutAccount}).
              </p>
              <div className="mt-4 text-left">
                <ProgressBar funded={receipt.amountFunded} total={receipt.amountFunded + receipt.remaining} />
              </div>
              <div className="mt-4 rounded-xl bg-sand px-3 py-2 font-mono text-xs text-ink-soft">Ref: {receipt.payoutRef}</div>
              <button className="btn-primary mt-6 w-full" onClick={finish}>
                Lanjut
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
