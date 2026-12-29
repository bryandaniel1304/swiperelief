"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { dateTime } from "@/lib/format";

type Notif = { id: string; title: string; body: string; link: string | null; read: boolean; createdAt: string };

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ items: Notif[]; unread: number }>({ items: [], unread: 0 });
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<{ items: Notif[]; unread: number }>("/api/notifications").then(setData).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    const onRefresh = () => load();
    window.addEventListener("sr:refresh-notifications", onRefresh);
    return () => {
      clearInterval(t);
      window.removeEventListener("sr:refresh-notifications", onRefresh);
    };
  }, [load]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && data.unread > 0) {
      await api("/api/notifications", { method: "PATCH" }).catch(() => {});
      setData((d) => ({ ...d, unread: 0 }));
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={toggle}
        aria-label="Notifikasi"
        className="relative grid h-10 w-10 place-items-center rounded-xl text-lg hover:bg-white"
      >
        🔔
        {data.unread > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
            {data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-sand-dark bg-white shadow-card">
          <div className="flex items-center justify-between border-b border-sand-dark px-4 py-3">
            <span className="text-sm font-semibold">Notifikasi</span>
            <Link href="/notifications" className="text-xs text-brand-700" onClick={() => setOpen(false)}>
              Lihat semua
            </Link>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-mute">Belum ada notifikasi.</li>}
            {data.items.slice(0, 8).map((n) => (
              <li key={n.id} className={`border-b border-sand px-4 py-3 ${n.read ? "" : "bg-brand-50/60"}`}>
                <Link href={n.link ?? "#"} onClick={() => setOpen(false)} className="block">
                  <div className="text-sm font-medium">{n.title}</div>
                  <div className="line-clamp-2 text-xs text-ink-soft">{n.body}</div>
                  <div className="mt-1 text-[11px] text-ink-mute">{dateTime(n.createdAt)}</div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
