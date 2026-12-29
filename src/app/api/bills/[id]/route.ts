import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { audit } from "@/lib/events";
import { LIMITS } from "@/lib/constants";

const schema = z.object({
  alias: z.string().trim().max(40).nullable().optional(),
  story: z.string().trim().max(LIMITS.STORY_MAX).nullable().optional(),
  showFirstName: z.boolean().optional(),
  showStory: z.boolean().optional(),
  showRegion: z.boolean().optional(),
});

/** PATCH /api/bills/:id — debtor mengatur sendiri apa yang ditampilkan di kartunya. */
export const PATCH = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const me = await requireUser("DEBTOR");
  const bill = await prisma.bill.findUnique({ where: { id: params.id } });
  if (!bill || bill.debtorId !== me.id) throw new ApiError(404, "Tagihan tidak ditemukan.");
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
  const data = { ...parsed.data };
  // Isi cerita sudah ditinjau admin saat verifikasi, jadi hanya boleh diubah selama masih PENDING.
  // Pengaturan tampil/sembunyi tetap bisa diubah kapan saja.
  if (data.story !== undefined && bill.status !== "PENDING" && data.story !== bill.story) {
    throw new ApiError(400, "Cerita hanya dapat diubah selama tagihan menunggu verifikasi.");
  }
  if (data.alias === "") data.alias = null;
  if (data.story === "") data.story = null;
  const updated = await prisma.bill.update({ where: { id: bill.id }, data });
  await audit("PRIVACY_UPDATED", "Bill", bill.id, data, me.id);
  return json({
    id: updated.id,
    alias: updated.alias,
    story: updated.story,
    showFirstName: updated.showFirstName,
    showStory: updated.showStory,
    showRegion: updated.showRegion,
  });
});

export const dynamic = "force-dynamic";
