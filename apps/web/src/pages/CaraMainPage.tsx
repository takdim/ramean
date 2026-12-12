import { Link } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';

export function CaraMainPage() {
  useDocumentTitle('Cara Main Ramean | Scan QR & HP Jadi Controller');
  const { createRoom, creating, error } = useCreateRoom();

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 max-w-5xl mx-auto w-full px-4 py-10 space-y-10 animate-stage-enter">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-4xl sm:text-6xl text-ink">
            Cara Main Ramean
          </h1>
          <p className="font-bold text-muted text-lg">
            Kurang dari 60 detik dari buka browser sampai ronde pertama. Nggak perlu kabel,
            nggak perlu download aplikasi, dan nggak perlu daftar akun.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-3 text-sm font-extrabold text-[#93000A]"
          >
            {error}
          </div>
        )}

        {/* Connected Flow Strip */}
        <section className="brutal-card overflow-hidden">
          <ol className="divide-y-[3px] divide-ink">
            <li className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-yellow border-[3px] border-ink shadow-brutal-xs flex items-center justify-center font-display text-3xl text-ink shrink-0">
                1
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl sm:text-3xl text-ink">Buka di Laptop atau TV</h2>
                <p className="font-bold text-muted leading-relaxed">
                  Buka Ramean di layar utama (laptop, proyektor, atau TV via HDMI/cast) lalu klik{' '}
                  <strong>Bikin Room</strong>. Layar akan menampilkan QR code besar dan kode 4 huruf.
                </p>
              </div>
            </li>

            <li className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-sky border-[3px] border-ink shadow-brutal-xs flex items-center justify-center font-display text-3xl text-ink shrink-0">
                2
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl sm:text-3xl text-ink">Scan QR Pakai HP</h2>
                <p className="font-bold text-muted leading-relaxed">
                  2 sampai 8 pemain scan QR pakai kamera HP (atau buka <code>/join</code> dan ketik
                  kode 4 huruf), isi nama panggilan, lalu pilih karakter blob favorit.
                </p>
              </div>
            </li>

            <li className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-coral border-[3px] border-ink shadow-brutal-xs flex items-center justify-center font-display text-3xl text-ink shrink-0">
                3
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl sm:text-3xl text-ink">Pilih Game &amp; Gaspol!</h2>
                <p className="font-bold text-muted leading-relaxed">
                  Host pilih game di lobby dan klik <strong>Mulai Main</strong>. Layar HP otomatis
                  berubah jadi tombol kuis atau joystick sesuai game yang dimainkan.
                </p>
              </div>
            </li>
          </ol>
        </section>

        {/* Practical Tips */}
        <section className="brutal-card p-6 sm:p-8 space-y-5">
          <h2 className="font-display text-3xl text-ink">Tips Biar Makin Lancar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">Suara &amp; Musik</h3>
              <p className="text-sm font-bold text-muted">
                Layar host memutar musik &amp; efek suara otomatis setelah klik pertama. HP pemain
                default-nya senyap sampai disentuh supaya tidak bentrok suara.
              </p>
            </div>
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">Koneksi Putus? Santai!</h3>
              <p className="text-sm font-bold text-muted">
                Kalau layar HP mati atau tab ketutup, buka lagi dalam 60 detik. Namamu dan
                slotmu otomatis balik lagi.
              </p>
            </div>
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">TV / Laptop Pelan?</h3>
              <p className="text-sm font-bold text-muted">
                Aktifkan <strong>Mode Ringan</strong> di bar atas host (atau klik saran otomatis
                kalau FPS turun) untuk mengurangi partikel dan beban grafis.
              </p>
            </div>
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">Kurangi Animasi</h3>
              <p className="text-sm font-bold text-muted">
                Klik tombol <strong>Kurangi Animasi</strong> kapan saja jika kamu lebih nyaman
                tanpa efek getar layar atau transisi pantul.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => createRoom()}
            disabled={creating}
            className="brutal-btn bg-coral hover:bg-coral-dark text-ink rounded-full px-8 py-4 min-h-[56px] text-xl"
          >
            Bikin Room Sekarang
          </button>
          <Link
            to="/join"
            className="brutal-btn bg-white hover:bg-cream-dim text-ink rounded-full px-8 py-4 min-h-[56px] text-xl"
          >
            Gabung dari HP
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
