import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { audit, notify } from "@/lib/events";

const schema = z.object({
  action: z.enum(["VERIFY", "REJECT", "FRAUD"]),
  note: z.string().trim().max(500).optional(),
});

/**
 * POST /api/admin/bills/:id/review
 *  VERIFY: PENDING → ACTIVE (tayang di deck donatur)
 *  REJECT: PENDING → REJECTED (wajib catatan)
 *  FRAUD : PENDING/ACTIVE → FRAUD + akun debtor ditandai (semua kartunya disembunyikan dari deck)
 */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const me = await requireUser("ADMIN");
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, "Tindakan tidak valid.");
  const { action, note } = parsed.data;

  const bill = await prisma.bill.findUnique({ where: { id: params.id } });
  if (!bill) throw new ApiError(404, "Tagihan tidak ditemukan.");

  if (action === "VERIFY") {
    if (bill.status !== "PENDING") throw new ApiError(409, "Hanya tagihan berstatus menunggu yang dapat diverifikasi.");
    await prisma.$transaction(async (tx) => {
      await tx.bill.update({
        where: { id: bill.id },
        data: { status: "ACTIVE", verifiedAt: new Date(), verifiedById: me.id, adminNote: note || null },
      });
      await audit("BILL_VERIFIED", "Bill", bill.id, { note: note || null }, me.id, tx);
      await notify(
        bill.debtorId,
        "BILL_VERIFIED",
        "Tagihan Anda sudah terverifikasi",
        `"${bill.title}" kini dapat dilihat oleh donatur. Identitas Anda tetap disamarkan sesuai pengaturan.`,
        "/debtor",
        tx,
      );
    });
  } else if (action === "REJECT") {
    if (bill.status !== "PENDING") throw new ApiError(409, "Hanya tagihan berstatus menunggu yang dapat ditolak.");
    if (!note) throw new ApiError(400, "Mohon isi alasan agar debtor dapat memperbaiki pengajuannya.");
    await prisma.$transaction(async (tx) => {
      await tx.bill.update({ where: { id: bill.id }, data: { status: "REJECTED", adminNote: note } });
      await audit("BILL_REJECTED", "Bill", bill.id, { note }, me.id, tx);
      await notify(bill.debtorId, "BILL_REJECTED", "Pengajuan belum dapat disetujui", `"${bill.title}": ${note}`, "/debtor", tx);
    });
  } else {
    if (!["PENDING", "ACTIVE"].includes(bill.status)) {
      throw new ApiError(409, "Tagihan yang sudah lunas/ditolak tidak dapat ditandai.");
    }
    await prisma.$transaction(async (tx) => {
      const contributions = await tx.contribution.findMany({ where: { billId: bill.id }, select: { id: true, amount: true } });
      await tx.bill.update({ where: { id: bill.id }, data: { status: "FRAUD", adminNote: note || "Ditandai penipuan" } });
      await tx.user.update({ where: { id: bill.debtorId }, data: { flagged: true } });
      await audit(
        "BILL_FRAUD",
        "Bill",
        bill.id,
        {
          note: note || null,
          debtorFlagged: bill.debtorId,
          // Pada produksi: kontribusi ini perlu ditahan/di-refund melalui payment gateway
          contributionsToReview: contributions,
        },
        me.id,
        tx,
      );
      await notify(
        bill.debtorId,
        "BILL_REJECTED",
        "Tagihan Anda sedang ditinjau ulang",
        `"${bill.title}" untuk sementara tidak ditayangkan. Tim kami akan menghubungi Anda.`,
        "/debtor",
        tx,
      );
    });
  }

  const updated = await prisma.bill.findUniqueOrThrow({ where: { id: bill.id }, select: { id: true, status: true } });
  return json(updated);
});

export const dynamic = "force-dynamic";
