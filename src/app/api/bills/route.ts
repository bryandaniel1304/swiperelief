import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json, requireUser } from "@/lib/api";
import { audit, notify } from "@/lib/events";
import { CATEGORY_KEYS, LIMITS, REGIONS, type Category } from "@/lib/constants";
import { MIME_EXT, sniffMime } from "@/lib/bills";

export const runtime = "nodejs";

/** GET /api/bills — daftar tagihan milik debtor yang sedang masuk, beserta kontribusi masuk. */
export const GET = handler(async () => {
  const me = await requireUser("DEBTOR");
  const bills = await prisma.bill.findMany({
    where: { debtorId: me.id },
    orderBy: { createdAt: "desc" },
    include: {
      contributions: {
        orderBy: { createdAt: "desc" },
        include: { donor: { select: { name: true } }, thankYou: true },
      },
    },
  });
  // Jangan bocorkan path dokumen / hash ke klien; donatur ditampilkan anonim kecuali memilih tampil.
  return json(
    bills.map(({ documentPath, documentHash, duplicateOfId, verifiedById, contributions, ...b }) => ({
      ...b,
      hasDocument: Boolean(documentPath),
      contributions: contributions.map((c) => ({
        id: c.id,
        amount: c.amount,
        createdAt: c.createdAt,
        donorLabel: c.showName ? c.donor.name : "Donatur anonim",
        thankYou: c.thankYou ? { message: c.thankYou.message, createdAt: c.thankYou.createdAt } : null,
      })),
    })),
  );
});

const fieldsSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter").max(80),
  category: z.enum(CATEGORY_KEYS as [Category, ...Category[]]),
  amount: z.coerce
    .number()
    .int("Jumlah harus bilangan bulat")
    .min(LIMITS.MIN_BILL_AMOUNT, `Jumlah minimal Rp${LIMITS.MIN_BILL_AMOUNT.toLocaleString("id-ID")}`)
    .max(LIMITS.MAX_BILL_AMOUNT, `Jumlah maksimal Rp${LIMITS.MAX_BILL_AMOUNT.toLocaleString("id-ID")}`),
  creditorName: z.string().trim().min(3, "Nama penagih wajib diisi").max(120),
  creditorAccount: z.string().trim().min(5, "Nomor rekening/VA penagih wajib diisi").max(40),
  creditorRef: z.string().trim().max(60).optional().or(z.literal("")),
  region: z.enum(REGIONS),
  dueDate: z.string().optional().or(z.literal("")),
  story: z.string().trim().max(LIMITS.STORY_MAX).optional().or(z.literal("")),
  alias: z.string().trim().max(40).optional().or(z.literal("")),
  showFirstName: z.enum(["true", "false"]).default("false"),
  showStory: z.enum(["true", "false"]).default("true"),
  showRegion: z.enum(["true", "false"]).default("true"),
});

/** POST /api/bills — debtor mengunggah tagihan baru (multipart/form-data). Status awal: PENDING. */
export const POST = handler(async (req: Request) => {
  const me = await requireUser("DEBTOR");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (user.flagged) throw new ApiError(403, "Akun Anda sedang ditinjau. Silakan hubungi tim dukungan.");

  // Anti-penipuan #1: batas tagihan aktif per akun
  const activeCount = await prisma.bill.count({
    where: { debtorId: me.id, status: { in: ["PENDING", "ACTIVE"] } },
  });
  if (activeCount >= LIMITS.MAX_ACTIVE_BILLS_PER_ACCOUNT) {
    throw new ApiError(
      429,
      `Anda sudah memiliki ${activeCount} tagihan aktif/menunggu. Batasnya ${LIMITS.MAX_ACTIVE_BILLS_PER_ACCOUNT} per akun.`,
    );
  }

  const form = await req.formData().catch(() => null);
  if (!form) throw new ApiError(400, "Format data tidak valid.");
  const raw: Record<string, string> = {};
  form.forEach((v, k) => {
    if (typeof v === "string") raw[k] = v;
  });
  const parsed = fieldsSchema.safeParse(raw);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
  const f = parsed.data;

  let dueDate: Date | null = null;
  if (f.dueDate) {
    dueDate = new Date(f.dueDate);
    if (Number.isNaN(dueDate.getTime())) throw new ApiError(400, "Tanggal jatuh tempo tidak valid.");
  }

  // Validasi dokumen bukti
  const file = form.get("document");
  if (!(file instanceof File) || file.size === 0) throw new ApiError(400, "Bukti tagihan (PDF/gambar) wajib diunggah.");
  if (file.size > LIMITS.MAX_UPLOAD_BYTES) throw new ApiError(413, "Ukuran file maksimal 5 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime || !(LIMITS.ALLOWED_MIMES as readonly string[]).includes(mime)) {
    throw new ApiError(415, "File harus berupa PDF, PNG, JPG, atau WEBP.");
  }
  const hash = createHash("sha256").update(buf).digest("hex");

  // Anti-penipuan #2: deteksi duplikat (hash file identik, atau nomor invoice + penagih sama)
  const dupWhere = [{ documentHash: hash }] as Array<Record<string, unknown>>;
  if (f.creditorRef) dupWhere.push({ creditorRef: f.creditorRef, creditorName: f.creditorName });
  const duplicates = await prisma.bill.findMany({
    where: { OR: dupWhere, status: { notIn: ["REJECTED"] } },
    select: { id: true, debtorId: true },
  });
  if (duplicates.some((d) => d.debtorId === me.id)) {
    throw new ApiError(409, "Tagihan atau dokumen yang sama sudah pernah Anda unggah.");
  }
  const duplicateOfId = duplicates[0]?.id ?? null;

  // Simpan file di luar /public sehingga hanya bisa diambil lewat endpoint admin
  const uploadDir = path.join(process.cwd(), "uploads");
  await mkdir(uploadDir, { recursive: true });
  const fileName = `${randomUUID()}.${MIME_EXT[mime]}`;
  await writeFile(path.join(uploadDir, fileName), buf);

  const bill = await prisma.bill.create({
    data: {
      debtorId: me.id,
      title: f.title,
      category: f.category,
      amount: f.amount,
      creditorName: f.creditorName,
      creditorAccount: f.creditorAccount,
      creditorRef: f.creditorRef || null,
      region: f.region,
      dueDate,
      story: f.story || null,
      alias: f.alias || null,
      showFirstName: f.showFirstName === "true",
      showStory: f.showStory === "true",
      showRegion: f.showRegion === "true",
      documentPath: fileName,
      documentMime: mime,
      documentHash: hash,
      duplicateOfId,
    },
  });

  await audit("BILL_CREATED", "Bill", bill.id, { amount: bill.amount, category: bill.category }, me.id);
  if (duplicateOfId) {
    await audit("DUPLICATE_DETECTED", "Bill", bill.id, { duplicateOfId }, null);
  }
  // Beri tahu semua admin bahwa ada tagihan baru untuk ditinjau
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true } });
  await Promise.all(
    admins.map((a) =>
      notify(
        a.id,
        "NEW_REVIEW",
        duplicateOfId ? "Tagihan baru (indikasi duplikat)" : "Tagihan baru menunggu verifikasi",
        `${bill.title} — perlu ditinjau.`,
        `/admin?bill=${bill.id}`,
      ),
    ),
  );

  return json({ id: bill.id, status: bill.status, duplicateFlag: Boolean(duplicateOfId) }, 201);
});

export const dynamic = "force-dynamic";
