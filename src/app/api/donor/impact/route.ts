import { prisma } from "@/lib/prisma";
import { handler, json, requireUser } from "@/lib/api";
import { CATEGORIES, type Category } from "@/lib/constants";

/** GET /api/donor/impact — ringkasan dampak & riwayat bantuan donatur. */
export const GET = handler(async () => {
  const me = await requireUser("DONOR");
  const contributions = await prisma.contribution.findMany({
    where: { donorId: me.id },
    orderBy: { createdAt: "desc" },
    include: {
      bill: {
        select: {
          id: true, title: true, category: true, region: true, showRegion: true,
          amount: true, amountFunded: true, status: true, debtorId: true,
        },
      },
      thankYou: { select: { message: true, createdAt: true } },
    },
  });

  const totalGiven = contributions.reduce((s, c) => s + c.amount, 0);
  const billIds = new Set(contributions.map((c) => c.bill.id));
  const people = new Set(contributions.map((c) => c.bill.debtorId));
  const billsPaidOff = new Set(contributions.filter((c) => c.bill.status === "PAID").map((c) => c.bill.id));

  const byCategory: Record<string, number> = {};
  for (const c of contributions) byCategory[c.bill.category] = (byCategory[c.bill.category] ?? 0) + c.amount;

  return json({
    summary: {
      totalGiven,
      peopleHelped: people.size,
      billsSupported: billIds.size,
      billsPaidOff: billsPaidOff.size,
      contributions: contributions.length,
      thankYous: contributions.filter((c) => c.thankYou).length,
    },
    byCategory: Object.entries(byCategory)
      .map(([k, v]) => ({ category: k, label: CATEGORIES[k as Category]?.label ?? k, amount: v }))
      .sort((a, b) => b.amount - a.amount),
    history: contributions.map((c) => ({
      id: c.id,
      amount: c.amount,
      createdAt: c.createdAt,
      payoutRef: c.payoutRef,
      showName: c.showName,
      bill: {
        id: c.bill.id,
        title: c.bill.title,
        category: c.bill.category,
        region: c.bill.showRegion ? c.bill.region : "Indonesia",
        status: c.bill.status,
        percent: Math.min(100, Math.round((c.bill.amountFunded / c.bill.amount) * 100)),
      },
      thankYou: c.thankYou,
    })),
  });
});

export const dynamic = "force-dynamic";
