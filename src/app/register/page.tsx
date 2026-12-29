"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/client";
import { REGIONS } from "@/lib/constants";
import { Alert } from "@/components/ui";

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [role, setRole] = useState<"DEBTOR" | "DONOR">(params.get("role") === "DEBTOR" ? "DEBTOR" : "DONOR");
  const [form, setForm] = useState({ name: "", email: "", password: "", region: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/register", { method: "POST", json: { ...form, region: form.region || undefined, role } });
      router.push("/login?registered=1");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8">
        <h1 className="text-2xl font-bold">Buat akun</h1>
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-sand p-1">
          {(["DONOR", "DEBTOR"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-lg py-2 text-sm font-medium ${role === r ? "bg-white shadow-sm" : "text-ink-soft"}`}
            >
              {r === "DONOR" ? "Saya ingin membantu" : "Saya butuh bantuan"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {error && <Alert kind="error">{error}</Alert>}
          <div>
            <label className="label" htmlFor="name">Nama lengkap</label>
            <input id="name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            {role === "DEBTOR" && <p className="mt-1 text-xs text-ink-mute">Nama Anda tidak ditampilkan ke donatur kecuali Anda mengizinkannya.</p>}
          </div>
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div>
            <label className="label" htmlFor="password">Kata sandi (min. 8 karakter)</label>
            <input id="password" type="password" minLength={8} className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </div>
          <div>
            <label className="label" htmlFor="region">Provinsi (opsional)</label>
            <select id="region" className="input" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
              <option value="">— Pilih —</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Memproses…" : "Daftar"}</button>
        </form>
        <p className="mt-4 text-center text-sm text-ink-soft">
          Sudah punya akun? <Link href="/login" className="font-medium text-brand-700">Masuk</Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
