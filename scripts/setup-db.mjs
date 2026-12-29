// Dijalankan otomatis sebelum `npm run dev` / `npm run build`:
// 1) sinkronkan skema Prisma ke SQLite, 2) isi seed data jika database masih kosong.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

// Buat .env dari .env.example bila belum ada (mis. setelah clone/salin proyek)
if (!existsSync(".env") && existsSync(".env.example")) {
  copyFileSync(".env.example", ".env");
  console.log("[setup] .env dibuat dari .env.example");
}

if (!existsSync("uploads")) mkdirSync("uploads");
run("npx prisma db push --skip-generate");

const { PrismaClient } = await import("@prisma/client");
const prisma = new PrismaClient();
const users = await prisma.user.count();
await prisma.$disconnect();

if (users === 0) {
  console.log("[setup] Database kosong — menjalankan seed data...");
  run("node prisma/seed.mjs");
} else {
  console.log(`[setup] Database sudah berisi ${users} pengguna — seed dilewati.`);
}
