import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";

export const GET = handler(async () => {
  const me = await requireUser();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: me.id },
    select: { id: true, name: true, email: true, role: true, region: true, showNameToRecipients: true, flagged: true },
  });
  return json(user);
});

// Donatur: preferensi default untuk menampilkan nama ke penerima
export const PATCH = handler(async (req: Request) => {
  const me = await requireUser();
  const parsed = z.object({ showNameToRecipients: z.boolean() }).safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, "Data tidak valid.");
  await prisma.user.update({ where: { id: me.id }, data: parsed.data });
  return json({ ok: true });
});

export const dynamic = "force-dynamic";
