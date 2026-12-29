import { prisma } from "@/lib/prisma";
import { handler, json, requireUser } from "@/lib/api";
import { sortByNeed, toPublicCard } from "@/lib/bills";
import { CATEGORY_KEYS, REGIONS } from "@/lib/constants";

/**
 * GET /api/deck?category=MEDICAL,RENT&min=100000&max=5000000&region=Jawa%20Barat
 * Tumpukan kartu untuk donatur: hanya tagihan ACTIVE yang sudah diverifikasi,
 * belum dilewati/disimpan/dibantu penuh oleh donatur ini, diurutkan menurut kebutuhan & waktu.
 */
export const GET = handler(async (req: Request) => {
  const me = await requireUser("DONOR");
  const url = new URL(req.url);
  const categories = (url.searchParams.get("category") ?? "")
    .split(",")
    .filter((c) => (CATEGORY_KEYS as string[]).includes(c));
  const regions = (url.searchParams.get("region") ?? "")
    .split(",")
    .filter((r) => (REGIONS as readonly string[]).includes(r));
  const min = Number(url.searchParams.get("min")) || undefined;
  const max = Number(url.searchParams.get("max")) || undefined;

  const swiped = await prisma.swipe.findMany({
    where: { donorId: me.id, action: { in: ["SKIP", "SAVE", "HELP"] } },
    select: { billId: true },
  });

  const bills = await prisma.bill.findMany({
    where: {
      status: "ACTIVE",
      debtor: { flagged: false },
      id: { notIn: swiped.map((s) => s.billId) },
      ...(categories.length ? { category: { in: categories } } : {}),
      // Wilayah yang disembunyikan debtor tidak ikut difilter agar tidak membocorkan lokasinya
      ...(regions.length ? { region: { in: regions }, showRegion: true } : {}),
      ...(min || max ? { amount: { ...(min ? { gte: min } : {}), ...(max ? { lte: max } : {}) } } : {}),
    },
    include: { debtor: { select: { name: true } } },
  });

  const cards = sortByNeed(bills).map(toPublicCard);
  return json({ cards, total: cards.length });
});

export const dynamic = "force-dynamic";
