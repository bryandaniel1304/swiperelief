import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { rupiah } from "@/lib/format";

const HOME: Record<string, string> = { DEBTOR: "/debtor", DONOR: "/donor", ADMIN: "/admin" };

export const dynamic = "force-dynamic";

export default async function Landing() {
  const session = await getServerSession(authOptions);
  const [paid, funded, active] = await Promise.all([
    prisma.bill.count({ where: { status: "PAID" } }),
    prisma.contribution.aggregate({ _sum: { amount: true } }),
    prisma.bill.count({ where: { status: "ACTIVE" } }),
  ]);

  return (
    <div className="space-y-16">
      <section className="grid items-center gap-10 pt-6 md:grid-cols-2">
        <div>
          <span className="chip bg-brand-100 text-brand-800">Prototipe · pembayaran simulasi</span>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
            Bantu lunasi tagihan seseorang, <span className="text-brand-600">cukup dengan satu geseran.</span>
          </h1>
          <p className="mt-4 max-w-lg text-lg text-ink-soft">
            Peminta bantuan mengunggah tagihan yang telah diverifikasi. Donatur menggeser ke kanan untuk melunasi — dana
            dibayarkan langsung ke penagih, dan identitas penerima tetap terjaga.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {session ? (
              <Link href={HOME[session.user.role]} className="btn-primary px-6 py-3">
                Buka dasbor saya →
              </Link>
            ) : (
              <>
                <Link href="/register?role=DONOR" className="btn-primary px-6 py-3">
                  Saya ingin membantu
                </Link>
                <Link href="/register?role=DEBTOR" className="btn-secondary px-6 py-3">
                  Saya butuh bantuan
                </Link>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            { v: String(paid), l: "tagihan lunas" },
            { v: rupiah(funded._sum.amount ?? 0), l: "tersalurkan ke penagih" },
            { v: String(active), l: "tagihan terverifikasi tayang" },
          ].map((s) => (
            <div key={s.l} className="card p-4">
              <div className="text-lg font-bold text-brand-700 md:text-xl">{s.v}</div>
              <div className="text-xs text-ink-soft">{s.l}</div>
            </div>
          ))}
          <div className="card col-span-3 p-5 text-sm text-ink-soft">
            <div className="mb-2 font-semibold text-ink">Cara kerja</div>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Peminta bantuan mengunggah tagihan beserta bukti resmi dari penagih.</li>
              <li>Tim admin memverifikasi bukti dan penagih sebelum tagihan tayang.</li>
              <li>Donatur menggeser kartu: kanan untuk membantu, kiri untuk melewati, atas untuk menyimpan.</li>
              <li>Pembayaran dikirim langsung ke penagih. Status berubah menjadi “Lunas” saat terpenuhi.</li>
            </ol>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          { t: "Anonim secara default", d: "Nama dan detail pribadi disamarkan. Peminta bantuan memilih sendiri apa yang ditampilkan. Dokumen tagihan hanya dapat dilihat admin." },
          { t: "Tanpa peringkat", d: "Kartu diurutkan menurut tenggat dan lama menunggu — bukan popularitas. Tidak ada papan peringkat maupun jumlah “suka”." },
          { t: "Tepat sasaran", d: "Setiap tagihan diverifikasi, dibatasi per akun, dicek duplikasinya, dan setiap pembayaran tercatat di log audit." },
        ].map((f) => (
          <div key={f.t} className="card p-6">
            <div className="font-semibold">{f.t}</div>
            <p className="mt-2 text-sm text-ink-soft">{f.d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
