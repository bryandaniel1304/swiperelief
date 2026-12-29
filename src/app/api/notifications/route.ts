import { prisma } from "@/lib/prisma";
import { handler, json, requireUser } from "@/lib/api";

/** GET /api/notifications — 30 notifikasi terbaru + jumlah belum dibaca. */
export const GET = handler(async () => {
  const me = await requireUser();
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.notification.count({ where: { userId: me.id, read: false } }),
  ]);
  return json({ items, unread });
});

/** PATCH /api/notifications — tandai semua sebagai sudah dibaca. */
export const PATCH = handler(async () => {
  const me = await requireUser();
  await prisma.notification.updateMany({ where: { userId: me.id, read: false }, data: { read: true } });
  return json({ ok: true });
});

export const dynamic = "force-dynamic";
