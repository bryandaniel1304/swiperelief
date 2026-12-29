import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, handler, json } from "@/lib/api";
import { audit } from "@/lib/events";
import { REGIONS } from "@/lib/constants";

const schema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(80),
  email: z.string().trim().toLowerCase().email("Email tidak valid"),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(100),
  role: z.enum(["DEBTOR", "DONOR"]), // akun admin tidak bisa dibuat lewat pendaftaran publik
  region: z.enum(REGIONS).optional(),
});

export const POST = handler(async (req: Request) => {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message);
  const { name, email, password, role, region } = parsed.data;
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) throw new ApiError(409, "Email sudah terdaftar.");
  const user = await prisma.user.create({
    data: { name, email, role, region, passwordHash: await bcrypt.hash(password, 10) },
  });
  await audit("USER_REGISTERED", "User", user.id, { role }, user.id);
  return json({ id: user.id, role: user.role }, 201);
});

export const dynamic = "force-dynamic";
