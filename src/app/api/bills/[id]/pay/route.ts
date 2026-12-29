import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { audit, notify } from "@/lib/events";
import { maskCreditorAccount } from "@/lib/bills";
import { LIMITS } from "@/lib/constants";
import { rupiah } from "@/lib/format";

const schema = z.object({
  amount: z.number().int().positive(),
  showName: z.boolean().default(false),
});

/**
 * POST /api/bills/:id/pay — pelunasan penuh/sebagian (PEMBAYARAN SIMULASI).
 * Dana "ditransfer" langsung ke rekening penagih, BUKAN ke debtor.
 * Semua langkah berjalan dalam satu transaksi dan tercatat di log audit.
 */
export const POST = handler(async (req: Request, { params }: { params: { id: string } }) => {
  const me = await requireUser("DONOR");
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, "Jumlah pembayaran tidak valid.");
  const { amount, showName } = parsed.data;

  const result = await prisma.$transaction(async (tx) => {
    const bill = await tx.bill.findUnique({
      where: { id: params.id },
      include: { debtor: { select: { id: true, flagged: true } } },
    });
    if (!bill || bill.debtor.flagged) throw new ApiError(404, "Tagihan tidak ditemukan.");
    if (bill.status === "PAID") throw new ApiError(409, "Tagihan ini sudah lunas. Terima kasih atas niat baik Anda.");
    if (bill.status !== "ACTIVE") throw new ApiError(409, "Tagihan ini sedang tidak menerima bantuan.");

    const remaining = bill.amount - bill.amountFunded;
    const minAllowed = Math.min(LIMITS.MIN_CONTRIBUTION, remaining);
    if (amount < minAllowed) throw new ApiError(400, `Jumlah minimal ${rupiah(minAllowed)}.`);
    if (amount > remaining) throw new ApiError(400, `Jumlah melebihi sisa tagihan (${rupiah(remaining)}).`);

    const newFunded = bill.amountFunded + amount;
    const isPaidOff = newFunded >= bill.amount;

    // Optimistic concurrency: hanya berhasil jika amountFunded belum berubah sejak dibaca
    const upd = await tx.bill.updateMany({
      where: { id: bill.id, status: "ACTIVE", amountFunded: bill.amountFunded },
      data: { amountFunded: newFunded, ...(isPaidOff ? { status: "PAID", paidAt: new Date() } : {}) },
    });
    if (upd.count !== 1) throw new ApiError(409, "Tagihan baru saja diperbarui donatur lain. Silakan coba lagi.");

    // --- MOCK PAYMENT GATEWAY: anggap transfer ke penagih langsung berhasil ---
    const payoutRef = `SR-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const contribution = await tx.contribution.create({
      data: { billId: bill.id, donorId: me.id, amount, showName, payoutTo: bill.creditorName, payoutRef },
    });

    await tx.swipe.upsert({
      where: { donorId_billId: { donorId: me.id, billId: bill.id } },
      create: { donorId: me.id, billId: bill.id, action: "HELP" },
      update: { action: "HELP" },
    });

    await audit(
      "PAYMENT",
      "Bill",
      bill.id,
      {
        contributionId: contribution.id,
        amount,
        payoutRef,
        payoutTo: bill.creditorName,
        creditorAccount: maskCreditorAccount(bill.creditorAccount),
        fundedBefore: bill.amountFunded,
        fundedAfter: newFunded,
        mock: true,
      },
      me.id,
      tx,
    );

    await notify(
      bill.debtorId,
      "CONTRIBUTION",
      "Ada bantuan untuk tagihan Anda",
      `${rupiah(amount)} telah dibayarkan langsung ke ${bill.creditorName} untuk "${bill.title}".`,
      "/debtor",
      tx,
    );

    if (isPaidOff) {
      await audit("BILL_PAID", "Bill", bill.id, { total: bill.amount }, me.id, tx);
      await notify(
        bill.debtorId,
        "BILL_PAID",
        "Tagihan Anda telah lunas",
        `"${bill.title}" sudah lunas sepenuhnya. Anda dapat mengirim pesan terima kasih kepada para donatur.`,
        "/debtor",
        tx,
      );
      const donors = await tx.contribution.findMany({
        where: { billId: bill.id },
        distinct: ["donorId"],
        select: { donorId: true },
      });
      for (const d of donors) {
        await notify(
          d.donorId,
          "BILL_PAID",
          "Tagihan yang Anda bantu telah lunas",
          `"${bill.title}" kini lunas berkat bantuan bersama.`,
          "/donor/impact",
          tx,
        );
      }
    }

    return {
      contributionId: contribution.id,
      payoutRef,
      amount,
      payoutTo: "Penagih terverifikasi",
      payoutAccount: maskCreditorAccount(bill.creditorAccount),
      status: isPaidOff ? "PAID" : "ACTIVE",
      amountFunded: newFunded,
      remaining: bill.amount - newFunded,
      percent: Math.min(100, Math.round((newFunded / bill.amount) * 100)),
    };
  });

  return json(result, 201);
});

export const dynamic = "force-dynamic";
