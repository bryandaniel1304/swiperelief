"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { CATEGORIES, CATEGORY_KEYS, REGIONS } from "@/lib/constants";
import type { CardData } from "@/components/BillCard";
import SwipeDeck from "@/components/SwipeDeck";
import PayModal from "@/components/PayModal";
import { Alert } from "@/components/ui";

const RANGES = [
  { key: "", label: "Semua jumlah", min: undefined, max: undefined },
  { key: "lt1", label: "< Rp1 jt", min: undefined, max: 1_000_000 },
  { key: "1-5", label: "Rp1–5 jt", min: 1_000_000, max: 5_000_000 },
  { key: "5-10", label: "Rp5–10 jt", min: 5_000_000, max: 10_000_000 },
  { key: "gt10", label: "> Rp10 jt", min: 10_000_000, max: undefined },
] as const;

export default function DonorDeckPage() {
  const [cats, setCats] = useState<string[]>([]);
  const [range, setRange] = useState("");
  const [region, setRegion] = useState("");
  const [cards, setCards] = useState<CardData[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [payCard, setPayCard] = useState<CardData | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const load = useCallback(async () => {
    const r = RANGES.find((x) => x.key === range)!;
    const qs = new URLSearchParams();
    if (cats.length) qs.set("category", cats.join(","));
    if (r.min) qs.set("min", String(r.min));
    if (r.max) qs.set("max", String(r.max));
    if (region) qs.set("region", region);
    try {
      const d = await api<{ cards: CardData[] }>(`/api/deck?${qs}`);
      setCards(d.cards);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [cats, range, region]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const swipe = (billId: string, action: "SKIP" | "SAVE") =>
    api("/api/swipes", { method: "POST", json: { billId, action } }).catch((e) => setError(e.message));

  async function resetSkipped() {
    const r = await api<{ reset: number }>("/api/swipes?action=SKIP", { method: "DELETE" });
    setToast(`${r.reset} kartu yang dilewati ditampilkan kembali`);
    load();
  }

  const toggleCat = (c: string) => setCats((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

  return (
    <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold">Jelajahi tagihan</h1>
          <p className="mt-1 text-sm text-ink-soft">Diurutkan menurut tenggat terdekat dan lama menunggu.</p>
        </div>
        <button className="btn-secondary w-full lg:hidden" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          {showFilters ? "Sembunyikan filter" : `Filter${cats.length || range || region ? " (aktif)" : ""}`}
        </button>
        <div className={`card space-y-5 p-5 ${showFilters ? "" : "hidden"} lg:block`}>
          <div>
            <div className="label">Kategori</div>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_KEYS.map((c) => (
                <button
                  key={c}
                  onClick={() => toggleCat(c)}
                  className={`chip border ${cats.includes(c) ? "border-brand-500 bg-brand-50 text-brand-800" : "border-sand-dark bg-white text-ink-soft"}`}
                  aria-pressed={cats.includes(c)}
                >
                  {CATEGORIES[c].icon} {CATEGORIES[c].label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="label" htmlFor="range">Rentang jumlah</label>
            <select id="range" className="input" value={range} onChange={(e) => setRange(e.target.value)}>
              {RANGES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="region">Wilayah</label>
            <select id="region" className="input" value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">Semua wilayah</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          {(cats.length > 0 || range || region) && (
            <button className="btn-ghost w-full text-xs" onClick={() => { setCats([]); setRange(""); setRegion(""); }}>
              Hapus semua filter
            </button>
          )}
        </div>
        <div className="card hidden p-5 text-xs text-ink-soft lg:block">
          <b className="text-ink">Privasi penerima.</b> Kartu hanya menampilkan informasi yang dipilih oleh peminta bantuan.
          Dokumen tagihan hanya dapat dilihat oleh tim verifikasi.
        </div>
      </aside>

      <section className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        {cards === null ? (
          <div className="mx-auto h-[540px] w-full max-w-sm animate-pulse rounded-3xl bg-sand-dark" />
        ) : (
          <>
            <div className="text-center text-sm text-ink-soft" data-testid="deck-count">
              {cards.length} tagihan terverifikasi sesuai filter
            </div>
            <SwipeDeck
              cards={cards}
              removeId={removeId}
              onSkip={(c) => swipe(c.id, "SKIP")}
              onSave={(c) => {
                swipe(c.id, "SAVE");
                setToast("Disimpan ke daftar Anda");
              }}
              onHelp={(c) => setPayCard(c)}
            />
            <div className="text-center">
              <button className="btn-ghost text-xs" onClick={resetSkipped}>
                ↺ Tampilkan lagi kartu yang dilewati
              </button>
            </div>
          </>
        )}
      </section>

      <PayModal
        card={payCard}
        onClose={() => setPayCard(null)}
        onPaid={(r) => {
          const id = payCard!.id;
          setPayCard(null);
          setRemoveId(id);
          setToast(r.status === "PAID" ? "Terima kasih — tagihan kini lunas" : "Terima kasih — bantuan Anda tercatat");
        }}
      />

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-card" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
