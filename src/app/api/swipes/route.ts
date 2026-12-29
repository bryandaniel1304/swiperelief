import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { toPublicCard } from "@/lib/bills";

/** GET /api/swipes?action=SAVE — daftar kartu yang disimpan donatur (swipe ke atas). */
export const GET = handler(async (req: Request) => {
  const me = await requireUser("DONOR");
  const action = new URL(req.url).searchParams.get("action") ?? "SAVE";
  const swipes = await prisma.swipe.findMany({
    where: { donorId: me.id, action },
    orderBy: { createdAt: "desc" },
    include: { bill: { include: { debtor: { select: { name: true, flagged: true } } } } },
  });
  return json(
    swipes
      .filter((s) => !s.bill.debtor.flagged && ["ACTIVE", "PAID"].includes(s.bill.status))
      .map((s) => ({ savedAt: s.createdAt, card: toPublicCard(s.bill) })),
  );
});

const schema = z.object({ billId: z.string().min(1), action: z.enum(["SKIP", "SAVE", "UNSAVE"]) });

/** POST /api/swipes — catat swipe kiri (SKIP) / atas (SAVE) / hapus dari simpanan (UNSAVE). */
export const POST = handler(async (req: Request) => {
  const me = await requireUser("DONOR");
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, "Data swipe tidak valid.");
  const { billId, action } = parsed.data;
  const bill = await prisma.bill.findUnique({ where: { id: billId }, select: { status: true } });
  if (!bill || !["ACTIVE", "PAID"].includes(bill.status)) throw new ApiError(404, "Tagihan tidak ditemukan.");
  if (action === "UNSAVE") {
    await prisma.swipe.deleteMany({ where: { donorId: me.id, billId, action: "SAVE" } });
    return json({ ok: true });
  }
  await prisma.swipe.upsert({
    where: { donorId_billId: { donorId: me.id, billId } },
    create: { donorId: me.id, billId, action },
    update: { action, createdAt: new Date() },
  });
  return json({ ok: true });
});

/** DELETE /api/swipes?action=SKIP — tampilkan kembali kartu yang pernah dilewati. */
export const DELETE = handler(async (req: Request) => {
  const me = await requireUser("DONOR");
  const action = new URL(req.url).searchParams.get("action") ?? "SKIP";
  if (action !== "SKIP") throw new ApiError(400, "Hanya kartu yang dilewati yang dapat diatur ulang.");
  const r = await prisma.swipe.deleteMany({ where: { donorId: me.id, action: "SKIP" } });
  return json({ reset: r.count });
});

export const dynamic = "force-dynamic";
