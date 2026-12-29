// Seed data SwipeRelief — 20 tagihan dummy dengan nama FIKTIF di berbagai kategori.
// Jalankan: npm run seed  (atau npm run db:reset untuk mengosongkan & mengisi ulang)
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();
const UPLOADS = path.join(process.cwd(), "uploads");
const DAY = 86_400_000;
const now = Date.now();
const daysFromNow = (d) => new Date(now + d * DAY);
const rp = (n) => "Rp" + n.toLocaleString("id-ID");

// ---------- Generator PDF minimal (tanpa dependensi) ----------
function makePdf(lines) {
  const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  let y = 780;
  const content = lines
    .map(([text, size = 11]) => {
      const t = `BT /F1 ${size} Tf 56 ${y} Td (${esc(text)}) Tj ET`;
      y -= size + 10;
      return t;
    })
    .join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

function invoicePdf(b, debtorName) {
  return makePdf([
    ["TAGIHAN / INVOICE", 18],
    ["DOKUMEN DUMMY UNTUK DEMO SWIPERELIEF - BUKAN DOKUMEN ASLI", 9],
    [" "],
    [`Penagih      : ${b.creditorName}`],
    [`No. tagihan  : ${b.creditorRef ?? "-"}`],
    [`Rek./VA      : ${b.creditorAccount}`],
    [" "],
    [`Ditagihkan ke: ${debtorName}`],
    [`Keterangan   : ${b.title}`],
    [`Jumlah       : ${rp(b.amount)}`],
    [`Jatuh tempo  : ${b.due === null ? "-" : daysFromNow(b.due).toISOString().slice(0, 10)}`],
  ]);
}

// ---------- Data ----------
const DEBTORS = [
  { key: "rina", name: "Rina Wulandari", email: "debtor@demo.id", region: "Jawa Barat" }, // akun demo
  { key: "agus", name: "Agus Prasetyo", region: "Jawa Tengah" },
  { key: "dewi", name: "Dewi Lestari", region: "DI Yogyakarta" },
  { key: "hendra", name: "Hendra Gunawan", region: "DKI Jakarta" },
  { key: "maria", name: "Maria Ulfa", region: "Sumatera Utara" },
  { key: "yohanes", name: "Yohanes Pati", region: "Nusa Tenggara Timur" },
  { key: "siti", name: "Siti Rahmawati", region: "Banten" },
  { key: "andi", name: "Andi Makassau", region: "Sulawesi Selatan" },
  { key: "ketut", name: "Ketut Arsana", region: "Bali" },
  { key: "fransiska", name: "Fransiska Tumewu", region: "Sulawesi Utara" },
  { key: "joko", name: "Joko Susilo", region: "Jawa Timur" },
  { key: "nur", name: "Nur Aini", region: "Lampung" },
  { key: "rahmat", name: "Rahmat Hidayat", region: "Riau" },
];

// status: ACTIVE 14 · PAID 2 · PENDING 3 · REJECTED 1  (total 20)
const BILLS = [
  { n: 1, d: "agus", category: "MEDICAL", title: "Biaya rawat inap pascaoperasi usus buntu", amount: 8_750_000, region: "Jawa Tengah", creditorName: "RSU Sehat Sentosa Semarang", creditorRef: "INV-RSS-24-08812", creditorAccount: "8801 2231 4410 07", due: 9, status: "ACTIVE", verifiedDaysAgo: 6, alias: null, showFirstName: true, story: "Saya menjalani operasi darurat bulan lalu. Sebagian biaya sudah saya cicil, sisanya belum tertutup karena saya belum bisa kembali bekerja penuh." },
  { n: 2, d: "dewi", category: "EDUCATION", title: "Tunggakan UKT semester 5", amount: 4_200_000, region: "DI Yogyakarta", creditorName: "Universitas Nusantara Mandiri", creditorRef: "UKT-2024-5-11873", creditorAccount: "VA 9887 0011 2345 6789", due: 20, status: "ACTIVE", verifiedDaysAgo: 4, alias: "Mahasiswi Teknik", story: "Orang tua saya sedang tidak bekerja sejak awal tahun. Saya ingin tetap bisa ikut ujian akhir semester." },
  { n: 3, d: "hendra", category: "RENT", title: "Sewa kontrakan 3 bulan tertunggak", amount: 4_500_000, region: "DKI Jakarta", creditorName: "Kontrakan Bapak Sukardi (pemilik)", creditorRef: "KW-0912", creditorAccount: "BCA-sim 7710 2234 55", due: 5, status: "ACTIVE", verifiedDaysAgo: 3, alias: null, showFirstName: false, story: "Usaha katering kecil saya berhenti sementara. Pemilik kontrakan sudah memberi kelonggaran, tetapi batasnya minggu depan." },
  { n: 4, d: "maria", category: "UTILITIES", title: "Tunggakan listrik & air PDAM", amount: 1_350_000, region: "Sumatera Utara", creditorName: "Perusahaan Air Minum Daerah Tirta Deli (fiktif)", creditorRef: "PAM-77120034", creditorAccount: "VA 7712 0034 9981", due: 12, status: "ACTIVE", verifiedDaysAgo: 8, alias: null, showFirstName: true, story: "Ibu rumah tangga dengan tiga anak. Air di rumah terancam diputus akhir bulan." },
  { n: 5, d: "joko", category: "MEDICAL", title: "Cuci darah rutin — biaya di luar tanggungan", amount: 12_600_000, region: "Jawa Timur", creditorName: "Klinik Ginjal Harapan Surabaya", creditorRef: "KGH-HD-3321", creditorAccount: "8890 1122 3344 55", due: 30, status: "ACTIVE", verifiedDaysAgo: 15, alias: "Bapak J.", story: "Sebagian tindakan tidak ditanggung asuransi. Saya menjalani cuci darah dua kali seminggu." },
  { n: 6, d: "yohanes", category: "EDUCATION", title: "Seragam & buku anak SD", amount: 950_000, region: "Nusa Tenggara Timur", creditorName: "SD Swasta Kasih Bangsa Kupang", creditorRef: "SKB-2025-0442", creditorAccount: "BRI-sim 0442 0100 2211 50", due: 18, status: "ACTIVE", verifiedDaysAgo: 2, alias: null, showFirstName: true, story: "Dua anak saya masuk kelas 1 dan 4 tahun ini." },
  { n: 7, d: "andi", category: "LOAN", title: "Cicilan modal usaha warung", amount: 6_000_000, region: "Sulawesi Selatan", creditorName: "Koperasi Simpan Pinjam Maju Bersama", creditorRef: "KSP-MB-1180", creditorAccount: "KSP 1180 2210 9", due: 40, status: "ACTIVE", verifiedDaysAgo: 20, alias: null, showFirstName: false, story: "Warung sempat tutup karena renovasi pasar. Saya ingin melunasi sisa pinjaman agar bisa mulai lagi tanpa denda." },
  { n: 8, d: "siti", category: "MEDICAL", title: "Persalinan dengan tindakan caesar", amount: 15_800_000, region: "Banten", creditorName: "RSIA Bunda Cahaya Tangerang", creditorRef: "RSIA-BC-5560", creditorAccount: "VA 5560 8812 3301", due: 7, status: "ACTIVE", verifiedDaysAgo: 5, alias: "Ibu muda", story: "Persalinan berlangsung lebih cepat dari jadwal dan memerlukan tindakan. Bayi dan saya sehat." },
  { n: 9, d: "ketut", category: "RENT", title: "Biaya kos 2 bulan", amount: 1_600_000, region: "Bali", creditorName: "Kos Griya Asri Denpasar", creditorRef: "GA-B12", creditorAccount: "BPD-sim 0012 3344 21", due: 3, status: "ACTIVE", verifiedDaysAgo: 1, alias: null, showFirstName: true, story: "Pekerja pariwisata, kontrak kerja saya selesai lebih awal." },
  { n: 10, d: "ketut", category: "OTHER", title: "Perbaikan atap rumah pascabanjir", amount: 3_750_000, region: "Kalimantan Barat", creditorName: "UD Bangun Jaya Material", creditorRef: "BJM-INV-201", creditorAccount: "8810 2201 3345", due: null, status: "ACTIVE", verifiedDaysAgo: 11, alias: null, showFirstName: false, story: "Atap rumah orang tua saya rusak setelah banjir. Toko material bersedia menunggu pembayaran." },
  { n: 11, d: "dewi", category: "EDUCATION", title: "Biaya praktik kerja lapangan", amount: 2_800_000, region: "Sumatera Barat", creditorName: "Akademi Keperawatan Ranah Minang", creditorRef: "AKRM-PKL-034", creditorAccount: "VA 3400 1122 0098", due: 25, status: "ACTIVE", verifiedDaysAgo: 9, alias: null, showFirstName: false, story: null },
  { n: 12, d: "nur", category: "MEDICAL", title: "Kacamata & terapi mata anak", amount: 1_900_000, region: "Lampung", creditorName: "Klinik Mata Terang Bandar Lampung", creditorRef: "KMT-7781", creditorAccount: "8877 8100 2231", due: null, status: "PAID", verifiedDaysAgo: 21, alias: null, showFirstName: true, story: "Anak saya perlu kacamata khusus dan terapi ambliopia." },
  { n: 13, d: "fransiska", category: "UTILITIES", title: "Tagihan listrik pascabayar 4 bulan", amount: 2_150_000, region: "Sulawesi Utara", creditorName: "Perusahaan Listrik Daerah (fiktif)", creditorRef: "PLD-55120987", creditorAccount: "VA 5512 0987 1100", due: 10, status: "ACTIVE", verifiedDaysAgo: 7, alias: null, showFirstName: true, story: "Saya merawat orang tua yang membutuhkan alat bantu napas listrik di rumah." },
  { n: 14, d: "rahmat", category: "LOAN", title: "Pinjaman biaya pemakaman orang tua", amount: 5_000_000, region: "Riau", creditorName: "BPR Sejahtera Pekanbaru (fiktif)", creditorRef: "BPRS-PL-2290", creditorAccount: "2290 0011 4456", due: 35, status: "ACTIVE", verifiedDaysAgo: 18, alias: null, showFirstName: false, story: "Pinjaman ini saya ambil mendadak untuk biaya pemakaman ayah." },
  // --- milik akun demo debtor (Rina) ---
  { n: 15, d: "rina", category: "MEDICAL", title: "Biaya fisioterapi pascakecelakaan", amount: 6_400_000, region: "Jawa Barat", creditorName: "Klinik Fisioterapi Pulih Bandung", creditorRef: "KFP-2025-118", creditorAccount: "8812 0118 7766", due: 16, status: "ACTIVE", verifiedDaysAgo: 10, alias: null, showFirstName: true, story: "Saya sedang menjalani 12 sesi fisioterapi agar bisa kembali bekerja sebagai penjahit." },
  { n: 16, d: "rina", category: "EDUCATION", title: "Tunggakan SPP anak SMP", amount: 1_800_000, region: "Jawa Barat", creditorName: "SMP Bina Insani Cimahi", creditorRef: "SPP-BI-0931", creditorAccount: "VA 0931 2211 0045", due: null, status: "PAID", verifiedDaysAgo: 25, alias: null, showFirstName: true, story: "Tunggakan SPP enam bulan untuk anak saya." },
  { n: 17, d: "rina", category: "RENT", title: "Sewa rumah bulan ini", amount: 2_000_000, region: "Jawa Barat", creditorName: "Ibu Hartini (pemilik rumah)", creditorRef: "SEWA-11", creditorAccount: "BNI-sim 0021 3344 556", due: 14, status: "PENDING", alias: null, showFirstName: true, story: "Selama masa pemulihan pendapatan saya berkurang." },
  // --- antrean admin ---
  { n: 18, d: "fransiska", category: "MEDICAL", title: "Obat kemoterapi oral", amount: 9_200_000, region: "Sulawesi Utara", creditorName: "Apotek RS Kasih Manado (fiktif)", creditorRef: "APK-ONK-0091", creditorAccount: "VA 0091 7788 2210", due: 8, status: "PENDING", alias: "Ibu F.", story: "Obat ini tidak termasuk dalam daftar yang ditanggung." },
  { n: 19, d: "hendra", category: "OTHER", title: "Servis motor untuk ojek daring", amount: 1_250_000, region: "DKI Jakarta", creditorName: "Bengkel Motor Lancar Jaya", creditorRef: null, creditorAccount: "8899 1100 22", due: 6, status: "PENDING", alias: null, showFirstName: false, story: "Motor adalah satu-satunya alat kerja saya.", duplicateDocOf: 9 },
  { n: 20, d: "joko", category: "LOAN", title: "Pinjaman daring dengan bunga berlipat", amount: 7_500_000, region: "Jawa Timur", creditorName: "Aplikasi pinjaman (tidak terdaftar)", creditorRef: null, creditorAccount: "08xx", due: -5, status: "REJECTED", adminNote: "Bukti tagihan tidak terbaca dan penagih tidak dapat diverifikasi. Mohon unggah dokumen resmi dari penagih.", alias: null, showFirstName: false, story: "Pinjaman awal Rp2 juta kini menjadi Rp7,5 juta." },
];

// Kontribusi (donor key → bill n). Jumlah per tagihan harus sesuai amountFunded.
const CONTRIBUTIONS = [
  { donor: "sari", bill: 1, amount: 2_500_000, daysAgo: 4 },
  { donor: "sari", bill: 3, amount: 1_000_000, daysAgo: 2 },
  { donor: "sari", bill: 5, amount: 5_000_000, daysAgo: 12 },
  { donor: "budi", bill: 5, amount: 1_300_000, daysAgo: 9, showName: true },
  { donor: "sari", bill: 8, amount: 3_000_000, daysAgo: 3 },
  { donor: "sari", bill: 12, amount: 1_900_000, daysAgo: 19, thanks: "Terima kasih, anak saya sekarang bisa melihat papan tulis dengan jelas." },
  { donor: "sari", bill: 15, amount: 1_400_000, daysAgo: 7 },
  { donor: "budi", bill: 15, amount: 1_000_000, daysAgo: 5, showName: true },
  { donor: "budi", bill: 16, amount: 1_000_000, daysAgo: 22, thanks: "Terima kasih banyak. Anak saya bisa mengikuti ujian semester dengan tenang." },
  { donor: "sari", bill: 16, amount: 800_000, daysAgo: 21 },
];

async function main() {
  console.log("[seed] Membersihkan data lama...");
  await prisma.thankYou.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.swipe.deleteMany();
  await prisma.contribution.deleteMany();
  await prisma.bill.deleteMany();
  await prisma.user.deleteMany();
  mkdirSync(UPLOADS, { recursive: true });
  for (const f of readdirSync(UPLOADS)) if (f !== ".gitkeep") unlinkSync(path.join(UPLOADS, f));

  const pw = await bcrypt.hash("demo1234", 10);
  const admin = await prisma.user.create({
    data: { email: "admin@demo.id", name: "Tim Verifikasi", role: "ADMIN", passwordHash: pw },
  });
  const budi = await prisma.user.create({
    data: { email: "donatur@demo.id", name: "Budi Santoso", role: "DONOR", passwordHash: pw, region: "DKI Jakarta" },
  });
  const sari = await prisma.user.create({
    data: { email: "donatur2@demo.id", name: "Sari Dewi", role: "DONOR", passwordHash: pw, region: "Jawa Timur" },
  });
  const donors = { budi, sari };

  const debtors = {};
  for (const d of DEBTORS) {
    debtors[d.key] = await prisma.user.create({
      data: {
        email: d.email ?? `${d.key}@contoh.id`,
        name: d.name,
        role: "DEBTOR",
        passwordHash: pw,
        region: d.region,
        createdAt: new Date(now - 40 * DAY),
      },
    });
  }

  const funded = {};
  for (const c of CONTRIBUTIONS) funded[c.bill] = (funded[c.bill] ?? 0) + c.amount;

  const billIds = {};
  const pdfByBill = {};
  for (const b of BILLS) {
    const debtor = debtors[b.d];
    const pdf = b.duplicateDocOf ? pdfByBill[b.duplicateDocOf] : invoicePdf(b, debtor.name);
    pdfByBill[b.n] = pdf;
    const file = `seed-${String(b.n).padStart(2, "0")}.pdf`;
    writeFileSync(path.join(UPLOADS, file), pdf);
    const createdAt = new Date(now - ((b.verifiedDaysAgo ?? 0) + 2) * DAY);
    const verified = ["ACTIVE", "PAID"].includes(b.status);
    const amountFunded = funded[b.n] ?? 0;
    if (b.status === "PAID" && amountFunded !== b.amount) throw new Error(`Bill ${b.n} PAID tapi dana tidak penuh`);

    const bill = await prisma.bill.create({
      data: {
        debtorId: debtor.id,
        title: b.title,
        category: b.category,
        amount: b.amount,
        amountFunded,
        region: b.region,
        dueDate: b.due === null ? null : daysFromNow(b.due),
        creditorName: b.creditorName,
        creditorAccount: b.creditorAccount,
        creditorRef: b.creditorRef,
        story: b.story,
        alias: b.alias,
        showFirstName: Boolean(b.showFirstName),
        showStory: true,
        showRegion: true,
        documentPath: file,
        documentMime: "application/pdf",
        documentHash: createHash("sha256").update(pdf).digest("hex"),
        duplicateOfId: b.duplicateDocOf ? billIds[b.duplicateDocOf] : null,
        status: b.status,
        adminNote: b.adminNote ?? null,
        verifiedAt: verified ? new Date(now - b.verifiedDaysAgo * DAY) : null,
        verifiedById: verified ? admin.id : null,
        createdAt,
      },
    });
    billIds[b.n] = bill.id;

    await prisma.auditLog.create({
      data: { action: "BILL_CREATED", entityType: "Bill", entityId: bill.id, actorId: debtor.id, details: JSON.stringify({ amount: b.amount, category: b.category, seed: true }), createdAt },
    });
    if (verified) {
      await prisma.auditLog.create({
        data: { action: "BILL_VERIFIED", entityType: "Bill", entityId: bill.id, actorId: admin.id, details: JSON.stringify({ seed: true }), createdAt: bill.verifiedAt },
      });
    }
    if (b.status === "REJECTED") {
      await prisma.auditLog.create({
        data: { action: "BILL_REJECTED", entityType: "Bill", entityId: bill.id, actorId: admin.id, details: JSON.stringify({ note: b.adminNote, seed: true }) },
      });
    }
    if (b.duplicateDocOf) {
      await prisma.auditLog.create({
        data: { action: "DUPLICATE_DETECTED", entityType: "Bill", entityId: bill.id, details: JSON.stringify({ duplicateOfId: billIds[b.duplicateDocOf], seed: true }) },
      });
    }
    if (b.status === "PENDING") {
      await prisma.notification.create({
        data: { userId: admin.id, type: "NEW_REVIEW", title: b.duplicateDocOf ? "Tagihan baru (indikasi duplikat)" : "Tagihan baru menunggu verifikasi", body: `${b.title} — perlu ditinjau.`, link: `/admin?bill=${bill.id}` },
      });
    }
  }

  // Kontribusi + log audit + swipe HELP + pesan terima kasih
  for (const c of CONTRIBUTIONS) {
    const donor = donors[c.donor];
    const b = BILLS.find((x) => x.n === c.bill);
    const billId = billIds[c.bill];
    const createdAt = new Date(now - c.daysAgo * DAY);
    const payoutRef = `SR-SEED-${randomBytes(4).toString("hex").toUpperCase()}`;
    const contrib = await prisma.contribution.create({
      data: { billId, donorId: donor.id, amount: c.amount, showName: Boolean(c.showName), payoutTo: b.creditorName, payoutRef, createdAt },
    });
    await prisma.auditLog.create({
      data: {
        action: "PAYMENT", entityType: "Bill", entityId: billId, actorId: donor.id, createdAt,
        details: JSON.stringify({ contributionId: contrib.id, amount: c.amount, payoutRef, payoutTo: b.creditorName, mock: true, seed: true }),
      },
    });
    await prisma.swipe.upsert({
      where: { donorId_billId: { donorId: donor.id, billId } },
      create: { donorId: donor.id, billId, action: "HELP", createdAt },
      update: {},
    });
    if (c.thanks) {
      await prisma.thankYou.create({
        data: { contributionId: contrib.id, billId, fromUserId: debtors[b.d].id, toUserId: donor.id, message: c.thanks, createdAt: new Date(createdAt.getTime() + DAY) },
      });
      await prisma.notification.create({
        data: { userId: donor.id, type: "THANK_YOU", title: "Anda menerima pesan terima kasih", body: c.thanks, link: "/donor/impact", createdAt: new Date(createdAt.getTime() + DAY) },
      });
    }
  }
  for (const n of [12, 16]) {
    await prisma.bill.update({ where: { id: billIds[n] }, data: { paidAt: new Date(now - (n === 12 ? 19 : 21) * DAY) } });
    await prisma.auditLog.create({ data: { action: "BILL_PAID", entityType: "Bill", entityId: billIds[n], details: JSON.stringify({ seed: true }) } });
  }

  await prisma.notification.createMany({
    data: [
      { userId: debtors.rina.id, type: "CONTRIBUTION", title: "Ada bantuan untuk tagihan Anda", body: "Rp1.000.000 telah dibayarkan langsung ke penagih untuk \"Biaya fisioterapi pascakecelakaan\".", link: "/debtor" },
      { userId: debtors.rina.id, type: "BILL_PAID", title: "Tagihan Anda telah lunas", body: "\"Tunggakan SPP anak SMP\" sudah lunas sepenuhnya.", link: "/debtor", read: true },
    ],
  });

  const counts = await prisma.bill.groupBy({ by: ["status"], _count: true });
  console.log("[seed] Selesai:", Object.fromEntries(counts.map((c) => [c.status, c._count])));
  console.log("[seed] Akun demo (kata sandi: demo1234): debtor@demo.id · donatur@demo.id · donatur2@demo.id · admin@demo.id");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
