// Uji end-to-end seluruh alur via HTTP terhadap server yang sedang berjalan.
// Pemakaian:  npm run dev  (terminal 1)  →  npm run test:e2e  (terminal 2)
// Setelah selesai, jalankan `npm run db:reset` untuk mengembalikan data demo.
import { randomBytes } from "node:crypto";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let passed = 0;
let failed = 0;

function check(name, cond, extra = "") {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${extra}`);
  }
}

class Client {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }
  store(res) {
    const raw = res.headers.getSetCookie?.() ?? [];
    for (const c of raw) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  async req(path, { method = "GET", json, form, raw } = {}) {
    const headers = { cookie: this.header() };
    let body;
    if (json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(json);
    } else if (form) body = form;
    const res = await fetch(BASE + path, { method, headers, body, redirect: "manual" });
    this.store(res);
    if (raw) return res;
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }
  async login(email, password = "demo1234") {
    const csrf = await this.req("/api/auth/csrf");
    const res = await fetch(BASE + "/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: this.header() },
      body: new URLSearchParams({ csrfToken: csrf.data.csrfToken, email, password, json: "true" }),
      redirect: "manual",
    });
    this.store(res);
    const s = await this.req("/api/auth/session");
    return s.data?.user;
  }
}

function pdf(label) {
  // PDF kecil yang unik (cukup untuk lolos validasi magic bytes + hash berbeda)
  return Buffer.from(`%PDF-1.4\n% ${label} ${randomBytes(8).toString("hex")}\n%%EOF\n`, "latin1");
}

function billForm(over = {}, file = pdf("x")) {
  const f = new FormData();
  const fields = {
    title: "Uji tagihan otomatis",
    category: "MEDICAL",
    amount: "500000",
    creditorName: "Klinik Uji Coba",
    creditorAccount: "1234567890",
    creditorRef: `INV-${randomBytes(3).toString("hex")}`,
    region: "Jawa Barat",
    dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    story: "Hubungi saya di 0812-3456-7890 atau test@mail.com ya.",
    alias: "",
    showFirstName: "false",
    showStory: "true",
    showRegion: "true",
    ...over,
  };
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  if (file) f.append("document", new Blob([file], { type: "application/pdf" }), "bukti.pdf");
  return f;
}

async function main() {
  console.log(`SwipeRelief E2E → ${BASE}\n`);
  const anon = new Client("anon");
  const admin = new Client("admin");
  const donor = new Client("donor");
  const donor2 = new Client("donor2");
  const debtorDemo = new Client("debtorDemo");

  console.log("1. Autentikasi & otorisasi");
  check("anon ditolak di /api/deck (401)", (await anon.req("/api/deck")).status === 401);
  check("admin login", (await admin.login("admin@demo.id"))?.role === "ADMIN");
  check("donatur login", (await donor.login("donatur@demo.id"))?.role === "DONOR");
  check("donatur2 login", (await donor2.login("donatur2@demo.id"))?.role === "DONOR");
  check("debtor demo login", (await debtorDemo.login("debtor@demo.id"))?.role === "DEBTOR");
  check("password salah ditolak", !(await new Client("x").login("admin@demo.id", "salah123")));
  check("debtor tidak bisa akses deck (403)", (await debtorDemo.req("/api/deck")).status === 403);
  check("donatur tidak bisa unggah tagihan (403)", (await donor.req("/api/bills", { method: "POST", form: billForm() })).status === 403);
  check("donatur tidak bisa akses API admin (403)", (await donor.req("/api/admin/bills")).status === 403);
  const regAdmin = await anon.req("/api/register", { method: "POST", json: { name: "Hacker", email: `h${Date.now()}@x.id`, password: "12345678", role: "ADMIN" } });
  check("pendaftaran publik tidak bisa membuat admin (400)", regAdmin.status === 400);

  console.log("\n2. Unggah tagihan + anti-penipuan");
  const email = `uji${Date.now()}@contoh.id`;
  const reg = await anon.req("/api/register", { method: "POST", json: { name: "Tester Uji", email, password: "rahasia123", role: "DEBTOR" } });
  check("registrasi debtor baru (201)", reg.status === 201);
  const debtor = new Client("debtor");
  await debtor.login(email, "rahasia123");
  const fileA = pdf("A");
  const up1 = await debtor.req("/api/bills", { method: "POST", form: billForm({}, fileA) });
  check("unggah tagihan → PENDING (201)", up1.status === 201 && up1.data.status === "PENDING", JSON.stringify(up1));
  const billId = up1.data.id;
  const dupSame = await debtor.req("/api/bills", { method: "POST", form: billForm({}, fileA) });
  check("unggahan duplikat oleh akun sama ditolak (409)", dupSame.status === 409, JSON.stringify(dupSame));
  const fake = await debtor.req("/api/bills", { method: "POST", form: billForm({}, Buffer.from("bukan pdf sama sekali, hanya teks")) });
  check("file palsu (bukan PDF/gambar) ditolak (415)", fake.status === 415, JSON.stringify(fake));
  const noFile = await debtor.req("/api/bills", { method: "POST", form: billForm({}, null) });
  check("tanpa bukti ditolak (400)", noFile.status === 400);
  const badAmt = await debtor.req("/api/bills", { method: "POST", form: billForm({ amount: "100" }) });
  check("jumlah di bawah minimum ditolak (400)", badAmt.status === 400);

  // Akun lain mengunggah file yang sama → diterima tapi ditandai duplikat untuk admin
  const email2 = `uji2${Date.now()}@contoh.id`;
  await anon.req("/api/register", { method: "POST", json: { name: "Tester Dua", email: email2, password: "rahasia123", role: "DEBTOR" } });
  const debtor2 = new Client("debtor2");
  await debtor2.login(email2, "rahasia123");
  const dupOther = await debtor2.req("/api/bills", { method: "POST", form: billForm({}, fileA) });
  check("file sama dari akun lain → ditandai duplikat", dupOther.status === 201 && dupOther.data.duplicateFlag === true, JSON.stringify(dupOther));
  const dupDetail = await admin.req(`/api/admin/bills/${dupOther.data.id}`);
  check("admin melihat sinyal risiko duplikat", dupDetail.data.signals.some((s) => s.includes("identik")));

  await debtor.req("/api/bills", { method: "POST", form: billForm({ amount: "300000" }) });
  await debtor.req("/api/bills", { method: "POST", form: billForm({ amount: "200000" }) });
  const over = await debtor.req("/api/bills", { method: "POST", form: billForm() });
  check("batas 3 tagihan aktif per akun (429)", over.status === 429, JSON.stringify(over));

  console.log("\n3. Privasi");
  const deck0 = await donor.req("/api/deck");
  check("tagihan PENDING tidak tampil di deck", !deck0.data.cards.some((c) => c.id === billId));
  check("donatur tidak bisa membuka dokumen (403)", (await donor.req(`/api/admin/bills/${billId}/document`)).status === 403);
  const leak = JSON.stringify(deck0.data);
  check("deck tidak memuat data penagih/dokumen/identitas", !/creditorName|creditorAccount|documentPath|documentHash|debtorId|email/.test(leak));
  check("kartu default anonim", deck0.data.cards.every((c) => typeof c.displayName === "string"));
  const docRes = await admin.req(`/api/admin/bills/${billId}/document`, { raw: true });
  check("admin bisa membuka dokumen (200, application/pdf)", docRes.status === 200 && docRes.headers.get("content-type") === "application/pdf");

  console.log("\n4. Verifikasi admin");
  const rejNoNote = await admin.req(`/api/admin/bills/${dupOther.data.id}/review`, { method: "POST", json: { action: "REJECT" } });
  check("penolakan tanpa catatan ditolak (400)", rejNoNote.status === 400);
  const rej = await admin.req(`/api/admin/bills/${dupOther.data.id}/review`, { method: "POST", json: { action: "REJECT", note: "Dokumen identik dengan pengajuan lain." } });
  check("penolakan dengan catatan → REJECTED", rej.data?.status === "REJECTED");
  const ver = await admin.req(`/api/admin/bills/${billId}/review`, { method: "POST", json: { action: "VERIFY" } });
  check("verifikasi → ACTIVE", ver.data?.status === "ACTIVE");
  check("verifikasi ulang ditolak (409)", (await admin.req(`/api/admin/bills/${billId}/review`, { method: "POST", json: { action: "VERIFY" } })).status === 409);
  const deck1 = await donor.req("/api/deck");
  const card = deck1.data.cards.find((c) => c.id === billId);
  check("tagihan terverifikasi muncul di deck", Boolean(card));
  check("cerita: nomor telepon & email disamarkan", card && !/0812|test@mail/.test(card.story) && card.story.includes("disamarkan"), card?.story);
  check("nama ditampilkan 'Anonim' secara default", card?.displayName === "Anonim");
  const notifDebtor = await debtor.req("/api/notifications");
  check("debtor menerima notifikasi verifikasi", notifDebtor.data.items.some((n) => n.type === "BILL_VERIFIED"));

  console.log("\n5. Filter & swipe");
  const fCat = await donor.req("/api/deck?category=EDUCATION");
  check("filter kategori", fCat.data.cards.length > 0 && fCat.data.cards.every((c) => c.category === "EDUCATION"));
  const fAmt = await donor.req("/api/deck?min=1000000&max=5000000");
  check("filter rentang jumlah", fAmt.data.cards.length > 0 && fAmt.data.cards.every((c) => c.amount >= 1e6 && c.amount <= 5e6));
  const fReg = await donor.req(`/api/deck?region=${encodeURIComponent("Jawa Barat")}`);
  check("filter wilayah", fReg.data.cards.length > 0 && fReg.data.cards.every((c) => c.region === "Jawa Barat"));
  const order = deck1.data.cards.map((c) => c.dueDate).filter(Boolean);
  check("urutan berdasarkan tenggat (kartu pertama punya tenggat terdekat)", new Date(deck1.data.cards[0].dueDate) <= new Date(Math.min(...order.map((d) => +new Date(d)))));
  const skipTarget = deck1.data.cards.find((c) => c.id !== billId);
  await donor.req("/api/swipes", { method: "POST", json: { billId: skipTarget.id, action: "SKIP" } });
  check("swipe kiri: kartu hilang dari deck", !(await donor.req("/api/deck")).data.cards.some((c) => c.id === skipTarget.id));
  const saveTarget = (await donor.req("/api/deck")).data.cards.find((c) => c.id !== billId);
  await donor.req("/api/swipes", { method: "POST", json: { billId: saveTarget.id, action: "SAVE" } });
  const saved = await donor.req("/api/swipes?action=SAVE");
  check("swipe atas: kartu masuk daftar simpan", saved.data.some((s) => s.card.id === saveTarget.id));
  const reset = await donor.req("/api/swipes?action=SKIP", { method: "DELETE" });
  check("reset kartu dilewati", reset.data.reset >= 1 && (await donor.req("/api/deck")).data.cards.some((c) => c.id === skipTarget.id));

  console.log("\n6. Pelunasan (mock) — sebagian, patungan, lunas");
  check("di bawah minimum ditolak (400)", (await donor.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 5000 } })).status === 400);
  check("melebihi sisa ditolak (400)", (await donor.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 999999 } })).status === 400);
  check("debtor tidak bisa membayar (403)", (await debtor.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 100000 } })).status === 403);
  const p1 = await donor.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 200000, showName: true } });
  check("bayar sebagian → masih ACTIVE, 40%", p1.status === 201 && p1.data.status === "ACTIVE" && p1.data.percent === 40, JSON.stringify(p1));
  check("dana ke penagih, bukan debtor", p1.data.payoutTo === "Penagih terverifikasi" && /^••••\d{4}$/.test(p1.data.payoutAccount));
  check("kartu tidak muncul lagi untuk donatur yang sudah membantu", !(await donor.req("/api/deck")).data.cards.some((c) => c.id === billId));
  const d2card = (await donor2.req("/api/deck")).data.cards.find((c) => c.id === billId);
  check("progress terlihat oleh donatur lain", d2card?.amountFunded === 200000 && d2card?.remaining === 300000);

  // Uji konkurensi: dua donatur melunasi sisa bersamaan → hanya satu yang berhasil
  const [r1, r2] = await Promise.all([
    donor2.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 300000 } }),
    donor.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 300000 } }),
  ]);
  const wins = [r1, r2].filter((r) => r.status === 201);
  check("konkurensi: tepat satu pembayaran pelunasan berhasil", wins.length === 1, `${r1.status}/${r2.status}`);
  check("status menjadi PAID (Lunas)", wins[0]?.data.status === "PAID" && wins[0]?.data.remaining === 0);
  check("bayar tagihan lunas ditolak (409)", (await donor2.req(`/api/bills/${billId}/pay`, { method: "POST", json: { amount: 10000 } })).status === 409);
  const adminDetail = await admin.req(`/api/admin/bills/${billId}`);
  check("amountFunded = jumlah tagihan (tidak lebih)", adminDetail.data.amountFunded === 500000 && adminDetail.data.status === "PAID");

  console.log("\n7. Log audit & notifikasi");
  const auditActions = adminDetail.data.audit.map((a) => a.action);
  check("audit: PAYMENT tercatat 2×", auditActions.filter((a) => a === "PAYMENT").length === 2);
  check("audit: BILL_PAID, BILL_VERIFIED, BILL_CREATED, DOCUMENT_VIEWED", ["BILL_PAID", "BILL_VERIFIED", "BILL_CREATED", "DOCUMENT_VIEWED"].every((a) => auditActions.includes(a)));
  const pay = adminDetail.data.audit.find((a) => a.action === "PAYMENT");
  check("audit pembayaran memuat ref, penerima, dan nominal", pay.details.payoutRef && pay.details.payoutTo === "Klinik Uji Coba" && pay.details.amount > 0);
  const debtorBills = await debtor.req("/api/bills");
  const mine = debtorBills.data.find((b) => b.id === billId);
  check("debtor melihat status Lunas + 2 kontribusi", mine.status === "PAID" && mine.contributions.length === 2);
  check("donatur anonim kecuali memilih tampil", mine.contributions.some((c) => c.donorLabel === "Budi Santoso") && mine.contributions.some((c) => c.donorLabel === "Donatur anonim"));
  check("debtor tidak menerima path/hash dokumen", !("documentPath" in mine) && !("documentHash" in mine));
  const notif = await debtor.req("/api/notifications");
  check("debtor dapat notifikasi CONTRIBUTION & BILL_PAID", ["CONTRIBUTION", "BILL_PAID"].every((t) => notif.data.items.some((n) => n.type === t)));

  console.log("\n8. Pesan terima kasih");
  const budiContrib = mine.contributions.find((c) => c.donorLabel === "Budi Santoso");
  const ty = await debtor.req(`/api/contributions/${budiContrib.id}/thanks`, { method: "POST", json: { message: "Terima kasih banyak! WA saya 081234567890" } });
  check("kirim terima kasih (201) + kontak disamarkan", ty.status === 201 && !ty.data.message.includes("081234567890"), JSON.stringify(ty));
  check("terima kasih kedua ditolak (409)", (await debtor.req(`/api/contributions/${budiContrib.id}/thanks`, { method: "POST", json: { message: "lagi" } })).status === 409);
  check("debtor lain tidak bisa mengirim (404)", (await debtorDemo.req(`/api/contributions/${budiContrib.id}/thanks`, { method: "POST", json: { message: "halo" } })).status === 404);
  const impact = await donor.req("/api/donor/impact");
  check("dashboard dampak: pesan terima kasih muncul", impact.data.history.some((h) => h.thankYou?.message.startsWith("Terima kasih banyak")));
  check("dashboard dampak: total & jumlah orang", impact.data.summary.totalGiven > 0 && impact.data.summary.peopleHelped >= 1);

  console.log("\n9. Penandaan penipuan");
  const pending = (await admin.req("/api/admin/bills?status=PENDING")).data.bills.find((b) => b.debtor.email === email);
  await admin.req(`/api/admin/bills/${pending.id}/review`, { method: "POST", json: { action: "VERIFY" } });
  check("tagihan kedua tester tayang", (await donor2.req("/api/deck")).data.cards.some((c) => c.id === pending.id));
  const fr = await admin.req(`/api/admin/bills/${pending.id}/review`, { method: "POST", json: { action: "FRAUD", note: "Penagih fiktif" } });
  check("tandai penipuan → FRAUD", fr.data?.status === "FRAUD");
  check("kartu debtor yang ditandai hilang dari deck", !(await donor2.req("/api/deck")).data.cards.some((c) => c.id === pending.id));
  const blocked = await debtor.req("/api/bills", { method: "POST", form: billForm() });
  check("akun ditandai tidak bisa mengunggah (403)", blocked.status === 403);

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
