import { Link } from 'react-router-dom';
import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { BlobAvatar } from '../components/BlobAvatar';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';

export function NotFoundPage() {
  useDocumentTitle('404 — Halaman Tidak Ditemukan | Ramean');
  const { createRoom, creating } = useCreateRoom();

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-12 animate-stage-enter">
        <div className="brutal-card max-w-lg w-full p-8 sm:p-10 text-center space-y-5">
          <div className="w-24 h-24 mx-auto rounded-[28px] bg-sky border-[3.5px] border-ink shadow-brutal flex items-center justify-center">
            <BlobAvatar avatar="kaget" size={74} />
          </div>

          <span className="brutal-pill bg-yellow text-ink px-4 py-1 text-sm font-display">
            ERROR 404
          </span>

          <h1 className="font-display text-4xl sm:text-5xl text-ink">
            Waduh, Nyasar ke Luar Arena!
          </h1>

          <p className="font-bold text-muted">
            Halaman yang kamu cari nggak ada. Balik ke beranda atau langsung gabung room yuk!
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/"
              className="brutal-btn bg-coral hover:bg-coral-dark text-ink rounded-full px-6 py-3.5 min-h-[52px] text-lg"
            >
              🏠 Ke Beranda
            </Link>
            <Link
              to="/join"
              className="brutal-btn bg-white hover:bg-cream-dim text-ink rounded-full px-6 py-3.5 min-h-[52px] text-lg"
            >
              📱 Gabung Room
            </Link>
            <Link
              to="/games"
              className="brutal-btn bg-yellow hover:bg-yellow-dim text-ink rounded-full px-6 py-3.5 min-h-[52px] text-lg"
            >
              🎮 Lihat Games
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
