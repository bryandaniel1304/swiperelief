import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { audit, notify } from "@/lib/events";
import { maskSensitive } from "@/lib/bills";
import { LIMITS } from "@/lib/constants";

const schema = z.object({ message: z.string().trim().min(2, "Pesan terlalu pendek").max(LIMITS.THANK_YOU_MAX) });

/** POST /api/contributions/:id/thanks — debtor mengirim pesan terima kasih (opsional, satu per kontribusi). */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const me = await requireUser("DEBTOR");
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);

  const c = await prisma.contribution.findUnique({
    where: { id: params.id },
    include: { bill: { select: { id: true, debtorId: true, title: true } }, thankYou: true },
  });
  if (!c || c.bill.debtorId !== me.id) throw new ApiError(404, "Kontribusi tidak ditemukan.");
  if (c.thankYou) throw new ApiError(409, "Pesan terima kasih untuk bantuan ini sudah terkirim.");

  // Samarkan kontak pribadi agar kedua pihak tetap anonim
  const message = maskSensitive(parsed.data.message);
  const ty = await prisma.thankYou.create({
    data: { contributionId: c.id, billId: c.bill.id, fromUserId: me.id, toUserId: c.donorId, message },
  });
  await notify(c.donorId, "THANK_YOU", "Anda menerima pesan terima kasih", message, "/donor/impact");
  await audit("THANK_YOU_SENT", "Contribution", c.id, { length: message.length }, me.id);
  return json({ id: ty.id, message }, 201);
});

export const dynamic = "force-dynamic";
