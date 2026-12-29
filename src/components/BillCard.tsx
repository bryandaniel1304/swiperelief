import { CATEGORIES, type Category } from "@/lib/constants";
import { daysUntil, rupiah } from "@/lib/format";
import { ProgressBar } from "./ui";

export type CardData = {
  id: string;
  title: string;
  category: string;
  amount: number;
  amountFunded: number;
  remaining: number;
  region: string;
  story: string | null;
  displayName: string;
  dueDate: string | Date | null;
  status?: string;
};

function dueLabel(d: CardData["dueDate"]) {
  const days = daysUntil(d);
  if (days === null) return null;
  if (days < 0) return "Melewati jatuh tempo";
  if (days === 0) return "Jatuh tempo hari ini";
  return `Jatuh tempo ${days} hari lagi`;
}

/** Tampilan kartu tagihan untuk donatur (juga dipakai sebagai pratinjau oleh debtor). */
export default function BillCard({ card, preview = false }: { card: CardData; preview?: boolean }) {
  const cat = CATEGORIES[card.category as Category] ?? CATEGORIES.OTHER;
  const due = dueLabel(card.dueDate);
  const days = daysUntil(card.dueDate);
  return (
    <article className="flex h-full select-none flex-col overflow-hidden rounded-3xl border border-sand-dark bg-white shadow-card">
      <div className="relative bg-gradient-to-br from-brand-600 to-brand-800 px-6 pb-6 pt-5 text-white">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="chip bg-white/15 text-white">
            <span aria-hidden>{cat.icon}</span> {cat.label}
          </span>
          <span className="chip bg-white/15 text-white">📍 {card.region}</span>
        </div>
        <div className="mt-5 text-xs uppercase tracking-wider text-brand-100">Sisa tagihan</div>
        <div className="text-4xl font-extrabold tracking-tight">{rupiah(card.remaining)}</div>
        <div className="mt-1 text-xs text-brand-100">dari total {rupiah(card.amount)}</div>
      </div>
      <div className="flex flex-1 flex-col gap-4 px-6 py-5">
        <div>
          <h3 className="text-lg font-bold leading-snug">{card.title}</h3>
          <div className="mt-1 text-sm text-ink-mute">oleh {card.displayName}</div>
        </div>
        {card.story ? (
          <p className="line-clamp-5 text-sm leading-relaxed text-ink-soft">“{card.story}”</p>
        ) : (
          <p className="text-sm italic text-ink-mute">Peminta bantuan memilih untuk tidak menampilkan cerita.</p>
        )}
        <div className="mt-auto space-y-3">
          {card.amountFunded > 0 && <ProgressBar funded={card.amountFunded} total={card.amount} />}
          <div className="flex flex-wrap gap-2 text-xs">
            {due && (
              <span className={`chip ${days !== null && days <= 7 ? "bg-amber-100 text-amber-800" : "bg-sand text-ink-soft"}`}>
                ⏱ {due}
              </span>
            )}
            {!preview && <span className="chip bg-brand-50 text-brand-700">✓ Terverifikasi admin</span>}
            <span className="chip bg-sand text-ink-soft">Dibayar langsung ke penagih</span>
          </div>
        </div>
      </div>
    </article>
  );
}
