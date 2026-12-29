import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { LIMITS } from "@/lib/constants";

/** GET /api/admin/bills/:id — detail lengkap untuk verifikasi (termasuk data penagih & sinyal risiko). */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  await requireUser("ADMIN");
  const bill = await prisma.bill.findUnique({
    where: { id: params.id },
    include: {
      debtor: { select: { id: true, name: true, email: true, flagged: true, createdAt: true, region: true } },
      verifiedBy: { select: { name: true } },
      contributions: {
        orderBy: { createdAt: "desc" },
        include: { donor: { select: { name: true, email: true } } },
      },
    },
  });
  if (!bill) throw new ApiError(404, "Tagihan tidak ditemukan.");

  const [debtorBills, duplicateOf, sameHash, audit] = await Promise.all([
    prisma.bill.groupBy({ by: ["status"], where: { debtorId: bill.debtorId }, _count: true }),
    bill.duplicateOfId
      ? prisma.bill.findUnique({
          where: { id: bill.duplicateOfId },
          select: { id: true, title: true, status: true, debtor: { select: { name: true, email: true } } },
        })
      : null,
    prisma.bill.count({ where: { documentHash: bill.documentHash, id: { not: bill.id } } }),
    prisma.auditLog.findMany({
      where: { entityType: "Bill", entityId: bill.id },
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { name: true, role: true } } },
    }),
  ]);

  const activeOrPending = debtorBills
    .filter((g) => g.status === "PENDING" || g.status === "ACTIVE")
    .reduce((s, g) => s + g._count, 0);

  const signals: string[] = [];
  if (duplicateOf || sameHash > 0) signals.push("Dokumen/nomor tagihan identik dengan tagihan lain.");
  if (bill.debtor.flagged) signals.push("Akun debtor pernah ditandai penipuan.");
  if (activeOrPending >= LIMITS.MAX_ACTIVE_BILLS_PER_ACCOUNT) signals.push("Debtor mencapai batas tagihan aktif.");
  if (!bill.creditorRef) signals.push("Nomor invoice penagih tidak diisi.");
  if (bill.dueDate && bill.dueDate.getTime() < Date.now() - 90 * 86_400_000)
    signals.push("Tanggal jatuh tempo sudah lewat lebih dari 90 hari.");

  const { documentPath, documentHash, ...rest } = bill;
  return json({
    ...rest,
    documentUrl: `/api/admin/bills/${bill.id}/document`,
    documentHashShort: documentHash.slice(0, 12),
    debtorStats: Object.fromEntries(debtorBills.map((g) => [g.status, g._count])),
    duplicateOf,
    signals,
    audit: audit.map((a) => ({ ...a, details: JSON.parse(a.details) })),
  });
});

export const dynamic = "force-dynamic";
