import { prisma } from "@/lib/prisma";
import { handler, json, requireUser } from "@/lib/api";

/** GET /api/admin/audit?action=PAYMENT&take=100 — log audit (terbaru dulu). */
export const GET = handler(async (req: Request) => {
  await requireUser("ADMIN");
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  const take = Math.min(500, Number(url.searchParams.get("take")) || 100);
  const logs = await prisma.auditLog.findMany({
    where: action ? { action } : {},
    orderBy: { createdAt: "desc" },
    take,
    include: { actor: { select: { name: true, role: true } } },
  });
  return json(logs.map((l) => ({ ...l, details: JSON.parse(l.details) })));
});

export const dynamic = "force-dynamic";
