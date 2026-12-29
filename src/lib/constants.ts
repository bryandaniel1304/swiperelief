export const ROLES = ["DEBTOR", "DONOR", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORIES = {
  MEDICAL: { label: "Medis", icon: "🩺" },
  EDUCATION: { label: "Pendidikan", icon: "🎓" },
  RENT: { label: "Sewa tempat tinggal", icon: "🏠" },
  UTILITIES: { label: "Listrik & air", icon: "💡" },
  LOAN: { label: "Cicilan/pinjaman", icon: "📄" },
  OTHER: { label: "Lainnya", icon: "🧾" },
} as const;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export const BILL_STATUS = {
  PENDING: { label: "Menunggu verifikasi", tone: "amber" },
  ACTIVE: { label: "Tayang", tone: "brand" },
  PAID: { label: "Lunas", tone: "green" },
  REJECTED: { label: "Tidak disetujui", tone: "gray" },
  FRAUD: { label: "Ditandai penipuan", tone: "red" },
} as const;
export type BillStatus = keyof typeof BILL_STATUS;

export const REGIONS = [
  "Aceh",
  "Sumatera Utara",
  "Sumatera Barat",
  "Riau",
  "Sumatera Selatan",
  "Lampung",
  "Banten",
  "DKI Jakarta",
  "Jawa Barat",
  "Jawa Tengah",
  "DI Yogyakarta",
  "Jawa Timur",
  "Bali",
  "Nusa Tenggara Barat",
  "Nusa Tenggara Timur",
  "Kalimantan Barat",
  "Kalimantan Timur",
  "Sulawesi Selatan",
  "Sulawesi Utara",
  "Maluku",
  "Papua",
] as const;

// Aturan anti-penipuan & batas
export const LIMITS = {
  MAX_ACTIVE_BILLS_PER_ACCOUNT: 3, // PENDING + ACTIVE
  MIN_BILL_AMOUNT: 50_000,
  MAX_BILL_AMOUNT: 100_000_000,
  MIN_CONTRIBUTION: 10_000,
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
  ALLOWED_MIMES: ["application/pdf", "image/png", "image/jpeg", "image/webp"],
  STORY_MAX: 500,
  THANK_YOU_MAX: 300,
} as const;
