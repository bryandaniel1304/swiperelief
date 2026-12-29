import type { Metadata } from "next";
import "./globals.css";
import Providers from "@/components/Providers";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "SwipeRelief — Bantu lunasi tagihan secara langsung",
  description: "Prototipe platform pelunasan tagihan yang menjaga privasi dan martabat. Pembayaran disimulasikan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen font-sans">
        <Providers>
          <Navbar />
          <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6">{children}</main>
          <footer className="border-t border-sand-dark py-6 text-center text-xs text-ink-mute">
            SwipeRelief · Prototipe demo — semua pembayaran adalah simulasi dan seluruh data bersifat fiktif.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
