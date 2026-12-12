import { Link } from 'react-router-dom';
import { getRegisteredGames } from '@games/registry';
import { BrandMark } from './TopBar';

export function SiteFooter() {
  const games = getRegisteredGames();

  return (
    <footer className="w-full bg-cream-dim border-t-[3px] border-ink mt-auto">
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          <div className="md:col-span-6 space-y-3">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="w-9 h-9 bg-yellow border-[2.5px] border-ink rounded-full flex items-center justify-center shadow-brutal-xs">
                <BrandMark size={20} />
              </span>
              <span className="font-display text-3xl text-ink">
                Rame<span className="text-coral-ink">an</span>
              </span>
            </Link>
            <p className="font-extrabold text-ink max-w-md leading-snug">
              Party game di browser. Laptop atau TV jadi layar, HP jadi controller. Gratis,
              tanpa install, tanpa akun.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {games.map((game) => (
                <span
                  key={game.meta.id}
                  className="brutal-pill bg-white text-ink px-3 py-1 text-xs"
                >
                  {game.meta.name}
                </span>
              ))}
            </div>
          </div>

          <div className="md:col-span-3 space-y-2">
            <h2 className="font-display text-xl uppercase tracking-wider text-ink">
              Navigasi
            </h2>
            <ul className="space-y-1.5 font-extrabold text-muted">
              <li>
                <Link to="/" className="hover:text-ink hover:underline decoration-2">
                  Beranda
                </Link>
              </li>
              <li>
                <Link to="/games" className="hover:text-ink hover:underline decoration-2">
                  Katalog Games
                </Link>
              </li>
              <li>
                <Link to="/cara-main" className="hover:text-ink hover:underline decoration-2">
                  Cara Main
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-ink hover:underline decoration-2">
                  Tanya Jawab (FAQ)
                </Link>
              </li>
              <li>
                <Link to="/privasi" className="hover:text-ink hover:underline decoration-2">
                  Privasi
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-2">
            <h2 className="font-display text-xl uppercase tracking-wider text-ink">
              Info Room
            </h2>
            <div className="bg-white border-[3px] border-ink rounded-2xl p-4 shadow-brutal-sm">
              <div className="text-xs font-extrabold uppercase text-muted">
                Kapasitas Pemain
              </div>
              <div className="font-display text-2xl text-coral-ink mt-0.5">2 - 8 Pemain</div>
              <p className="text-xs font-bold text-muted mt-1.5 leading-snug">
                Scan QR code di layar TV atau ketik kode 4 huruf di browser HP.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-4 border-t-[2px] border-ink/20 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-extrabold text-muted">
          <span>Ramean · Main bareng lebih seru di satu ruangan.</span>
          <span>Tanpa akun · Tanpa install · 100% browser</span>
        </div>
      </div>
    </footer>
  );
}
