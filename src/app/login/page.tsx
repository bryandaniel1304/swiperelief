"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { signIn, getSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui";

const HOME: Record<string, string> = { DEBTOR: "/debtor", DONOR: "/donor", ADMIN: "/admin" };
const DEMO = [
  { label: "Peminta bantuan", email: "debtor@demo.id" },
  { label: "Donatur", email: "donatur@demo.id" },
  { label: "Admin", email: "admin@demo.id" },
];

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function login(e?: React.FormEvent, creds?: { email: string; password: string }) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signIn("credentials", { redirect: false, ...(creds ?? { email, password }) });
    if (!res || res.error) {
      setError("Email atau kata sandi tidak sesuai.");
      setBusy(false);
      return;
    }
    // Sesi bisa belum terbaca sesaat setelah login (mis. kompilasi pertama di mode dev) — coba ulang singkat
    let s = await getSession();
    for (let i = 0; i < 5 && !s?.user?.role; i++) {
      await new Promise((r) => setTimeout(r, 300));
      s = await getSession();
    }
    const cb = params.get("callbackUrl");
    router.push(cb && cb.startsWith("/") ? cb : HOME[s?.user.role ?? ""] ?? "/");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="card p-8">
        <h1 className="text-2xl font-bold">Masuk</h1>
        <p className="mt-1 text-sm text-ink-soft">Selamat datang kembali di SwipeRelief.</p>
        <form onSubmit={login} className="mt-6 space-y-4">
          {params.get("registered") && <Alert kind="success">Akun berhasil dibuat. Silakan masuk.</Alert>}
          {error && <Alert kind="error">{error}</Alert>}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label className="label" htmlFor="password">Kata sandi</label>
            <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy ? "Memproses…" : "Masuk"}</button>
        </form>
        <p className="mt-4 text-center text-sm text-ink-soft">
          Belum punya akun? <Link href="/register" className="font-medium text-brand-700">Daftar</Link>
        </p>
      </div>
      <div className="card mt-4 p-5">
        <div className="text-sm font-semibold">Masuk cepat dengan akun demo</div>
        <p className="text-xs text-ink-mute">Kata sandi semua akun demo: demo1234</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {DEMO.map((d) => (
            <button key={d.email} className="btn-secondary px-2 text-xs" disabled={busy} onClick={() => login(undefined, { email: d.email, password: "demo1234" })}>
              {d.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
