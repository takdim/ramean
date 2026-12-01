import { Link } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';

export function CaraMainPage() {
  useDocumentTitle('Cara Main Ramean — Scan QR & HP Jadi Controller');
  const { createRoom, creating, error } = useCreateRoom();

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 max-w-5xl mx-auto w-full px-4 py-10 space-y-10 animate-stage-enter">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <span className="brutal-pill bg-sky text-ink px-4 py-1 text-xs">
            💡 PANDUAN CEPAT · KURANG DARI 60 DETIK
          </span>
          <h1 className="font-display text-4xl sm:text-6xl text-ink">
            Cara Main Ramean
          </h1>
          <p className="font-bold text-muted text-lg">
            Nggak perlu kabel, nggak perlu download aplikasi, dan nggak perlu daftar akun.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-3 text-sm font-extrabold text-[#93000A]"
          >
            ⚠️ {error}
          </div>
        )}

        {/* 3 Visual Steps */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="brutal-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-14 h-14 rounded-2xl bg-yellow border-[3px] border-ink shadow-brutal-sm flex items-center justify-center font-display text-3xl">
                1
              </div>
              <span className="text-4xl" aria-hidden="true">💻</span>
            </div>
            <h2 className="font-display text-2xl text-ink">Buka di Laptop / TV</h2>
            <p className="font-bold text-muted leading-relaxed">
              Buka Ramean di layar utama (laptop, proyektor, atau TV via HDMI/cast) lalu klik{' '}
              <strong>Bikin Room</strong>. Layar akan menampilkan QR code besar dan kode 4 huruf.
            </p>
          </div>

          <div className="brutal-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-14 h-14 rounded-2xl bg-sky border-[3px] border-ink shadow-brutal-sm flex items-center justify-center font-display text-3xl">
                2
              </div>
              <span className="text-4xl" aria-hidden="true">📱</span>
            </div>
            <h2 className="font-display text-2xl text-ink">Scan QR Pakai HP</h2>
            <p className="font-bold text-muted leading-relaxed">
              2 sampai 8 pemain scan QR pakai kamera HP (atau buka <code>/join</code> dan ketik
              kode 4 huruf), isi nama panggilan, lalu pilih karakter blob favorit.
            </p>
          </div>

          <div className="brutal-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="w-14 h-14 rounded-2xl bg-coral text-ink border-[3px] border-ink shadow-brutal-sm flex items-center justify-center font-display text-3xl">
                3
              </div>
              <span className="text-4xl" aria-hidden="true">🕹️</span>
            </div>
            <h2 className="font-display text-2xl text-ink">Pilih Game &amp; Gaspol!</h2>
            <p className="font-bold text-muted leading-relaxed">
              Host pilih game di lobby dan klik <strong>Mulai Main</strong>. Layar HP otomatis
              berubah jadi tombol kuis atau joystick sesuai game yang dimainkan!
            </p>
          </div>
        </section>

        {/* Practical Tips */}
        <section className="brutal-card p-6 sm:p-8 space-y-5">
          <h2 className="font-display text-3xl text-ink">Tips Biar Makin Lancar</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">🔊 Suara &amp; Musik</h3>
              <p className="text-sm font-bold text-muted">
                Layar host memutar musik &amp; efek suara otomatis setelah klik pertama. HP pemain
                default-nya senyap sampai disentuh supaya tidak bentrok suara.
              </p>
            </div>
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">📡 Koneksi Putus? Santai!</h3>
              <p className="text-sm font-bold text-muted">
                Kalau layar HP mati atau tab ketutup, buka lagi dalam 60 detik — namamu dan
                slotmu otomatis balik lagi.
              </p>
            </div>
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">📺 TV / Laptop Pelan?</h3>
              <p className="text-sm font-bold text-muted">
                Aktifkan <strong>Mode Ringan</strong> di bar atas host (atau klik saran otomatis
                kalau FPS turun) untuk mengurangi partikel dan beban grafis.
              </p>
            </div>
            <div className="bg-cream border-[2.5px] border-ink rounded-2xl p-4 space-y-1">
              <h3 className="font-display text-xl text-ink">🧘 Kurangi Animasi</h3>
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
            className="brutal-btn bg-coral hover:bg-coral-dark text-ink rounded-full px-8 py-4 min-h-[56px] text-xl cursor-pointer"
          >
            🎮 Bikin Room Sekarang
          </button>
          <Link
            to="/join"
            className="brutal-btn bg-white hover:bg-cream-dim text-ink rounded-full px-8 py-4 min-h-[56px] text-xl"
          >
            📱 Gabung dari HP
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
