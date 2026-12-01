import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';

export function PrivasiPage() {
  useDocumentTitle('Kebijakan Privasi — Ramean');
  const { createRoom, creating } = useCreateRoom();

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 max-w-4xl mx-auto w-full px-4 py-10 space-y-8 animate-stage-enter">
        <div className="space-y-2">
          <span className="brutal-pill bg-mint text-ink px-4 py-1 text-xs">
            🔒 PRIVASI SEDERHANA &amp; JUJUR
          </span>
          <h1 className="font-display text-4xl sm:text-6xl text-ink">
            Privasi di Ramean
          </h1>
          <p className="font-bold text-muted text-lg">
            Singkatnya: kami tidak minta data pribadi dan tidak punya database pengguna.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="brutal-card p-6 space-y-2">
            <h2 className="font-display text-2xl text-ink">1. Tanpa Akun &amp; Tanpa Login</h2>
            <p className="font-bold text-muted leading-relaxed">
              Kamu tidak perlu mendaftar, tidak perlu memasukkan email, nomor HP, atau akun media
              sosial apa pun untuk bermain Ramean.
            </p>
          </section>

          <section className="brutal-card p-6 space-y-2">
            <h2 className="font-display text-2xl text-ink">2. Hanya Nama Panggilan Sementara</h2>
            <p className="font-bold text-muted leading-relaxed">
              Satu-satunya teks yang kamu ketik adalah nama panggilan (maksimal 12 huruf) dan
              pilihan avatar blob. Data ini hanya hidup di memori sementara (RAM) server selama
              room aktif.
            </p>
          </section>

          <section className="brutal-card p-6 space-y-2">
            <h2 className="font-display text-2xl text-ink">3. Otomatis Hilang Saat Room Tutup</h2>
            <p className="font-bold text-muted leading-relaxed">
              Begitu host menutup room, host terputus lebih dari 10 menit, atau room diam selama
              30 menit, seluruh data room, nama pemain, dan skor langsung dihapus otomatis. Tidak
              ada database permanen.
            </p>
          </section>

          <section className="brutal-card p-6 space-y-2">
            <h2 className="font-display text-2xl text-ink">4. Penyimpanan Lokal di Browsermu</h2>
            <p className="font-bold text-muted leading-relaxed">
              Browsermu hanya menyimpan preferensi lokal (suara ON/OFF, kurangi animasi, mode
              ringan) dan token sesi sementara agar kamu bisa menyambung ulang dalam 60 detik bila
              koneksi putus. Tidak ada pelacak iklan atau analitik pihak ketiga.
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
