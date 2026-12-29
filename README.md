# SwipeRelief — Prototipe MVP

SwipeRelief adalah prototipe aplikasi web yang mempertemukan orang yang memiliki tagihan dengan donatur yang ingin membantu melunasinya. Pengalamannya mirip aplikasi kencan: donatur **menggeser kartu ke kanan** untuk melunasi tagihan, **ke kiri** untuk melewati, dan **ke atas** untuk menyimpan.

> **Tentang asal ide.** Konsep ini terinspirasi dari ide yang viral di X pada Oktober 2026 dan sempat dikaitkan dengan Elon Musk. Pemeriksa fakta (Lead Stories, dikutip GadgetReview dan IBTimes UK) **tidak menemukan bukti** keterlibatan Musk; ide tersebut berasal dari unggahan seorang pengguna X. Prototipe ini tidak berafiliasi dengan pihak mana pun.

> ⚠️ **Prototipe demo.** Semua pembayaran adalah **simulasi** (tidak ada uang sungguhan yang berpindah). Seluruh nama, penagih, dan dokumen dalam seed data adalah **fiktif**.

---

## 1. Cara menjalankan

**Prasyarat:** Node.js 18.18 atau lebih baru (sudah diuji pada Node 22) dan npm.

```bash
npm install && npm run dev
```

Buka **http://localhost:3000**.

Perintah di atas sudah mencakup semua persiapan:

| Langkah | Kapan berjalan | Fungsi |
|---|---|---|
| `prisma generate` | otomatis setelah `npm install` (`postinstall`) | membuat Prisma Client |
| `scripts/setup-db.mjs` | otomatis sebelum `npm run dev` (`predev`) | membuat/menyinkronkan SQLite (`prisma/dev.db`), lalu mengisi seed data **jika database masih kosong** |

### Perintah lain

| Perintah | Fungsi |
|---|---|
| `npm run db:reset` | mengosongkan database dan mengisi ulang seed data (gunakan setelah demo/pengujian) |
| `npm run seed` | menjalankan seed ulang (data lama dihapus) |
| `npm run test:e2e` | menjalankan 66 uji end-to-end lewat HTTP (server harus sedang berjalan) |
| `npm run build && npm start` | mode produksi lokal |

Jika file `.env` belum ada, skrip setup otomatis membuatnya dari `.env.example` saat `npm run dev` pertama kali. **Ganti `NEXTAUTH_SECRET`** sebelum aplikasi dipakai di luar komputer lokal.

---

## 2. Akun demo

Semua akun memakai kata sandi **`demo1234`**. Halaman login juga menyediakan tombol masuk cepat.

| Peran | Email | Isi akun |
|---|---|---|
| Peminta bantuan (debtor) | `debtor@demo.id` | Rina Wulandari: 1 tagihan tayang (patungan 38%), 1 tagihan lunas dengan pesan terima kasih, 1 tagihan menunggu verifikasi |
| Donatur | `donatur@demo.id` | Budi Santoso: riwayat 3 bantuan, menerima 1 pesan terima kasih |
| Donatur kedua | `donatur2@demo.id` | Sari Dewi: untuk mencoba patungan dari dua akun |
| Admin | `admin@demo.id` | Tim Verifikasi: 3 tagihan dalam antrean, termasuk 1 dengan indikasi duplikat |

**Seed data:** 20 tagihan dalam 6 kategori dan 17 provinsi. Rinciannya 14 tayang (5 di antaranya sudah didanai sebagian), 2 lunas, 3 menunggu verifikasi, dan 1 ditolak. Setiap tagihan memiliki dokumen PDF dummy yang dibuat otomatis.

### Skenario demo yang disarankan (±5 menit)

1. **Donatur:** geser beberapa kartu (kiri/atas), lalu geser ke kanan. Pilih "Bantu sebagian", konfirmasi, dan lihat tanda terima. Setelah itu buka **Dampak saya**.
2. **Debtor:** lihat bantuan yang masuk, kirim pesan terima kasih, dan buka **Atur privasi & pratinjau kartu**. Ajukan tagihan baru dengan sembarang PDF/JPG/PNG.
3. **Admin:** buka tagihan baru, periksa bukti dan sinyal risiko, lalu klik **Verifikasi**. Buka "Servis motor untuk ojek daring" untuk melihat deteksi duplikat, kemudian buka **Log audit**.
4. Kembali ke akun donatur: tagihan yang baru diverifikasi sudah muncul di tumpukan.

---

## 3. Arsitektur singkat

```
┌──────────────────────────── Next.js 14 (App Router) ────────────────────────────┐
│  Frontend (React 18 + Tailwind + framer-motion)                                  │
│   /            landing          /donor          swipe deck + filter              │
│   /login       /register        /donor/saved    /donor/impact                    │
│   /debtor      /debtor/new      /admin          /admin/audit   /notifications    │
│        │  fetch JSON / multipart                                                 │
│  ┌─────▼──────────────────────────────────────────────────────────────────────┐ │
│  │ API routes (/api/*) → requireUser(role) → validasi zod → Prisma             │ │
│  │ middleware.ts: proteksi halaman per peran (JWT NextAuth)                    │ │
│  │ lib/events.ts: audit() + notify()   lib/bills.ts: sanitasi kartu, urutan    │ │
│  └─────┬────────────────────────────────────────────┬─────────────────────────┘ │
└────────┼────────────────────────────────────────────┼───────────────────────────┘
         ▼                                            ▼
   SQLite (prisma/dev.db)                   /uploads (di luar /public;
                                            hanya disajikan lewat endpoint admin)
```

- **Auth:** NextAuth v4 (Credentials provider, email + kata sandi bcrypt) dengan sesi JWT yang memuat `role`. Halaman `/debtor`, `/donor`, dan `/admin` dilindungi middleware, sedangkan setiap API memeriksa peran di server.
- **Pembayaran mock:** `POST /api/bills/:id/pay` berjalan dalam satu transaksi Prisma dengan *optimistic concurrency* (`updateMany … where amountFunded = nilaiLama`). Akibatnya, dua donatur yang melunasi bersamaan tidak bisa membuat dana berlebih: satu berhasil, yang lain mendapat 409.
- **Swipe:** `framer-motion` (drag + `useTransform` untuk rotasi dan label BANTU/LEWATI/SIMPAN). Swipe juga bisa dilakukan lewat tombol dan panah keyboard (← ↑ →).

### Struktur folder

```
prisma/schema.prisma      skema database
prisma/seed.mjs           20 tagihan dummy + generator PDF
scripts/setup-db.mjs      sinkronisasi DB + seed otomatis
scripts/e2e-test.mjs      66 uji end-to-end
src/middleware.ts         proteksi rute per peran
src/lib/                  auth, prisma, api helper, audit/notify, aturan & konstanta
src/components/           SwipeDeck, BillCard, PayModal, NotificationBell, Navbar, ui
src/app/                  halaman + src/app/api/** (route handlers)
uploads/                  dokumen bukti (tidak dapat diakses publik)
```

---

## 4. Skema database

Definisi lengkap tersedia di `prisma/schema.prisma`. SQLite tidak mendukung enum di Prisma, sehingga status dan peran disimpan sebagai string yang divalidasi di aplikasi (`src/lib/constants.ts`).

| Tabel | Kolom penting | Keterangan |
|---|---|---|
| **User** | `email` (unik), `passwordHash`, `name`, `role` (`DEBTOR`/`DONOR`/`ADMIN`), `region`, `showNameToRecipients`, `flagged` | `flagged = true` jika admin menandai penipuan |
| **Bill** | `debtorId`, `category`, `amount`, `amountFunded`, `region`, `dueDate`, `title`, `story`; **privasi:** `alias`, `showFirstName`, `showStory`, `showRegion`; **khusus admin:** `creditorName`, `creditorAccount`, `creditorRef`, `documentPath`, `documentMime`, `documentHash`, `duplicateOfId`; **status:** `status` (`PENDING`→`ACTIVE`→`PAID`, atau `REJECTED`/`FRAUD`), `adminNote`, `verifiedAt`, `verifiedById`, `paidAt` | Indeks pada `(status, category)` dan `documentHash` |
| **Contribution** | `billId`, `donorId`, `amount`, `showName`, `payoutTo`, `payoutRef` (unik), `status` | Satu baris per pembayaran (penuh/sebagian) |
| **Swipe** | `donorId`, `billId`, `action` (`SKIP`/`SAVE`/`HELP`) | Unik per (donor, tagihan) |
| **ThankYou** | `contributionId` (unik), `billId`, `fromUserId`, `toUserId`, `message` | Maksimal satu pesan per kontribusi |
| **Notification** | `userId`, `type`, `title`, `body`, `link`, `read` | |
| **AuditLog** | `actorId`, `action`, `entityType`, `entityId`, `details` (JSON) | Append-only; tidak ada endpoint ubah/hapus |

Relasi: `User 1─n Bill`, `Bill 1─n Contribution n─1 User`, `Contribution 1─0..1 ThankYou`, `User 1─n Swipe n─1 Bill`, `User 1─n Notification`, `User 1─n AuditLog`.

---

## 5. Daftar endpoint API

Semua endpoint mengembalikan JSON (kecuali dokumen). Error memakai format `{ "error": "pesan" }`. **Peran:** D = debtor, N = donatur, A = admin, * = semua yang login.

| Metode | Endpoint | Peran | Fungsi |
|---|---|---|---|
| POST | `/api/register` | publik | Daftar sebagai `DEBTOR` atau `DONOR` (admin tidak dapat dibuat lewat publik) |
| GET/POST | `/api/auth/[...nextauth]` | publik | Login/logout NextAuth |
| GET / PATCH | `/api/me` | * | Profil; PATCH `{ showNameToRecipients }` |
| GET | `/api/bills` | D | Tagihan milik sendiri + kontribusi masuk (donatur anonim kecuali memilih tampil) |
| POST | `/api/bills` | D | Unggah tagihan (multipart: field + `document`) → `PENDING` |
| PATCH | `/api/bills/:id` | D (pemilik) | Atur privasi (`alias`, `showFirstName`, `showStory`, `showRegion`); `story` hanya bisa diubah selama `PENDING` |
| GET | `/api/deck?category=A,B&min=&max=&region=` | N | Tumpukan kartu terverifikasi yang sudah disanitasi, diurutkan menurut kebutuhan & waktu |
| GET | `/api/swipes?action=SAVE` | N | Daftar kartu tersimpan |
| POST | `/api/swipes` | N | `{ billId, action: SKIP \| SAVE \| UNSAVE }` |
| DELETE | `/api/swipes?action=SKIP` | N | Tampilkan lagi kartu yang dilewati |
| POST | `/api/bills/:id/pay` | N | `{ amount, showName }` → pembayaran mock ke penagih; otomatis `PAID` jika lunas |
| GET | `/api/donor/impact` | N | Ringkasan dampak, per kategori, riwayat, dan pesan terima kasih |
| POST | `/api/contributions/:id/thanks` | D (penerima) | `{ message }`; satu per kontribusi; kontak pribadi disamarkan |
| GET / PATCH | `/api/notifications` | * | 30 notifikasi terbaru + jumlah belum dibaca / tandai semua dibaca |
| GET | `/api/admin/bills?status=PENDING\|ACTIVE\|PAID\|REJECTED\|FRAUD\|ALL` | A | Antrean + statistik |
| GET | `/api/admin/bills/:id` | A | Detail lengkap, sinyal risiko, kontribusi, jejak audit |
| GET | `/api/admin/bills/:id/document` | A | File bukti (`no-store`); setiap akses dicatat `DOCUMENT_VIEWED` |
| POST | `/api/admin/bills/:id/review` | A | `{ action: VERIFY \| REJECT \| FRAUD, note }`; `REJECT` wajib disertai catatan |
| GET | `/api/admin/audit?action=&take=` | A | Log audit |

---

## 6. Privasi, martabat, dan anti-penipuan

### Privasi & martabat

- **Anonim secara default.** Kartu menampilkan "Anonim". Debtor memilih sendiri apakah menampilkan nama samaran, nama depan, cerita, dan provinsi, serta melihat pratinjau kartu sebelum menyimpan.
- **Data sensitif tidak pernah dikirim ke donatur.** `toPublicCard()` membuang nama lengkap, email, data penagih, dan dokumen. Hal ini diverifikasi oleh uji e2e.
- **Penyamaran otomatis.** Nomor telepon/NIK/rekening, email, dan URL di cerita maupun pesan terima kasih diganti dengan "[… disamarkan]".
- **Dokumen hanya untuk admin.** File disimpan di `/uploads` (bukan `/public`), disajikan hanya lewat endpoint admin dengan nama file acak, dan setiap akses tercatat di log.
- **Donatur juga anonim** di mata penerima, kecuali memilih menampilkan namanya.
- **Tanpa "lomba kasihan".** Tidak ada peringkat, jumlah *like*, maupun jumlah donatur pada kartu. Urutan kartu: tagihan yang jatuh tempo ≤14 hari didahulukan (tenggat terdekat lebih dulu), lalu sisanya diurutkan dari yang paling lama menunggu. Dasbor dampak bersifat pribadi.
- **Bahasa netral.** Istilah yang dipakai antara lain "peminta bantuan", "Bantu", "Lewati", dan "Pengajuan belum dapat disetujui".

### Anti-penipuan

- Verifikasi admin sebelum tayang, dengan panel sinyal risiko (duplikat, akun ditandai, batas tercapai, tanpa nomor invoice, tenggat sangat lewat).
- Batas **3 tagihan aktif/menunggu per akun** (HTTP 429).
- **Deteksi duplikat:** hash SHA-256 dokumen dan kombinasi nomor invoice + penagih. Duplikat dari akun yang sama ditolak (409), sedangkan duplikat lintas akun diterima tetapi ditandai untuk admin.
- Validasi file berdasarkan *magic bytes* (bukan ekstensi), maksimal 5 MB, hanya PDF/PNG/JPG/WEBP.
- **Dana dikirim ke penagih, bukan ke debtor.**
- Penandaan penipuan menandai akun dan menyembunyikan semua kartunya. Kontribusi terkait dicatat untuk proses refund.
- **Log audit** untuk setiap pembuatan, verifikasi, penolakan, pembayaran, pelunasan, akses dokumen, dan perubahan privasi.

---

## 7. Pengujian yang sudah dijalankan

- `npm run test:e2e`: **66/66 lulus**. Cakupan: autentikasi dan otorisasi per peran; unggah dan validasi; duplikat; batas akun; privasi deck dan dokumen; verifikasi, penolakan, dan penipuan; filter; swipe; pembayaran sebagian, patungan, dan lunas; uji konkurensi; audit; notifikasi; pesan terima kasih; dasbor dampak.
- Uji UI di browser (Playwright, desktop dan iPhone 13): drag kiri/atas/kanan, modal pembayaran hingga tanda terima, navigasi keyboard, filter, formulir unggah, verifikasi admin, redirect peran, tanpa error konsol, dan tanpa *horizontal overflow* di ponsel.
- `npm run build` dan `tsc --noEmit` bersih.

---

## 8. Langkah ke produksi

> Bagian ini adalah peta jalan teknis, **bukan nasihat hukum**. Regulasi dapat berubah, sehingga konsultasikan dengan konsultan hukum dan kepatuhan sebelum peluncuran.

### 8.1 Integrasi pembayaran nyata

- **Indonesia: Xendit (direkomendasikan) atau Midtrans.**
  - Pembayaran masuk melalui Virtual Account, QRIS, atau e-wallet (Xendit *Invoices/Payment Requests*).
  - Penyaluran ke penagih melalui API *Disbursement/Payouts* langsung ke rekening/VA penagih yang sudah diverifikasi.
  - Gunakan **escrow / dana tertahan**: dana baru disalurkan setelah tagihan lunas atau setelah ambang waktu tertentu, sehingga refund mudah jika tagihan ditandai penipuan.
- **Global: Stripe** (Checkout/PaymentIntents + Connect untuk payout). Perhatikan bahwa Stripe belum mendukung akun merchant berbadan hukum Indonesia, jadi sesuaikan dengan entitas dan negara operasi.
- **Perubahan kode:**
  - Ganti blok `MOCK PAYMENT GATEWAY` di `src/app/api/bills/[id]/pay/route.ts` dengan pembuatan *payment request* berstatus `PENDING`.
  - Tambahkan endpoint **webhook** (verifikasi signature, idempotency key) yang menandai kontribusi `SETTLED` dan memperbarui `amountFunded`.
  - Tambahkan tabel `Payout` untuk penyaluran ke penagih, serta rekonsiliasi harian.
- Hindari menyimpan dana sendiri tanpa izin. Gunakan penyedia jasa pembayaran berizin Bank Indonesia agar platform tidak perlu izin PJP sendiri.

### 8.2 KYC & verifikasi

- **Debtor:** e-KYC (KTP + liveness, misalnya Verihubs, Privy, atau VIDA), pencocokan nama di dokumen tagihan, dan verifikasi nomor HP.
- **Penagih:** daftar penagih terverifikasi (rumah sakit, sekolah, PLN/PDAM, koperasi) dengan validasi rekening (*account name inquiry*), serta konfirmasi tagihan langsung ke penagih jika memungkinkan (API/email resmi).
- **Donatur:** KYC bertingkat berdasarkan nominal, misalnya wajib di atas ambang tertentu untuk kepatuhan APU-PPT.
- OCR + validasi otomatis dokumen sebagai bantuan bagi admin, bukan pengganti admin.

### 8.3 Kepatuhan hukum (Indonesia)

- **Penggalangan dana publik:** UU No. 9 Tahun 1961 tentang Pengumpulan Uang atau Barang dan Permensos No. 8 Tahun 2021 (diubah dengan Permensos No. 8 Tahun 2024) tentang penyelenggaraan PUB. Kemungkinan besar diperlukan izin PUB atau bermitra dengan lembaga filantropi berizin.
- **Pelindungan data:** UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi. Ketentuan yang relevan:
  - data kesehatan dan keuangan termasuk data pribadi spesifik;
  - diperlukan dasar pemrosesan dan persetujuan eksplisit;
  - DPO, DPIA, notifikasi kebocoran, dan hak hapus data.
- **Pendaftaran PSE Lingkup Privat** di Kementerian Komunikasi dan Digital.
- **APU-PPT:** pemantauan transaksi mencurigakan dan pelaporan ke PPATK melalui mitra pembayaran.
- **Perpajakan** atas sumbangan dan penghasilan platform (jika ada biaya layanan), serta syarat & ketentuan dan kebijakan privasi yang jelas.
- **Kebijakan konten:** larangan penagih ilegal (misalnya pinjol tidak terdaftar OJK). Verifikasi status penagih terhadap daftar resmi OJK.

### 8.4 Moderasi & keamanan

- Antrean moderasi dengan SLA, *four-eyes review* untuk nominal besar, serta riwayat banding untuk tagihan yang ditolak.
- Klasifikasi otomatis cerita/pesan untuk data pribadi dan bahasa yang merendahkan, dengan mekanisme laporan oleh pengguna.
- Deteksi pola penipuan: perangkat/IP yang sama, rekening penagih yang dipakai banyak akun, dan lonjakan unggahan.
- Infrastruktur dan keamanan:
  - ganti SQLite dengan PostgreSQL dan simpan dokumen di object storage terenkripsi (S3/GCS) dengan *signed URL* berumur pendek;
  - rate limiting, CAPTCHA, 2FA untuk admin, dan RBAC lebih rinci;
  - audit log *immutable* (WORM storage), backup, dan monitoring (Sentry/OpenTelemetry).
- Uji penetrasi dan tinjauan aksesibilitas (WCAG 2.1 AA) sebelum peluncuran.

---

## 9. Batasan prototipe

- Pembayaran, penyaluran, dan refund bersifat simulasi. Tidak ada email/push notification, hanya notifikasi dalam aplikasi (polling 15 detik).
- Belum ada fitur lupa kata sandi, verifikasi email, maupun panel manajemen pengguna.
- SQLite dan penyimpanan file lokal hanya cocok untuk demo dengan satu instance server.

## Catatan repo

File `.env.example` yang disebut di atas sengaja tidak disertakan. Buat `.env` sendiri dan jangan commit file itu.
