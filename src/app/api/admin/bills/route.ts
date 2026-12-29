import { prisma } from "@/lib/prisma";
import { handler, json, requireUser } from "@/lib/api";
import { BILL_STATUS } from "@/lib/constants";

/** GET /api/admin/bills?status=PENDING — antrean tinjauan admin + statistik ringkas. */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN");
  const status = new URL(req.url).searchParams.get("status") ?? "PENDING";
  const where = status === "ALL" ? {} : { status };
  const [bills, grouped, flaggedUsers] = await Promise.all([
    prisma.bill.findMany({
      where,
      orderBy: status === "PENDING" ? { createdAt: "asc" } : { updatedAt: "desc" },
      include: {
        debtor: { select: { id: true, name: true, email: true, flagged: true } },
        _count: { select: { contributions: true } },
      },
    }),
    prisma.bill.groupBy({ by: ["status"], _count: true, _sum: { amountFunded: true } }),
    prisma.user.count({ where: { flagged: true } }),
  ]);
  const counts = Object.fromEntries(Object.keys(BILL_STATUS).map((k) => [k, 0])) as Record<string, number>;
  let totalFunded = 0;
  for (const g of grouped) {
    counts[g.status] = g._count;
    totalFunded += g._sum.amountFunded ?? 0;
  }
  return json({
    counts,
    totalFunded,
    flaggedUsers,
    bills: bills.map(({ documentPath, documentHash, ...b }) => ({ ...b, hasDocument: Boolean(documentPath) })),
  });
});

export const dynamic = "force-dynamic";
