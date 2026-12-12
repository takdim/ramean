import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRegisteredGames } from '@games/registry';
import { getRegisteredMabarMetas } from '@games-mabar/_core/registry';
import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { BlobAvatar } from '../components/BlobAvatar';
import { GamePreviewThumb } from '../components/GamePreviewThumb';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';
import { playCue, unlockAudio } from '../lib/audio';

export function LandingPage() {
  useDocumentTitle('Ramean | Main Bareng, HP Jadi Controller!');
  const games = useMemo(() => getRegisteredGames(), []);
  const mabarGames = useMemo(() => getRegisteredMabarMetas(), []);
  const { createRoom, creating, error } = useCreateRoom();
  const [playMode, setPlayMode] = useState<'shared' | 'mabar'>('shared');

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 w-full">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-4 pt-8 pb-12 md:pt-14 md:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left column */}
            <div className="lg:col-span-6 flex flex-col items-start gap-5">
              <h1 className="font-display text-5xl sm:text-6xl md:text-[68px] leading-[1.05] text-ink">
                Main bareng temen.
                <span className="block mt-2">
                  <span className="inline-block bg-coral text-ink px-4 py-1.5 rounded-2xl border-[3px] border-ink shadow-brutal rotate-[-1.5deg]">
                    HP jadi controller.
                  </span>
                </span>
              </h1>

              <p className="text-lg sm:text-xl font-bold text-muted max-w-lg leading-relaxed">
                Buka di laptop atau TV, temen tinggal scan QR pakai HP. Nggak perlu install
                aplikasi, nggak perlu bikin akun.
              </p>

              {error && (
                <div
                  role="alert"
                  className="w-full max-w-lg bg-[#FFDAD6] border-[3px] border-ink rounded-2xl px-4 py-3 text-sm font-extrabold text-[#93000A] shadow-brutal-sm"
                >
                  {error}
                </div>
              )}

              {/* Play Mode Switch: Layar Bersama vs Mabar HP */}
              <div
                role="group"
                aria-label="Pilih mode bermain"
                className="inline-flex bg-cream-dim p-1.5 rounded-2xl border-[3px] border-ink shadow-brutal-xs gap-1.5"
              >
                <button
                  type="button"
                  aria-pressed={playMode === 'shared'}
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    setPlayMode('shared');
                  }}
                  className={`min-h-[48px] px-4 py-2 rounded-xl font-extrabold text-sm transition-colors ${
                    playMode === 'shared'
                      ? 'bg-yellow text-ink border-[2px] border-ink shadow-brutal-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Layar Bersama
                </button>
                <button
                  type="button"
                  aria-pressed={playMode === 'mabar'}
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    setPlayMode('mabar');
                  }}
                  className={`min-h-[48px] px-4 py-2 rounded-xl font-extrabold text-sm transition-colors ${
                    playMode === 'mabar'
                      ? 'bg-sky text-ink border-[2px] border-ink shadow-brutal-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Mabar HP
                </button>
              </div>

              {playMode === 'shared' ? (
                <div className="flex flex-wrap gap-4 w-full pt-1">
                  <div className="flex flex-col items-start w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => createRoom()}
                      disabled={creating}
                      className="brutal-btn w-full sm:w-auto bg-coral hover:bg-coral-dark text-ink rounded-2xl px-7 py-4 min-h-[58px] text-xl sm:text-2xl"
                    >
                      <span>{creating ? 'Bikin Room...' : 'Bikin Room'}</span>
                    </button>
                    <span className="text-sm font-extrabold text-muted mt-2 pl-1">
                      Pencet ini di laptop atau TV
                    </span>
                  </div>

                  <div className="flex flex-col items-start w-full sm:w-auto">
                    <Link
                      to="/join"
                      onClick={() => {
                        unlockAudio();
                        playCue('ui_click');
                      }}
                      className="brutal-btn w-full sm:w-auto bg-white hover:bg-cream-dim text-ink rounded-2xl px-7 py-4 min-h-[58px] text-xl sm:text-2xl"
                    >
                      <span>Gabung Room</span>
                    </Link>
                    <span className="text-sm font-extrabold text-muted mt-2 pl-1">
                      Dari HP, ketik kode 4 huruf
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 w-full pt-1">
                  <p className="text-sm font-extrabold text-ink bg-sky/35 border-[2.5px] border-ink rounded-2xl px-4 py-2.5">
                    <strong>Mabar HP:</strong> Nggak butuh laptop atau TV. Main langsung dari HP
                    masing-masing, satu ruangan atau jarak jauh (VIP bisa tambah bot).
                  </p>
                  <div className="flex flex-wrap gap-4 w-full">
                    <Link
                      to="/mabar"
                      onClick={() => {
                        unlockAudio();
                        playCue('ui_click');
                      }}
                      className="brutal-btn w-full sm:w-auto bg-sky text-ink rounded-2xl px-7 py-4 min-h-[58px] text-xl sm:text-2xl"
                    >
                      Bikin Room Mabar HP
                    </Link>
                    <Link
                      to="/mabar?tab=join"
                      onClick={() => {
                        unlockAudio();
                        playCue('ui_click');
                      }}
                      className="brutal-btn w-full sm:w-auto bg-white hover:bg-cream-dim text-ink rounded-2xl px-7 py-4 min-h-[58px] text-xl sm:text-2xl"
                    >
                      Gabung Pakai Kode
                    </Link>
                  </div>
                  {mabarGames.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {mabarGames.map((g) => (
                        <Link
                          key={g.id}
                          to={`/mabar?game=${g.id}`}
                          onClick={() => {
                            unlockAudio();
                            playCue('ui_click');
                          }}
                          className="brutal-pill bg-white hover:bg-yellow text-ink px-3 py-1.5 text-xs transition-colors"
                        >
                          {g.badge} · {g.title}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p className="text-sm font-extrabold text-muted pt-1 border-t-[2px] border-ink/15 w-full max-w-lg">
                2-8 pemain · 18 game browser · Gratis tanpa akun
              </p>
            </div>

            {/* Right column: Retro Arcade TV Preview */}
            <div className="lg:col-span-6 flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[520px] rotate-[1.2deg] hover:rotate-0 transition-transform duration-200">
                {/* TV Antennas */}
                <div
                  className="absolute -top-7 left-1/2 -translate-x-1/2 flex items-end gap-8 pointer-events-none"
                  aria-hidden="true"
                >
                  <div className="w-1.5 h-10 bg-ink rotate-[-24deg] origin-bottom rounded-full flex items-start justify-center">
                    <div className="w-4 h-4 -mt-2 rounded-full bg-coral border-[2.5px] border-ink" />
                  </div>
                  <div className="w-1.5 h-10 bg-ink rotate-[24deg] origin-bottom rounded-full flex items-start justify-center">
                    <div className="w-4 h-4 -mt-2 rounded-full bg-yellow border-[2.5px] border-ink" />
                  </div>
                </div>

                {/* Main TV Frame */}
                <div className="relative z-10 bg-white border-[4px] border-ink rounded-[28px] p-4 sm:p-5 shadow-brutal-xl">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b-[3px] border-ink">
                    <div className="flex items-center gap-2">
                      <span className="brutal-pill bg-coral text-ink px-3 py-0.5 text-xs">
                        <span className="w-2 h-2 rounded-full bg-ink" aria-hidden="true" />
                        LIVE · 4 PEMAIN
                      </span>
                      <span className="text-xs font-extrabold text-muted">
                        KODE: <strong className="font-display text-base text-ink">KXTP</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="w-3.5 h-3.5 rounded-full bg-yellow border-[2px] border-ink" />
                      <span className="w-3.5 h-3.5 rounded-full bg-sky border-[2px] border-ink" />
                      <span className="w-3.5 h-3.5 rounded-full bg-coral border-[2px] border-ink" />
                    </div>
                  </div>

                  {/* Mock Live Quiz Preview Screen */}
                  <div className="rounded-2xl border-[3px] border-ink bg-cream p-4 sm:p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="brutal-pill bg-yellow text-ink px-3 py-0.5 text-xs">
                        KUIS CEPAT · SOAL 3/10
                      </span>
                      <span className="font-display text-lg text-coral-ink">11 detik</span>
                    </div>

                    <div className="bg-white border-[3px] border-ink rounded-2xl p-3.5 shadow-brutal-sm">
                      <p className="font-display text-xl sm:text-2xl text-ink leading-snug">
                        Ibukota provinsi Jawa Tengah adalah...
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-sm font-extrabold">
                      <div className="bg-coral text-ink border-[2.5px] border-ink rounded-xl px-3 py-2 shadow-brutal-xs">
                        ▲ A. Surabaya
                      </div>
                      <div className="bg-sky text-ink border-[2.5px] border-ink rounded-xl px-3 py-2 shadow-brutal-xs">
                        ● B. Semarang
                      </div>
                      <div className="bg-yellow text-ink border-[2.5px] border-ink rounded-xl px-3 py-2 shadow-brutal-xs">
                        ■ C. Bandung
                      </div>
                      <div className="bg-mint text-ink border-[2.5px] border-ink rounded-xl px-3 py-2 shadow-brutal-xs">
                        ★ D. Solo
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex -space-x-2">
                        {(['ceria', 'centil', 'kaget', 'hype'] as const).map((id) => (
                          <div
                            key={id}
                            className="w-10 h-10 rounded-full bg-white border-[2.5px] border-ink flex items-center justify-center shadow-brutal-xs"
                          >
                            <BlobAvatar avatar={id} size={32} />
                          </div>
                        ))}
                      </div>
                      <span className="text-xs font-extrabold text-muted">
                        4/4 pemain udah jawab!
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Registered Games Preview (shows selected playMode first, both modes always discoverable) */}
        {(() => {
          const sharedSection = games.length > 0 && (
            <section key="shared" className="max-w-6xl mx-auto px-4 py-10 md:py-14">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-display text-4xl sm:text-5xl text-ink">
                    Coba yang ini dulu!
                  </h2>
                  <p className="font-bold text-muted mt-1">
                    Mode Layar Bersama (laptop/TV + HP controller). Bikin room dan pilih game dari lobby.
                  </p>
                </div>
                <Link
                  to="/games"
                  className="brutal-btn bg-white hover:bg-cream-dim text-ink rounded-full px-5 py-2.5 min-h-[48px] text-base self-start sm:self-auto"
                >
                  Lihat semua game
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {games.map((game, idx) => {
                  const isFeatured = idx === 0;
                  return (
                    <div
                      key={game.meta.id}
                      className={`group brutal-card p-5 flex flex-col justify-between gap-4 ${
                        isFeatured ? 'md:col-span-2 lg:col-span-2 lg:flex-row lg:items-stretch' : ''
                      }`}
                    >
                      <div className={isFeatured ? 'lg:w-7/12 flex flex-col justify-center' : 'space-y-3'}>
                        <GamePreviewThumb
                          gameId={game.meta.id}
                          title={game.meta.name}
                          badge={game.meta.badge}
                          accentColor={game.meta.accentColor}
                        />
                        {!isFeatured && (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="brutal-pill px-3 py-1 text-xs text-ink"
                                style={{ backgroundColor: game.meta.accentColor }}
                              >
                                {game.meta.badge}
                              </span>
                              <span className="text-xs font-extrabold text-muted">
                                ~{Math.round(game.meta.estimatedSeconds / 60)} menit
                              </span>
                            </div>
                            <h3 className="font-display text-3xl text-ink">{game.meta.name}</h3>
                            <p className="font-bold text-muted mt-1.5 leading-relaxed">
                              {game.meta.description}
                            </p>
                          </>
                        )}
                      </div>

                      {isFeatured ? (
                        <div className="lg:w-5/12 flex flex-col justify-between gap-4">
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="brutal-pill px-3 py-1 text-xs text-ink"
                                style={{ backgroundColor: game.meta.accentColor }}
                              >
                                {game.meta.badge}
                              </span>
                              <span className="text-xs font-extrabold text-muted">
                                ~{Math.round(game.meta.estimatedSeconds / 60)} menit
                              </span>
                            </div>
                            <h3 className="font-display text-3xl sm:text-4xl text-ink">
                              {game.meta.name}
                            </h3>
                            <p className="font-bold text-muted leading-relaxed">
                              {game.meta.description}
                            </p>
                          </div>

                          <div className="pt-4 border-t-[2px] border-ink/15 flex items-center justify-between gap-2">
                            <span className="text-sm font-extrabold text-muted">
                              {game.meta.minPlayers}-{game.meta.maxPlayers} Pemain
                            </span>
                            <button
                              type="button"
                              onClick={() => createRoom(game.meta.id)}
                              className="brutal-btn bg-yellow hover:bg-yellow-dim text-ink rounded-xl px-5 py-2.5 min-h-[48px] text-base"
                            >
                              Main Sekarang
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-4 border-t-[2px] border-ink/15 flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-muted">
                            {game.meta.minPlayers}-{game.meta.maxPlayers} Pemain
                          </span>
                          <button
                            type="button"
                            onClick={() => createRoom(game.meta.id)}
                            className="brutal-btn bg-yellow hover:bg-yellow-dim text-ink rounded-xl px-4 py-2 min-h-[48px] text-base"
                          >
                            Main Sekarang
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );

          const mabarSection = mabarGames.length > 0 && (
            <section key="mabar" className="max-w-6xl mx-auto px-4 py-10 md:py-14">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-display text-4xl sm:text-5xl text-ink">
                    Main langsung dari HP!
                  </h2>
                  <p className="font-bold text-muted mt-1">
                    Mode Mabar HP tanpa layar TV. Cocok buat satu ruangan atau jarak jauh, bisa tambah bot.
                  </p>
                </div>
                <Link
                  to="/mabar"
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                  }}
                  className="brutal-btn bg-sky hover:bg-sky/85 text-ink rounded-full px-5 py-2.5 min-h-[48px] text-base self-start sm:self-auto"
                >
                  Buka Mabar HP
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {mabarGames.map((game) => (
                  <div
                    key={game.id}
                    className="group brutal-card p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <GamePreviewThumb
                        gameId={game.id}
                        title={game.title}
                        badge={game.badge}
                        accentColor={game.accentColor}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="brutal-pill px-3 py-1 text-xs text-ink"
                          style={{ backgroundColor: game.accentColor }}
                        >
                          {game.badge}
                        </span>
                        <span className="text-xs font-extrabold text-muted">
                          ~{Math.max(1, Math.round(game.estimatedDurationSec / 60))} menit
                        </span>
                      </div>
                      <h3 className="font-display text-3xl text-ink">{game.title}</h3>
                      <p className="font-bold text-muted mt-1.5 leading-relaxed">
                        {game.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t-[2px] border-ink/15 flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-muted">
                        {game.minPlayers}-{game.maxPlayers} Pemain
                        {game.supportsBots ? ' · Bot' : ''}
                      </span>
                      <Link
                        to={`/mabar?game=${game.id}`}
                        onClick={() => {
                          unlockAudio();
                          playCue('ui_click');
                        }}
                        className="brutal-btn bg-sky hover:bg-sky/85 text-ink rounded-xl px-4 py-2 min-h-[48px] text-base"
                      >
                        Main di HP
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );

          return playMode === 'mabar' ? (
            <>
              {mabarSection}
              {sharedSection}
            </>
          ) : (
            <>
              {sharedSection}
              {mabarSection}
            </>
          );
        })()}

        {/* Alur Main: horizontal connected strip (varied rhythm from game grid) */}
        <section className="max-w-6xl mx-auto px-4 py-10 md:py-14">
          <div className="brutal-card overflow-hidden">
            <div className="bg-cream-dim border-b-[3px] border-ink px-6 py-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-3xl sm:text-4xl text-ink">
                  Gimana cara mainnya?
                </h2>
                <p className="font-bold text-muted mt-1">
                  Kurang dari semenit dari buka browser sampai mulai ronde pertama.
                </p>
              </div>
              <Link
                to="/cara-main"
                className="font-extrabold text-sm text-coral-ink hover:underline decoration-2 shrink-0"
              >
                Baca panduan lengkap
              </Link>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-3 divide-y-[3px] md:divide-y-0 md:divide-x-[3px] divide-ink">
              <li className="p-6 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-yellow border-[2.5px] border-ink flex items-center justify-center font-display text-2xl text-ink shrink-0">
                    1
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-coral-ink">
                    Layar Bersama
                  </span>
                </div>
                <h3 className="font-display text-2xl text-ink pt-1">Buka di Laptop / TV</h3>
                <p className="font-bold text-muted leading-relaxed">
                  Klik <strong>Bikin Room</strong> di laptop atau TV. Layar ini menampilkan QR
                  code, kode 4 huruf, dan arena game.
                </p>
              </li>

              <li className="p-6 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-sky border-[2.5px] border-ink flex items-center justify-center font-display text-2xl text-ink shrink-0">
                    2
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-sky-ink">
                    Scan &amp; Masuk
                  </span>
                </div>
                <h3 className="font-display text-2xl text-ink pt-1">Scan QR Pakai HP</h3>
                <p className="font-bold text-muted leading-relaxed">
                  Temen-temen tinggal scan QR atau ketik kode 4 huruf di browser HP, pilih nama
                  dan avatar blob favorit.
                </p>
              </li>

              <li className="p-6 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-coral border-[2.5px] border-ink flex items-center justify-center font-display text-2xl text-ink shrink-0">
                    3
                  </span>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-coral-ink">
                    Gaspol!
                  </span>
                </div>
                <h3 className="font-display text-2xl text-ink pt-1">Langsung Gas Main!</h3>
                <p className="font-bold text-muted leading-relaxed">
                  Layar HP otomatis berubah jadi tombol jawaban atau stik sesuai game. Main lagi
                  atau ganti game kapan saja dari lobby.
                </p>
              </li>
            </ol>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="max-w-6xl mx-auto px-4 pb-16">
          <div className="bg-coral border-[4px] border-ink rounded-[28px] p-8 md:p-12 shadow-brutal-xl flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="text-center lg:text-left max-w-xl">
              <h2 className="font-display text-3xl sm:text-5xl text-ink leading-tight">
                Udah pada ngumpul di satu tempat?
              </h2>
              <p className="font-extrabold text-ink/90 text-lg mt-2">
                Satu layar buat semua, HP masing-masing jadi controller. Gratis, tanpa login!
              </p>
            </div>

            <button
              type="button"
              onClick={() => createRoom()}
              disabled={creating}
              className="brutal-btn bg-white hover:bg-cream text-ink rounded-2xl px-8 py-5 min-h-[60px] text-2xl w-full lg:w-auto"
            >
              Bikin Room Sekarang
            </button>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
