import { useMemo, useState } from 'react';
import {
  MANUAL_SECTIONS,
  MAZE_BLUEPRINTS,
  MORSE_ALPHABET,
  MORSE_ENTRIES,
  PASSWORD_WORDS,
  SAKLAR_BASE_TABLE,
  SIMON_MAPS,
  SYMBOL_COLUMNS,
  formatFreqMhz,
  type BombModuleKind,
  type SaklarCode,
} from '@games-mabar/jinak-bom/modules';
import { playCue, unlockAudio } from '../lib/audio';
import { MazeSvg, SymbolGlyph } from './JinakBomArt';

export type ManualTabId = BombModuleKind | 'rewel';

interface ScratchpadState {
  vowel: 'unknown' | 'yes' | 'no';
  odd: 'unknown' | 'odd' | 'even';
  batteries: number | null;
  pln: boolean;
  gas: boolean;
  bap: boolean;
  usb: boolean;
  lan: boolean;
  hdmi: boolean;
  memoryNotes: [string, string, string, string];
}

const INITIAL_SCRATCHPAD: ScratchpadState = {
  vowel: 'unknown',
  odd: 'unknown',
  batteries: null,
  pln: false,
  gas: false,
  bap: false,
  usb: false,
  lan: false,
  hdmi: false,
  memoryNotes: ['', '', '', ''],
};

function formatMorsePretty(code: string): string {
  return code.replace(/\./g, '•').replace(/-/g, '▬');
}

export function JinakBomManual({
  activeTab,
  onSelectTab,
}: {
  activeTab: ManualTabId;
  onSelectTab: (tab: ManualTabId) => void;
}) {
  const [showScratchpad, setShowScratchpad] = useState(false);
  const [pad, setPad] = useState<ScratchpadState>(INITIAL_SCRATCHPAD);
  const [passwordFilter, setPasswordFilter] = useState('');

  const filteredPasswords = useMemo(() => {
    const clean = passwordFilter.trim().toUpperCase();
    if (!clean) return PASSWORD_WORDS;
    // Match words that contain all typed filter letters in order OR match substring
    return PASSWORD_WORDS.filter((w) => {
      if (w.includes(clean)) return true;
      return clean.split('').every((ch) => w.includes(ch));
    });
  }, [passwordFilter]);

  return (
    <div className="brutal-card bg-[#FFFDF2] p-3.5 land:p-3 space-y-3">
      {/* Classified Dossier Header */}
      <div className="flex items-start justify-between gap-2 border-b-[2.5px] border-ink/20 pb-2.5">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#B91C1C]">
            <span className="px-1.5 py-0.5 border-[1.5px] border-[#B91C1C] rounded rotate-[-2deg]">
              RAHASIA
            </span>
            <span>DOSSIER PENJINAK BOM · EDISI v2</span>
          </div>
          <h2 className="font-display text-xl land:text-lg text-ink mt-0.5">
            📖 Buku Panduan Ahli Manual
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            unlockAudio();
            playCue('ui_click');
            setShowScratchpad((s) => !s);
          }}
          className={`shrink-0 px-2.5 py-1.5 rounded-xl border-[2.5px] border-ink text-[11px] font-black cursor-pointer ${
            showScratchpad ? 'bg-yellow text-ink shadow-brutal-xs' : 'bg-white text-ink'
          }`}
        >
          📝 {showScratchpad ? 'Tutup Catatan' : 'Catatan'}
        </button>
      </div>

      {/* Collapsible Interactive Field Scratchpad (Zero Cheating — Expert Records Manually!) */}
      {showScratchpad && (
        <div className="bg-[#FEF9C3] border-[2.5px] border-ink rounded-2xl p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-display text-sm text-ink">📝 Catatan Lapangan (Isi dari Info Teknisi)</span>
            <button
              type="button"
              onClick={() => setPad(INITIAL_SCRATCHPAD)}
              className="text-[10px] font-black underline text-[#93000A] cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="bg-white/90 border border-ink rounded-lg p-1.5 flex items-center justify-between gap-1">
              <span className="font-black">Seri Vokal:</span>
              <div className="flex gap-1">
                {(['yes', 'no'] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPad((p) => ({ ...p, vowel: p.vowel === val ? 'unknown' : val }))}
                    className={`px-1.5 py-0.5 rounded border border-ink font-black cursor-pointer ${
                      pad.vowel === val ? 'bg-mint text-ink' : 'bg-cream text-muted'
                    }`}
                  >
                    {val === 'yes' ? 'Ada' : 'Tdk'}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white/90 border border-ink rounded-lg p-1.5 flex items-center justify-between gap-1">
              <span className="font-black">Digit Akhir:</span>
              <div className="flex gap-1">
                {(['odd', 'even'] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPad((p) => ({ ...p, odd: p.odd === val ? 'unknown' : val }))}
                    className={`px-1.5 py-0.5 rounded border border-ink font-black cursor-pointer ${
                      pad.odd === val ? 'bg-sky text-ink' : 'bg-cream text-muted'
                    }`}
                  >
                    {val === 'odd' ? 'Ganjil' : 'Genap'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-black">🔋:</span>
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPad((p) => ({ ...p, batteries: p.batteries === n ? null : n }))}
                className={`w-6 h-6 rounded border border-ink font-black cursor-pointer ${
                  pad.batteries === n ? 'bg-coral text-white' : 'bg-white text-ink'
                }`}
              >
                {n}
              </button>
            ))}
            <span className="font-black ml-1">LED:</span>
            {(
              [
                ['pln', 'PLN'],
                ['gas', 'GAS'],
                ['bap', 'BAP'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPad((p) => ({ ...p, [k]: !p[k] }))}
                className={`px-1.5 py-0.5 rounded border border-ink font-black cursor-pointer ${
                  pad[k] ? 'bg-[#22C55E] text-ink' : 'bg-white text-muted'
                }`}
              >
                {label}
              </button>
            ))}
            <span className="font-black ml-1">Port:</span>
            {(
              [
                ['usb', 'USB'],
                ['lan', 'LAN'],
                ['hdmi', 'HDMI'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPad((p) => ({ ...p, [k]: !p[k] }))}
                className={`px-1.5 py-0.5 rounded border border-ink font-black cursor-pointer ${
                  pad[k] ? 'bg-sky text-ink' : 'bg-white text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Memory Stage Quick Notes */}
          <div className="grid grid-cols-4 gap-1">
            {pad.memoryNotes.map((val, idx) => (
              <input
                key={idx}
                type="text"
                maxLength={12}
                value={val}
                onChange={(e) => {
                  const next = [...pad.memoryNotes] as [string, string, string, string];
                  next[idx] = e.target.value;
                  setPad((p) => ({ ...p, memoryNotes: next }));
                }}
                placeholder={`M${idx + 1}: P/A`}
                className="px-1.5 py-1 rounded-lg bg-white border border-ink text-[10px] font-bold text-ink"
              />
            ))}
          </div>
        </div>
      )}

      {/* Chapter Navigation Grid (10 chapters: 9 modules + Needy Valve) */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {MANUAL_SECTIONS.map((sec) => {
          const active = activeTab === sec.kind;
          return (
            <button
              key={sec.kind}
              type="button"
              onClick={() => {
                unlockAudio();
                playCue('ui_click');
                onSelectTab(sec.kind);
              }}
              className={`shrink-0 px-2.5 py-1.5 min-h-[38px] rounded-xl border-[2.5px] border-ink font-extrabold text-[11px] cursor-pointer ${
                active
                  ? 'bg-yellow text-ink shadow-brutal-xs'
                  : sec.kind === 'rewel'
                    ? 'bg-[#FFE5DD] text-[#93000A]'
                    : 'bg-white text-ink hover:bg-cream-dim'
              }`}
            >
              {sec.emoji} {sec.shortTitle}
            </button>
          );
        })}
      </div>

      {/* Chapter Content */}
      <div className="space-y-2.5 text-xs text-ink leading-relaxed max-h-[54vh] land:max-h-[60vh] overflow-y-auto pr-1">
        {/* 1. KABEL BERWARNA (3–6 KABEL) */}
        {activeTab === 'kabel' && (
          <div className="space-y-2">
            <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 space-y-1">
              <div className="font-display text-sm text-[#1E3A8A]">✂️ 3 KABEL (atas → bawah):</div>
              <ol className="list-decimal list-inside space-y-0.5 font-bold">
                <li><strong>0 Merah</strong> → potong <strong>kabel ke-2</strong>.</li>
                <li>Kabel terakhir <strong>Putih</strong> → potong <strong>kabel ke-3 (terakhir)</strong>.</li>
                <li>Lebih dari 1 <strong>Biru</strong> → potong <strong>Biru terakhir</strong>.</li>
                <li>Selain itu → potong <strong>kabel ke-3 (terakhir)</strong>.</li>
              </ol>
            </div>

            <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 space-y-1">
              <div className="font-display text-sm text-coral-dark">✂️ 4 KABEL:</div>
              <ol className="list-decimal list-inside space-y-0.5 font-bold">
                <li>Lebih dari 1 <strong>Merah</strong> + digit akhir Seri <strong>GANJIL</strong> → potong <strong>Merah terakhir</strong>.</li>
                <li>Kabel terakhir <strong>Kuning</strong> + <strong>0 Merah</strong> → potong <strong>kabel ke-1</strong>.</li>
                <li>Tepat 1 <strong>Biru</strong> → potong <strong>kabel ke-1</strong>.</li>
                <li>Lebih dari 1 <strong>Kuning</strong> → potong <strong>kabel ke-4</strong>.</li>
                <li>Selain itu → potong <strong>kabel ke-2</strong>.</li>
              </ol>
            </div>

            <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 space-y-1">
              <div className="font-display text-sm text-ink">✂️ 5 KABEL:</div>
              <ol className="list-decimal list-inside space-y-0.5 font-bold">
                <li>Kabel terakhir <strong>Hijau</strong> + digit akhir Seri <strong>GANJIL</strong> → potong <strong>kabel ke-4</strong>.</li>
                <li>Tepat 1 <strong>Merah</strong> + lebih dari 1 <strong>Kuning</strong> → potong <strong>kabel ke-1</strong>.</li>
                <li><strong>0 Hijau</strong> → potong <strong>kabel ke-2</strong>.</li>
                <li>Lebih dari 1 <strong>Putih</strong> + <strong>Baterai ≥ 2</strong> → potong <strong>kabel ke-5</strong>.</li>
                <li>Selain itu → potong <strong>kabel ke-3</strong>.</li>
              </ol>
            </div>

            <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 space-y-1">
              <div className="font-display text-sm text-[#93000A]">✂️ 6 KABEL:</div>
              <ol className="list-decimal list-inside space-y-0.5 font-bold">
                <li><strong>0 Kuning</strong> + digit akhir Seri <strong>GANJIL</strong> → potong <strong>kabel ke-3</strong>.</li>
                <li>Tepat 1 <strong>Kuning</strong> + lebih dari 1 <strong>Putih</strong> → potong <strong>kabel ke-4</strong>.</li>
                <li><strong>0 Merah</strong> + ada <strong>Port LAN</strong> → potong <strong>kabel ke-6 (terakhir)</strong>.</li>
                <li>Minimal 2 <strong>Biru</strong> → potong <strong>Biru terakhir</strong>.</li>
                <li>Selain itu → potong <strong>kabel ke-4</strong>.</li>
              </ol>
            </div>
          </div>
        )}

        {/* 2. TOMBOL RAKSASA */}
        {activeTab === 'tombol' && (
          <div className="space-y-2.5">
            <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 space-y-1">
              <div className="font-display text-sm text-coral-dark">
                Langkah 1: Ketuk Cepat atau Tahan? (stop di syarat pertama)
              </div>
              <ol className="list-decimal list-inside space-y-1 font-bold">
                <li>Tombol <strong>BIRU</strong> bertuliskan <strong>"BATAL"</strong> → <strong>TAHAN</strong>.</li>
                <li><strong>Baterai ≥ 2</strong> + tulisan <strong>"LEDAK"</strong> → <strong>KETUK CEPAT</strong>.</li>
                <li>Tombol <strong>PUTIH</strong> + indikator <strong>PLN NYALA</strong> → <strong>TAHAN</strong>.</li>
                <li><strong>Baterai ≥ 3</strong> + indikator <strong>GAS atau BAP NYALA</strong> → <strong>KETUK CEPAT</strong>.</li>
                <li>Tombol <strong>MERAH</strong> + tulisan <strong>"TAHAN"</strong> → <strong>KETUK CEPAT</strong>.</li>
                <li>Selain itu → <strong>TAHAN</strong> & perhatikan warna Strip LED!</li>
              </ol>
            </div>

            <div className="bg-[#1D2134] text-white border-[2px] border-ink rounded-xl p-2.5 space-y-1.5">
              <div className="font-display text-sm text-yellow">
                Langkah 2: Lepas saat JAM BOM LIVE menampilkan angka ini:
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-extrabold">
                <div className="bg-[#3B82F6] text-white rounded-lg px-2 py-1.5 border border-ink">
                  Strip BIRU → ada angka <strong>4</strong>
                </div>
                <div className="bg-[#FFD23F] text-ink rounded-lg px-2 py-1.5 border border-ink">
                  Strip KUNING → ada angka <strong>5</strong>
                </div>
                <div className="bg-[#FF4D4D] text-white rounded-lg px-2 py-1.5 border border-ink">
                  Strip MERAH → ada angka <strong>7</strong>
                </div>
                <div className="bg-[#F8FAFC] text-ink rounded-lg px-2 py-1.5 border border-ink">
                  Strip PUTIH → ada angka <strong>1</strong>
                </div>
              </div>
              <p className="text-[11px] text-white/80 font-bold">
                Contoh: angka 5 cocok di 03:<strong>5</strong>2, 02:4<strong>5</strong>, atau 00:1<strong>5</strong>!
              </p>
            </div>
          </div>
        )}

        {/* 3. PAPAN SIMBOL NUSANTARA (6 COLUMNS OF CUSTOM SVG GLYPHS!) */}
        {activeTab === 'simbol' && (
          <div className="space-y-2">
            <p className="font-extrabold">
              Teknisi cuma melihat <strong>GAMBAR tanpa nama</strong>! Dengarkan deskripsinya, temukan{' '}
              <strong>1 kolom</strong> yang berisi ke-4 simbol itu, lalu suruh tekan dari{' '}
              <strong>ATAS → BAWAH</strong>:
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {SYMBOL_COLUMNS.map((col) => (
                <div
                  key={col.label}
                  className="bg-white border-[2px] border-ink rounded-xl p-1.5 space-y-1 flex flex-col items-center"
                >
                  <div className="w-full font-display text-[10px] text-center bg-yellow border border-ink rounded py-0.5">
                    {col.label}
                  </div>
                  {col.ids.map((id, idx) => (
                    <div
                      key={id}
                      className="w-full flex items-center justify-center gap-1 bg-cream rounded-lg py-1 border border-ink/15"
                    >
                      <span className="text-[9px] font-black text-muted">{idx + 1}</span>
                      <SymbolGlyph id={id} size={26} className="text-ink" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. MEMORI 5 TAHAP */}
        {activeTab === 'memori' && (
          <div className="space-y-2">
            <p className="font-extrabold bg-[#FEF9C3] border border-ink rounded-lg px-2 py-1">
              ⚠️ WAJIB CATAT <span className="text-[#1D4ED8]">POSISI (1–4)</span> &{' '}
              <span className="text-[#B91C1C]">ANGKA/LABEL</span> di setiap tahap! Salah tekan → reset ke Tahap 1!
            </p>
            {(
              [
                {
                  stage: 'Tahap 1',
                  rules: [
                    'Layar 1 → tekan POSISI ke-2',
                    'Layar 2 → tekan POSISI ke-2',
                    'Layar 3 → tekan POSISI ke-3',
                    'Layar 4 → tekan POSISI ke-4',
                  ],
                },
                {
                  stage: 'Tahap 2',
                  rules: [
                    'Layar 1 → tekan tombol ber-ANGKA "4"',
                    'Layar 2 → tekan POSISI yang sama dengan Tahap 1',
                    'Layar 3 → tekan POSISI ke-1',
                    'Layar 4 → tekan POSISI yang sama dengan Tahap 1',
                  ],
                },
                {
                  stage: 'Tahap 3',
                  rules: [
                    'Layar 1 → tekan ANGKA yang sama dengan Tahap 2',
                    'Layar 2 → tekan ANGKA yang sama dengan Tahap 1',
                    'Layar 3 → tekan POSISI ke-3',
                    'Layar 4 → tekan tombol ber-ANGKA "4"',
                  ],
                },
                {
                  stage: 'Tahap 4',
                  rules: [
                    'Layar 1 → tekan POSISI yang sama dengan Tahap 1',
                    'Layar 2 → tekan POSISI ke-1',
                    'Layar 3 → tekan POSISI yang sama dengan Tahap 2',
                    'Layar 4 → tekan POSISI yang sama dengan Tahap 2',
                  ],
                },
                {
                  stage: 'Tahap 5',
                  rules: [
                    'Layar 1 → tekan ANGKA yang sama dengan Tahap 1',
                    'Layar 2 → tekan ANGKA yang sama dengan Tahap 2',
                    'Layar 3 → tekan ANGKA yang sama dengan Tahap 4',
                    'Layar 4 → tekan ANGKA yang sama dengan Tahap 3',
                  ],
                },
              ] as const
            ).map((s) => (
              <div key={s.stage} className="bg-white border-[2px] border-ink rounded-xl p-2 space-y-0.5">
                <div className="font-display text-sm text-coral-dark">{s.stage}</div>
                <ul className="space-y-0.5 font-bold">
                  {s.rules.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* 5. SANDI PUTAR 5 HURUF */}
        {activeTab === 'sandi' && (
          <div className="space-y-2">
            <p className="font-extrabold">
              Minta Teknisi mengeja huruf-huruf di Roda 1, 2, dst. Hanya <strong>1 kata</strong> dari
              24 sandi resmi ini yang bisa dibentuk:
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={passwordFilter}
                onChange={(e) => setPasswordFilter(e.target.value)}
                placeholder="Filter huruf (misal: KA)..."
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-white border-[2px] border-ink text-xs font-black uppercase"
              />
              {passwordFilter && (
                <button
                  type="button"
                  onClick={() => setPasswordFilter('')}
                  className="px-2.5 rounded-xl border-[2px] border-ink bg-cream font-black cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
              {filteredPasswords.map((word) => (
                <div
                  key={word}
                  className="bg-white border-[2px] border-ink rounded-lg py-1.5 text-center font-mono font-black text-sm tracking-widest text-ink"
                >
                  {word}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. LABIRIN GELAP 6×6 */}
        {activeTab === 'labirin' && (
          <div className="space-y-2">
            <p className="font-extrabold">
              Tanya Teknisi koordinat <strong>2 Lingkaran Hijau</strong> (Kolom A–F, Baris 1–6) untuk
              menemukan petanya, lalu pandu Titik Putih ke Segitiga Merah <strong>tanpa nabrak garis hitam</strong>:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MAZE_BLUEPRINTS.map((bp) => {
                const m1 = `${String.fromCharCode(65 + bp.markers[0].x)}${bp.markers[0].y + 1}`;
                const m2 = `${String.fromCharCode(65 + bp.markers[1].x)}${bp.markers[1].y + 1}`;
                return (
                  <div
                    key={bp.id}
                    className="bg-white border-[2px] border-ink rounded-xl p-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs text-ink">{bp.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#DCFCE7] border border-ink text-[10px] font-black text-[#166534]">
                        ⭕ {m1} & {m2}
                      </span>
                    </div>
                    <MazeSvg blueprint={bp} markers={bp.markers} showWalls compact />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 7. SANDI MORSE */}
        {activeTab === 'morse' && (
          <div className="space-y-2.5">
            <p className="font-extrabold">
              Dengarkan atau minta Teknisi baca kedipan lampu (<strong>• pendek</strong>,{' '}
              <strong>▬ panjang</strong>), cocokkan kata & sebutkan <strong>Frekuensi MHz</strong>-nya!
            </p>

            <div className="bg-white border-[2px] border-ink rounded-xl p-2 space-y-1">
              <div className="font-display text-sm text-coral-dark">📡 Tabel Kata & Frekuensi TX:</div>
              <div className="grid grid-cols-2 gap-1.5">
                {MORSE_ENTRIES.map((entry) => (
                  <div
                    key={entry.word}
                    className="flex items-center justify-between bg-cream border border-ink rounded-lg px-2 py-1"
                  >
                    <span className="font-mono font-black text-xs text-ink">{entry.word}</span>
                    <span className="font-mono font-black text-[11px] text-[#0F766E]">
                      {formatFreqMhz(entry.freqKhz)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#1D2134] text-white border-[2px] border-ink rounded-xl p-2.5 space-y-1.5">
              <div className="font-display text-xs text-yellow">Kamus Huruf Morse (A – Z):</div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1 font-mono text-[11px]">
                {Object.entries(MORSE_ALPHABET).map(([letter, code]) => (
                  <div
                    key={letter}
                    className="bg-[#111522] border border-white/15 rounded px-1.5 py-0.5 flex items-center justify-between"
                  >
                    <span className="font-black text-yellow">{letter}</span>
                    <span className="text-white/90">{formatMorsePretty(code)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 8. SIMON SINYAL */}
        {activeTab === 'simon' && (
          <div className="space-y-2.5">
            <p className="font-extrabold">
              Tanya Teknisi apakah Nomor Seri punya <strong>VOKAL (A/E/I/O/U)</strong> & cek jumlah{' '}
              <strong>Strike</strong> saat ini!
            </p>
            {(
              [
                { title: '🅰️ Nomor Seri PUNYA VOKAL', map: SIMON_MAPS.withVowel },
                { title: '🅱️ Nomor Seri TANPA VOKAL', map: SIMON_MAPS.withoutVowel },
              ] as const
            ).map((group) => (
              <div
                key={group.title}
                className="bg-white border-[2px] border-ink rounded-xl p-2 space-y-1.5"
              >
                <div className="font-display text-xs text-ink">{group.title}</div>
                <table className="w-full text-[11px] font-extrabold border-collapse">
                  <thead>
                    <tr className="bg-cream-dim">
                      <th className="border border-ink px-1.5 py-1 text-left">Strike</th>
                      <th className="border border-ink px-1 py-1 text-[#DC2626]">Merah→</th>
                      <th className="border border-ink px-1 py-1 text-[#2563EB]">Biru→</th>
                      <th className="border border-ink px-1 py-1 text-[#16A34A]">Hijau→</th>
                      <th className="border border-ink px-1 py-1 text-[#B45309]">Kuning→</th>
                    </tr>
                  </thead>
                  <tbody>
                    {([0, 1, 2] as const).map((s) => (
                      <tr key={s}>
                        <td className="border border-ink px-1.5 py-1 bg-cream">{s} ✖</td>
                        <td className="border border-ink px-1 py-1 text-center uppercase">{group.map[s].merah}</td>
                        <td className="border border-ink px-1 py-1 text-center uppercase">{group.map[s].biru}</td>
                        <td className="border border-ink px-1 py-1 text-center uppercase">{group.map[s].hijau}</td>
                        <td className="border border-ink px-1 py-1 text-center uppercase">{group.map[s].kuning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        {/* 9. SAKLAR KODE */}
        {activeTab === 'saklar' && (
          <div className="space-y-2.5">
            <div className="bg-white border-[2px] border-ink rounded-xl p-2.5">
              <div className="font-display text-sm mb-1.5">Tabel Pola Dasar S1 – S4:</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(SAKLAR_BASE_TABLE) as SaklarCode[]).map((code) => (
                  <div
                    key={code}
                    className="flex items-center justify-between bg-cream border border-ink rounded-lg px-2 py-1 font-extrabold text-[11px]"
                  >
                    <span className="font-display text-sm text-coral-dark">{code}</span>
                    <div className="flex gap-1">
                      {SAKLAR_BASE_TABLE[code].map((on, i) => (
                        <span
                          key={i}
                          className={`px-1 rounded text-[10px] border border-ink ${
                            on ? 'bg-mint text-ink' : 'bg-white text-muted'
                          }`}
                        >
                          {on ? 'ON' : 'OFF'}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#FFE5B4] border-[2px] border-ink rounded-xl p-2.5 space-y-1 font-extrabold">
              <div className="font-display text-sm text-[#93000A]">
                ⚠️ Modifikasi Wajib (stop di aturan pertama yang cocok!):
              </div>
              <p>
                1. Indikator <strong>GAS NYALA</strong> → <strong>BALIK SEMUA</strong> saklar (ON↔OFF)!
              </p>
              <p>
                2. Ada <strong>Port USB</strong> DAN <strong>Baterai ≥ 2</strong> →{' '}
                <strong>CERMINKAN URUTAN</strong> (S1↔S4 dan S2↔S3)!
              </p>
              <p>
                3. <strong>Baterai ≥ 2</strong> (tanpa USB) → balik <strong>S1 dan S4</strong> saja!
              </p>
              <p>4. Selain itu → pakai pola tabel apa adanya.</p>
            </div>
          </div>
        )}

        {/* 10. MODUL REWEL: KATUP GAS */}
        {activeTab === 'rewel' && (
          <div className="space-y-2.5">
            <div className="bg-[#FFDAD6] border-[2.5px] border-ink rounded-xl p-3 space-y-2 font-extrabold text-[#7F1D1D]">
              <div className="font-display text-base">🚨 Protokol Darurat Katup Gas (Operasi Istana)</div>
              <p>
                Katup Gas terus menumpuk tekanan setiap Teknisi menyentuh modul lain. Jika meteran
                tekanan menyentuh <strong>100%</strong>, langsung kena <strong>1 STRIKE</strong>!
              </p>
              <div className="bg-white border-[2px] border-ink rounded-xl p-2.5 space-y-1.5 text-ink">
                <div>
                  • Layar menulis <strong>"BUANG GAS?"</strong> → tekan <strong>✅ YA</strong>!
                </div>
                <div>
                  • Layar menulis <strong>"TAHAN KATUP?"</strong> → tekan <strong>❌ TIDAK</strong>!
                </div>
              </div>
              <p className="text-[11px]">
                Ingatkan Teknisi tiap tekanan melewati 65% supaya tidak meledak di tengah modul lain!
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
