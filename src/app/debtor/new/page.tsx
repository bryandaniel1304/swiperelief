"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { CATEGORIES, CATEGORY_KEYS, LIMITS, REGIONS } from "@/lib/constants";
import BillCard from "@/components/BillCard";
import { Alert } from "@/components/ui";
import { maskSensitive } from "@/lib/bills";

export default function NewBillPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const [f, setF] = useState({
    title: "",
    category: "MEDICAL",
    amount: "",
    creditorName: "",
    creditorAccount: "",
    creditorRef: "",
    region: "",
    dueDate: "",
    story: "",
    alias: "",
    showFirstName: false,
    showStory: true,
    showRegion: true,
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));
  const amount = Number(f.amount) || 0;
  const firstName = (session?.user.name ?? "").split(" ")[0];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) return setError("Mohon lampirkan bukti tagihan.");
    if (file.size > LIMITS.MAX_UPLOAD_BYTES) return setError("Ukuran file maksimal 5 MB.");
    setBusy(true);
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, String(v)));
    fd.append("document", file);
    const res = await fetch("/api/bills", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Gagal mengunggah tagihan.");
      setBusy(false);
      return;
    }
    router.push("/debtor?submitted=1");
    router.refresh();
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
      <form onSubmit={submit} className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Ajukan tagihan</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Tagihan akan diperiksa tim verifikasi sebelum tayang. Bantuan dibayarkan langsung ke penagih.
          </p>
        </div>
        {error && <Alert kind="error">{error}</Alert>}

        <section className="card space-y-4 p-6">
          <div className="font-semibold">1. Detail tagihan</div>
          <div>
            <label className="label" htmlFor="title">Judul singkat</label>
            <input id="title" className="input" required minLength={3} maxLength={80} placeholder="mis. Biaya rawat inap" value={f.title} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="category">Jenis utang</label>
              <select id="category" className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>
                {CATEGORY_KEYS.map((c) => <option key={c} value={c}>{CATEGORIES[c].icon} {CATEGORIES[c].label}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="amount">Jumlah tagihan (Rp)</label>
              <input id="amount" className="input" inputMode="numeric" required placeholder="mis. 2500000"
                value={f.amount ? Number(f.amount).toLocaleString("id-ID") : ""}
                onChange={(e) => set("amount", e.target.value.replace(/\D/g, ""))} />
            </div>
            <div>
              <label className="label" htmlFor="region">Provinsi</label>
              <select id="region" className="input" required value={f.region} onChange={(e) => set("region", e.target.value)}>
                <option value="">— Pilih —</option>
                {REGIONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="dueDate">Jatuh tempo (opsional)</label>
              <input id="dueDate" type="date" className="input" value={f.dueDate} onChange={(e) => set("dueDate", e.target.value)} />
            </div>
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <div>
            <div className="font-semibold">2. Data penagih</div>
            <p className="text-xs text-ink-mute">Hanya untuk verifikasi dan penyaluran dana — tidak ditampilkan ke donatur.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="creditorName">Nama penagih (rumah sakit, sekolah, pemilik sewa, dll.)</label>
              <input id="creditorName" className="input" required value={f.creditorName} onChange={(e) => set("creditorName", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="creditorAccount">No. rekening / virtual account penagih</label>
              <input id="creditorAccount" className="input" required value={f.creditorAccount} onChange={(e) => set("creditorAccount", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="creditorRef">No. invoice/tagihan</label>
              <input id="creditorRef" className="input" placeholder="Membantu mempercepat verifikasi" value={f.creditorRef} onChange={(e) => set("creditorRef", e.target.value)} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="document">Bukti tagihan (PDF/JPG/PNG/WEBP, maks. 5 MB)</label>
            <input id="document" type="file" accept="application/pdf,image/png,image/jpeg,image/webp" required
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-brand-700"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <p className="mt-1 text-xs text-ink-mute">🔒 Dokumen hanya dapat dibuka oleh tim verifikasi.</p>
          </div>
        </section>

        <section className="card space-y-4 p-6">
          <div>
            <div className="font-semibold">3. Cerita & privasi</div>
            <p className="text-xs text-ink-mute">Anda yang menentukan apa yang terlihat. Defaultnya anonim.</p>
          </div>
          <div>
            <label className="label" htmlFor="story">Cerita singkat (opsional)</label>
            <textarea id="story" className="input min-h-[100px]" maxLength={LIMITS.STORY_MAX}
              placeholder="Ceritakan secukupnya. Nomor telepon, email, dan tautan akan otomatis disamarkan."
              value={f.story} onChange={(e) => set("story", e.target.value)} />
            <div className="mt-1 text-right text-xs text-ink-mute">{f.story.length}/{LIMITS.STORY_MAX}</div>
          </div>
          <div>
            <label className="label" htmlFor="alias">Nama samaran (opsional)</label>
            <input id="alias" className="input" maxLength={40} placeholder="mis. Ayah dua anak" value={f.alias} onChange={(e) => set("alias", e.target.value)} />
          </div>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={f.showFirstName} onChange={(e) => set("showFirstName", e.target.checked)} /> Tampilkan nama depan saya</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={f.showStory} onChange={(e) => set("showStory", e.target.checked)} /> Tampilkan cerita</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={f.showRegion} onChange={(e) => set("showRegion", e.target.checked)} /> Tampilkan provinsi</label>
          </div>
        </section>

        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? "Mengunggah…" : "Kirim untuk verifikasi"}</button>
      </form>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="mb-2 text-xs font-medium text-ink-mute">Pratinjau kartu yang dilihat donatur</div>
        <div className="h-[500px]">
          <BillCard
            preview
            card={{
              id: "preview",
              title: f.title || "Judul tagihan Anda",
              category: f.category,
              amount,
              amountFunded: 0,
              remaining: amount,
              region: f.showRegion ? f.region || "Provinsi" : "Indonesia",
              story: f.showStory && f.story ? maskSensitive(f.story) : null,
              displayName: f.alias.trim() || (f.showFirstName ? firstName : "Anonim"),
              dueDate: f.dueDate || null,
            }}
          />
        </div>
      </aside>
    </div>
  );
}
