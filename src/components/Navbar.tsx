"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import NotificationBell from "./NotificationBell";

const LINKS: Record<string, { href: string; label: string }[]> = {
  DEBTOR: [
    { href: "/debtor", label: "Tagihan saya" },
    { href: "/debtor/new", label: "Ajukan tagihan" },
  ],
  DONOR: [
    { href: "/donor", label: "Jelajahi" },
    { href: "/donor/saved", label: "Disimpan" },
    { href: "/donor/impact", label: "Dampak saya" },
  ],
  ADMIN: [
    { href: "/admin", label: "Verifikasi" },
    { href: "/admin/audit", label: "Log audit" },
  ],
};

const ROLE_LABEL: Record<string, string> = { DEBTOR: "Peminta bantuan", DONOR: "Donatur", ADMIN: "Admin" };

export default function Navbar() {
  const { data, status } = useSession();
  const path = usePathname();
  const role = data?.user?.role;

  return (
    <header className="sticky top-0 z-40 border-b border-sand-dark bg-sand/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-brand-800">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white">⇢</span>
          <span>SwipeRelief</span>
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {role &&
            LINKS[role]?.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium ${
                  path === l.href ? "bg-white text-brand-700 shadow-sm" : "text-ink-soft hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {status === "authenticated" ? (
            <>
              <NotificationBell />
              <div className="hidden text-right sm:block">
                <div className="text-sm font-medium leading-tight">{data.user.name}</div>
                <div className="text-xs text-ink-mute">{ROLE_LABEL[role ?? ""]}</div>
              </div>
              <button onClick={() => signOut({ callbackUrl: "/" })} className="btn-ghost px-3 py-2 text-xs">
                Keluar
              </button>
            </>
          ) : status === "unauthenticated" ? (
            <>
              <Link href="/login" className="btn-ghost">
                Masuk
              </Link>
              <Link href="/register" className="btn-primary">
                Daftar
              </Link>
            </>
          ) : null}
        </div>
      </div>
      {role && (
        <nav className="flex gap-1 overflow-x-auto border-t border-sand-dark px-4 py-2 md:hidden">
          {LINKS[role]?.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${
                path === l.href ? "bg-white font-semibold text-brand-700" : "text-ink-soft"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
