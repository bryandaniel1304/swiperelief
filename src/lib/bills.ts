import type { Bill } from "@prisma/client";
import { CATEGORIES, type Category } from "./constants";

/**
 * Samarkan detail sensitif dalam teks bebas (cerita) sebelum ditampilkan ke donatur:
 * nomor panjang (NIK/HP/rekening), email, dan URL.
 */
export function maskSensitive(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email disamarkan]")
    .replace(/https?:\/\/\S+/g, "[tautan disamarkan]")
    .replace(/(\+?\d[\d\s-]{7,}\d)/g, "[nomor disamarkan]");
}

export function displayNameFor(bill: Pick<Bill, "alias" | "showFirstName">, debtorName: string): string {
  if (bill.alias && bill.alias.trim()) return bill.alias.trim();
  if (bill.showFirstName) return debtorName.trim().split(/\s+/)[0];
  return "Anonim";
}

export function maskCreditorAccount(acc: string): string {
  const tail = acc.replace(/\D/g, "").slice(-4);
  return tail ? `••••${tail}` : "••••";
}

/** Bentuk kartu yang aman untuk donatur — TIDAK memuat data penagih, dokumen, maupun identitas debtor. */
export function toPublicCard(bill: Bill & { debtor: { name: string } }) {
  const remaining = Math.max(0, bill.amount - bill.amountFunded);
  return {
    id: bill.id,
    title: bill.title,
    category: bill.category as Category,
    categoryLabel: CATEGORIES[bill.category as Category]?.label ?? "Lainnya",
    amount: bill.amount,
    amountFunded: bill.amountFunded,
    remaining,
    percent: Math.min(100, Math.round((bill.amountFunded / bill.amount) * 100)),
    region: bill.showRegion ? bill.region : "Indonesia",
    story: bill.showStory && bill.story ? maskSensitive(bill.story) : null,
    displayName: displayNameFor(bill, bill.debtor.name),
    dueDate: bill.dueDate,
    verifiedAt: bill.verifiedAt,
    status: bill.status,
  };
}
export type PublicCard = ReturnType<typeof toPublicCard>;

/**
 * Urutan kartu berdasarkan KEBUTUHAN & WAKTU, bukan popularitas:
 *  1) tagihan yang jatuh tempo ≤ 14 hari (atau sudah lewat) didahulukan, diurutkan dari tenggat terdekat;
 *  2) sisanya diurutkan dari yang paling lama menunggu sejak diverifikasi.
 * Jumlah donatur/"like" TIDAK pernah dipakai sebagai faktor.
 */
export function sortByNeed<T extends { dueDate: Date | null; verifiedAt: Date | null; createdAt: Date }>(
  bills: T[],
): T[] {
  const now = Date.now();
  const urgentWindow = 14 * 86_400_000;
  const isUrgent = (b: T) => b.dueDate !== null && b.dueDate.getTime() - now <= urgentWindow;
  const waitingSince = (b: T) => (b.verifiedAt ?? b.createdAt).getTime();
  return [...bills].sort((a, b) => {
    const ua = isUrgent(a), ub = isUrgent(b);
    if (ua !== ub) return ua ? -1 : 1;
    if (ua && ub) return a.dueDate!.getTime() - b.dueDate!.getTime();
    return waitingSince(a) - waitingSince(b);
  });
}

/** Deteksi tipe file dari magic bytes — jangan percaya MIME dari klien. */
export function sniffMime(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 4).toString("latin1") === "%PDF") return "application/pdf";
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString("latin1") === "PNG") return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP")
    return "image/webp";
  return null;
}

export const MIME_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
