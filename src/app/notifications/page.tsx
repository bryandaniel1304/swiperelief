"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { dateTime } from "@/lib/format";
import { Empty } from "@/components/ui";

type Notif = { id: string; title: string; body: string; link: string | null; read: boolean; createdAt: string };

export default function NotificationsPage() {
  const [items, setItems] = useState<Notif[] | null>(null);
  useEffect(() => {
    api<{ items: Notif[] }>("/api/notifications").then((d) => {
      setItems(d.items);
      api("/api/notifications", { method: "PATCH" }).then(() => window.dispatchEvent(new Event("sr:refresh-notifications")));
    });
  }, []);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Notifikasi</h1>
      {items?.length === 0 && <Empty title="Belum ada notifikasi" />}
      <ul className="space-y-3">
        {items?.map((n) => (
          <li key={n.id} className={`card p-4 ${n.read ? "" : "border-brand-200 bg-brand-50/50"}`}>
            <Link href={n.link ?? "#"}>
              <div className="font-medium">{n.title}</div>
              <div className="text-sm text-ink-soft">{n.body}</div>
              <div className="mt-1 text-xs text-ink-mute">{dateTime(n.createdAt)}</div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
