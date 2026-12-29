"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import BillCard, { type CardData } from "@/components/BillCard";
import PayModal from "@/components/PayModal";
import { Alert, Empty, StatusBadge } from "@/components/ui";

type Saved = { savedAt: string; card: CardData & { status: string } };

export default function SavedPage() {
  const [items, setItems] = useState<Saved[] | null>(null);
  const [payCard, setPayCard] = useState<CardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => api<Saved[]>("/api/swipes?action=SAVE").then(setItems).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function unsave(id: string) {
    await api("/api/swipes", { method: "POST", json: { billId: id, action: "UNSAVE" } });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Tagihan yang disimpan</h1>
        <p className="mt-1 text-sm text-ink-soft">Kartu yang Anda geser ke atas untuk dipertimbangkan nanti.</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {items?.length === 0 && <Empty title="Belum ada tagihan yang disimpan">Geser kartu ke atas di halaman Jelajahi untuk menyimpannya di sini.</Empty>}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {items?.map(({ card }) => (
          <div key={card.id} className="flex flex-col gap-3">
            <div className="h-[480px]"><BillCard card={card} /></div>
            <div className="flex items-center gap-2">
              {card.status === "PAID" ? (
                <StatusBadge status="PAID" />
              ) : (
                <button className="btn-primary flex-1" onClick={() => setPayCard(card)}>Bantu lunasi</button>
              )}
              <button className="btn-secondary" onClick={() => unsave(card.id)}>Hapus</button>
            </div>
          </div>
        ))}
      </div>
      <PayModal card={payCard} onClose={() => setPayCard(null)} onPaid={() => { setPayCard(null); load(); }} />
    </div>
  );
}
