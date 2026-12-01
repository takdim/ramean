import { useState } from 'react';
import { TopBar } from '../components/TopBar';
import { SiteFooter } from '../components/SiteFooter';
import { useCreateRoom, useDocumentTitle } from '../lib/createRoom';
import { playCue, unlockAudio } from '../lib/audio';

export const FAQ_ITEMS = [
  {
    q: 'Apakah harus install aplikasi atau daftar akun?',
    a: 'Tidak sama sekali! Ramean jalan 100% di browser (Chrome, Safari, Firefox, Edge). Cukup buka situsnya, scan QR, isi nama panggilan, langsung main.',
  },
  {
    q: 'Berapa orang yang bisa main dalam satu room?',
    a: 'Minimal 2 pemain dan maksimal 8 pemain dalam satu room. Semua pemain bisa ganti-ganti game dari lobby tanpa perlu scan QR ulang.',
  },
  {
    q: 'Harus di satu Wi-Fi yang sama?',
    a: 'Kalau kamu menjalankan Ramean secara lokal di laptop untuk nongkrong, iya — pastikan laptop dan semua HP ada di Wi-Fi yang sama lalu scan QR alamat LAN. Kalau di-host di internet (publik), pemain bisa pakai Wi-Fi atau paket data masing-masing.',
  },
  {
    q: 'Apa yang terjadi kalau HP terkunci atau sinyal putus sebentar?',
    a: 'Slot pemain dicadangkan selama 60 detik. Begitu layar HP nyala atau tab dibuka kembali, Ramean otomatis menyambungkan ulang ke pemain yang sama.',
  },
  {
    q: 'Bagaimana kalau tab host tidak sengaja ter-refresh atau internet host putus?',
    a: 'Room tetap hidup hingga 10 menit kalau host terputus. Layar HP otomatis menampilkan status jeda sambil menunggu host kembali. Begitu host buka lagi URL room-nya, sesi host pulih otomatis.',
  },
  {
    q: 'Kenapa suara tidak langsung bunyi di HP iPhone (Safari iOS)?',
    a: 'Safari iOS memblokir audio sampai pengguna menyentuh layar terlebih dulu. Di Ramean, HP pemain memang sengaja senyap sampai kamu sentuh pertama kali, dan kamu bisa atur kapan saja lewat tombol Suara di pojok atas.',
  },
  {
    q: 'Bisa main di TV yang spesifikasinya pas-pasan?',
    a: 'Bisa! Aktifkan "Mode Ringan" di bar atas layar host untuk menurunkan resolusi render kanvas dan partikel. Kalau FPS turun di bawah 40 selama 5 detik, Ramean juga otomatis menawarkan tombol Mode Ringan.',
  },
];

export function FaqPage() {
  useDocumentTitle('Tanya Jawab (FAQ) — Ramean');
  const { createRoom, creating } = useCreateRoom();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <TopBar onCreateRoom={() => createRoom()} creating={creating} />

      <main id="main-content" className="flex-1 max-w-4xl mx-auto w-full px-4 py-10 space-y-8 animate-stage-enter">
        <div className="text-center space-y-2">
          <span className="brutal-pill bg-yellow text-ink px-4 py-1 text-xs">
            ❓ TANYA JAWAB
          </span>
          <h1 className="font-display text-4xl sm:text-6xl text-ink">
            Pertanyaan yang Sering Ditanyain
          </h1>
          <p className="font-bold text-muted text-lg">
            Jawaban singkat soal cara main, koneksi, dan perangkat.
          </p>
        </div>

        <div className="space-y-3.5">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            return (
              <div
                key={item.q}
                className="bg-white border-[3px] border-ink rounded-[22px] shadow-brutal overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => {
                    unlockAudio();
                    playCue('ui_click');
                    setOpenIndex(isOpen ? null : idx);
                  }}
                  className="w-full min-h-[60px] px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-cream transition-colors"
                >
                  <span className="font-display text-xl sm:text-2xl text-ink leading-snug">
                    {item.q}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-9 h-9 rounded-full border-[2.5px] border-ink flex items-center justify-center font-black text-lg shrink-0 transition-transform ${
                      isOpen ? 'bg-yellow rotate-45' : 'bg-cream-dim'
                    }`}
                  >
                    +
                  </span>
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    className="px-5 pb-5 pt-1 border-t-[2px] border-ink/15 font-bold text-muted leading-relaxed"
                  >
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
