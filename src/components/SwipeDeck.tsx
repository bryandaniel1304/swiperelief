"use client";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import BillCard, { type CardData } from "./BillCard";

type Dir = "left" | "right" | "up";
const THRESHOLD = 120;

/** Kartu teratas yang bisa di-drag. */
function DraggableCard({
  card,
  onDecide,
}: {
  card: CardData;
  onDecide: (dir: Dir) => void;
}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-250, 250], [-14, 14]);
  const helpOpacity = useTransform(x, [30, THRESHOLD], [0, 1]);
  const skipOpacity = useTransform(x, [-THRESHOLD, -30], [1, 0]);
  const saveOpacity = useTransform(y, [-THRESHOLD, -30], [1, 0]);

  function onDragEnd(_: unknown, info: PanInfo) {
    const { offset, velocity } = info;
    if (offset.x > THRESHOLD || velocity.x > 600) onDecide("right");
    else if (offset.x < -THRESHOLD || velocity.x < -600) onDecide("left");
    else if (offset.y < -THRESHOLD || velocity.y < -600) onDecide("up");
  }

  return (
    <motion.div
      className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
      style={{ x, y, rotate, zIndex: 10 }}
      drag
      dragSnapToOrigin
      dragElastic={0.9}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.96, opacity: 0, y: 12 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit="exit"
      variants={{
        exit: (dir: Dir | null) => ({
          x: dir === "right" ? 640 : dir === "left" ? -640 : 0,
          y: dir === "up" ? -760 : 0,
          rotate: dir === "right" ? 20 : dir === "left" ? -20 : 0,
          opacity: 0,
          transition: { duration: 0.35 },
        }),
      }}
      data-testid="top-card"
    >
      <BillCard card={card} />
      <motion.div style={{ opacity: helpOpacity }} className="pointer-events-none absolute left-6 top-24 -rotate-12 rounded-xl border-4 border-brand-500 bg-white/90 px-4 py-1 text-2xl font-black text-brand-600">
        BANTU
      </motion.div>
      <motion.div style={{ opacity: skipOpacity }} className="pointer-events-none absolute right-6 top-24 rotate-12 rounded-xl border-4 border-ink-mute bg-white/90 px-4 py-1 text-2xl font-black text-ink-soft">
        LEWATI
      </motion.div>
      <motion.div style={{ opacity: saveOpacity }} className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 rounded-xl border-4 border-amber-500 bg-white/90 px-4 py-1 text-2xl font-black text-amber-600">
        SIMPAN
      </motion.div>
    </motion.div>
  );
}

/**
 * Tumpukan kartu. Kanan = bantu (membuka modal pembayaran), kiri = lewati, atas = simpan.
 * Kartu baru hilang dari tumpukan setelah keputusan final (lewati/simpan/pembayaran sukses).
 */
export default function SwipeDeck({
  cards,
  onSkip,
  onSave,
  onHelp,
  removeId,
}: {
  cards: CardData[];
  onSkip: (c: CardData) => void;
  onSave: (c: CardData) => void;
  onHelp: (c: CardData) => void;
  /** id kartu yang harus dikeluarkan ke kanan (setelah pembayaran sukses) */
  removeId: string | null;
}) {
  const [stack, setStack] = useState(cards);
  const [exitDir, setExitDir] = useState<Dir | null>(null);

  useEffect(() => setStack(cards), [cards]);

  useEffect(() => {
    if (removeId) {
      setExitDir("right");
      setStack((s) => s.filter((c) => c.id !== removeId));
    }
  }, [removeId]);

  const top = stack[0];

  const decide = useCallback(
    (dir: Dir) => {
      if (!top) return;
      if (dir === "right") {
        onHelp(top); // kartu tetap di tumpukan sampai pembayaran berhasil
        return;
      }
      setExitDir(dir);
      setStack((s) => s.slice(1));
      if (dir === "left") onSkip(top);
      else onSave(top);
    },
    [top, onHelp, onSkip, onSave],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === "ArrowLeft") decide("left");
      if (e.key === "ArrowRight") decide("right");
      if (e.key === "ArrowUp") decide("up");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide]);

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[540px] w-full max-w-sm">
        {stack.slice(1, 3).reverse().map((c, i, arr) => {
          const depth = arr.length - i; // 2 = paling belakang
          return (
            <div
              key={c.id}
              className="pointer-events-none absolute inset-0 transition-transform duration-300"
              style={{ transform: `translateY(${depth * 10}px) scale(${1 - depth * 0.04})`, zIndex: 5 - depth }}
              aria-hidden
            >
              <BillCard card={c} />
            </div>
          );
        })}
        <AnimatePresence custom={exitDir}>
          {top && <DraggableCard key={top.id} card={top} onDecide={decide} />}
        </AnimatePresence>
        {!top && (
          <div className="absolute inset-0 grid place-items-center rounded-3xl border-2 border-dashed border-sand-dark text-center text-sm text-ink-mute">
            <div>
              <div className="text-3xl">🌿</div>
              Tidak ada kartu lagi untuk filter ini.
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 flex items-center gap-5">
        <button
          onClick={() => decide("left")}
          disabled={!top}
          className="grid h-14 w-14 place-items-center rounded-full border border-sand-dark bg-white text-xl text-ink-soft shadow-sm transition hover:scale-105 disabled:opacity-40"
          aria-label="Lewati (panah kiri)"
          title="Lewati (←)"
        >
          ✕
        </button>
        <button
          onClick={() => decide("up")}
          disabled={!top}
          className="grid h-12 w-12 place-items-center rounded-full border border-sand-dark bg-white text-lg text-amber-600 shadow-sm transition hover:scale-105 disabled:opacity-40"
          aria-label="Simpan (panah atas)"
          title="Simpan (↑)"
        >
          ★
        </button>
        <button
          onClick={() => decide("right")}
          disabled={!top}
          className="grid h-16 w-16 place-items-center rounded-full bg-brand-600 text-2xl text-white shadow-card transition hover:scale-105 disabled:opacity-40"
          aria-label="Bantu lunasi (panah kanan)"
          title="Bantu (→)"
        >
          ♥
        </button>
      </div>
      <p className="mt-3 text-xs text-ink-mute">Geser kartu atau gunakan tombol / panah keyboard: ← lewati · ↑ simpan · → bantu</p>
    </div>
  );
}
