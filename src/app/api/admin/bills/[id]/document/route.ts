import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, requireUser } from "@/lib/api";
import { audit } from "@/lib/events";

export const runtime = "nodejs";

/** GET /api/admin/bills/:id/document — dokumen bukti. HANYA admin; setiap akses dicatat di log audit. */
export const GET = handler(async (_req: Request, { params }: { params: { id: string } }) => {
  const me = await requireUser("ADMIN");
  const bill = await prisma.bill.findUnique({
    where: { id: params.id },
    select: { documentPath: true, documentMime: true },
  });
  if (!bill) throw new ApiError(404, "Dokumen tidak ditemukan.");
  const safeName = path.basename(bill.documentPath); // cegah path traversal
  const buf = await readFile(path.join(process.cwd(), "uploads", safeName)).catch(() => null);
  if (!buf) throw new ApiError(404, "File dokumen tidak ditemukan di server.");
  await audit("DOCUMENT_VIEWED", "Bill", params.id, {}, me.id);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": bill.documentMime,
      "Content-Disposition": `inline; filename="bukti-${params.id}.${safeName.split(".").pop()}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const dynamic = "force-dynamic";
