import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import type { Role } from "./constants";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** Ambil sesi & pastikan peran sesuai. Lempar ApiError bila tidak. */
export async function requireUser(...roles: Role[]) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) throw new ApiError(401, "Silakan masuk terlebih dahulu.");
  if (roles.length && !roles.includes(session.user.role)) {
    throw new ApiError(403, "Anda tidak memiliki akses ke fitur ini.");
  }
  return session.user;
}

/** Bungkus handler agar error berubah menjadi respons JSON yang rapi. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.message }, e.status);
      // Biarkan sinyal internal Next.js (mis. DYNAMIC_SERVER_USAGE) diteruskan apa adanya
      if (e && typeof e === "object" && "digest" in e) throw e;
      console.error(e);
      return json({ error: "Terjadi kesalahan pada server." }, 500);
    }
  };
}
