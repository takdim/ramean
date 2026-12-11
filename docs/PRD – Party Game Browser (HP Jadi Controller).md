# PRD – Party Game Browser: Laptop/TV Jadi Layar, HP Jadi Controller

**Nama kerja:** KumpulMain (placeholder, bisa diganti) **Versi:** 0.1 (draft) **Platform:** Web (tanpa install, tanpa akun)

## 1. Ringkasan

KumpulMain adalah platform party game berbasis browser. Satu perangkat (laptop atau TV) membuka situs dan menjadi layar utama (host). Pemain lain scan QR code atau memasukkan kode room dari HP, lalu HP mereka berubah menjadi controller. Tidak ada instalasi aplikasi dan tidak ada pendaftaran akun. Pemain bisa berganti game kapan saja dari lobby.

## 2. Masalah dan Tujuan

**Masalah**

- Game multiplayer lokal biasanya butuh konsol, controller fisik, atau install aplikasi.
- Game online biasanya butuh akun dan tiap pemain butuh layar sendiri, sehingga kehilangan suasana main bareng di satu ruangan.

**Tujuan produk**

1. Dari buka situs sampai game mulai kurang dari 60 detik untuk 4 pemain.
2. Gratis, tanpa akun, langsung di browser.
3. Katalog game bertambah mudah karena tiap game adalah modul terpisah.
4. Terasa seperti produk jadi: responsif, ada suara, animasi, dan reconnect yang andal.

**Bukan tujuan (non-goals) untuk MVP**

- Matchmaking dengan orang asing / game online publik.
- Sistem akun, leaderboard global, atau monetisasi.
- Anti-curang tingkat server (party game santai).
- Aplikasi native.

## 3. Target Pengguna

- **Utama:** kelompok teman, keluarga, atau komunitas (usia 12–35) yang berkumpul di satu ruangan, sedang nongkrong, atau acara kantor/kampus.
- **Sekunder:** guru atau fasilitator acara yang butuh kuis atau aktivitas interaktif cepat.
- **Konteks perangkat:** host di laptop atau TV (via HDMI/cast), pemain di HP (Android/iOS, jaringan seluler atau Wi-Fi).

## 4. Peran Pengguna

| Peran | Perangkat | Tugas |
| --- | --- | --- |
| Host | Laptop/TV | Membuat room, memilih game, memulai dan mengakhiri game, melihat arena |
| Pemain | HP | Bergabung dengan kode/QR, memilih nama, mengontrol karakter atau menjawab |
| VIP (opsional V1) | HP | Pemain pertama yang masuk, bisa memulai game tanpa menyentuh laptop |

## 5. User Stories Utama

1. Sebagai host, saya ingin membuat room dengan satu klik agar teman bisa langsung bergabung.
2. Sebagai pemain, saya ingin scan QR dan langsung masuk tanpa daftar akun.
3. Sebagai pemain, saya ingin memilih nama dan warna/avatar agar dikenali di layar.
4. Sebagai host, saya ingin memilih game dari katalog dan mengganti game tanpa membuat room baru.
5. Sebagai pemain, saya ingin controller di HP terasa responsif (joystick, tombol, atau pilihan jawaban).
6. Sebagai pemain, saya ingin tetap bisa kembali ke room kalau layar HP mati atau koneksi putus sebentar.
7. Sebagai host, saya ingin melihat skor akhir dan bisa langsung main lagi atau ganti game.
8. Sebagai pengunjung baru, saya ingin membaca cara main dan daftar game sebelum membuat room.

## 6. Lingkup Fitur

### MVP

- Landing page: hero, tombol "Bikin room" dan "Gabung room", preview game.
- Pembuatan room dengan kode 4 karakter + QR code.
- Lobby: daftar pemain real-time, pilih game, tombol mulai.
- Halaman join di HP: input kode, input nama, pilih avatar.
- 3 game: **Kuis Cepat** (jawaban pilihan ganda), **Dorong-dorongan** (joystick, arena), **Rebut Receh** (joystick, kumpulkan koin).
- Layar skor akhir, tombol main lagi / ganti game.
- Reconnect otomatis dengan token sesi di localStorage.
- Halaman Games, Cara Main, FAQ, Privasi.
- Kontrol suara (nyala/mati) dan opsi kurangi animasi.

### V1

- 8–10 game (balap, sepakbola, kartu obrolan, tebak-tebakan, dll.).
- Peran VIP, kick pemain, kunci room.
- Efek suara dan musik per game, haptic feedback di HP.
- Mode kuis dengan paket soal kustom.

### V2

- Kreator konten (buat paket soal/kartu sendiri dan bagikan lewat link).
- Mode turnamen multi-ronde dengan poin kumulatif.
- Penonton (spectator) lewat link.
- PWA agar bisa ditambahkan ke layar utama.

## 7. Alur Pengguna

1. Host membuka situs, klik "Bikin room".
2. Server membuat room dan kode, layar menampilkan QR + kode.
3. Pemain scan QR atau buka situs dan masukkan kode, lalu isi nama dan pilih avatar.
4. Lobby host menampilkan pemain yang masuk (minimal 2, maksimal 8).
5. Host memilih game, tampil penjelasan singkat dan hitung mundur.
6. Game berjalan, HP menampilkan controller sesuai game.
7. Game selesai, tampil skor dan peringkat, lalu kembali ke lobby.

## 8. Persyaratan Fungsional

**Room dan sesi**

- FR-1: Sistem membuat kode room unik 4 karakter (huruf besar, tanpa karakter ambigu seperti O/0, I/1).
- FR-2: Room mendukung 2–8 pemain; pemain ke-9 ditolak dengan pesan jelas.
- FR-3: Room otomatis dihapus setelah host terputus lebih dari 10 menit atau tidak ada aktivitas 30 menit.
- FR-4: Pemain yang terputus bisa masuk kembali dengan token sesi selama room masih aktif; slotnya dicadangkan 60 detik.
- FR-5: Nama pemain unik per room (tambahkan angka otomatis bila kembar), maksimal 12 karakter, disaring dari kata terlarang.

**Lobby**

- FR-6: Daftar pemain muncul real-time di layar host dengan avatar dan nama.
- FR-7: Host dapat memilih game dari katalog; info jumlah pemain minimal/maksimal ditampilkan per game.
- FR-8: Game yang tidak cocok dengan jumlah pemain saat ini ditandai tidak tersedia.

**Controller**

- FR-9: HP menampilkan controller sesuai tipe input game: `joystick`, `tombol`, `pilihan` (A/B/C/D), atau `teks`.
- FR-10: Input dikirim maksimal 30 kali per detik (throttle) dan diteruskan ke host.
- FR-11: HP mencegah zoom, scroll, dan seleksi teks selama game; layar tetap menyala (Wake Lock API bila tersedia).

**Game**

- FR-12: Setiap game mengikuti interface modul seragam: `meta`, `start(players)`, `onInput(playerId, data)`, `update(dt)`, `render()`, `end()`, `getResults()`.
- FR-13: Game menampilkan hitung mundur dan penjelasan singkat sebelum mulai.
- FR-14: Hasil akhir berisi peringkat dan skor tiap pemain.

**Pengaturan**

- FR-15: Toggle suara dan toggle kurangi animasi tersimpan di localStorage.

## 9. Persyaratan Non-Fungsional

- **Latensi:** input HP ke layar host rata-rata di bawah 100 ms pada jaringan normal.
- **Performa:** host mempertahankan 60 FPS di laptop kelas menengah dengan 8 pemain.
- **Kompatibilitas:** Chrome, Safari, Firefox, dan Edge versi terbaru (2 versi terakhir); iOS 15+ dan Android 9+.
- **Aksesibilitas:** kontras teks memadai, ukuran target sentuh minimal 44px, opsi kurangi animasi, dukungan `prefers-reduced-motion`.
- **Keamanan dan privasi:** tanpa akun, tanpa data pribadi; hanya nama panggilan sementara. Semua koneksi lewat HTTPS/WSS. Rate limit pada pembuatan room dan join. Kode room tidak mudah ditebak.
- **Skalabilitas awal:** mendukung ratusan room aktif bersamaan pada satu instance server kecil.
- **Lokalisasi:** bahasa Indonesia santai untuk MVP; struktur teks siap multi-bahasa.

## 10. Arsitektur Teknis

**Prinsip:** host-authoritative. Logika game berjalan di browser host; server hanya menjadi relay pesan real-time dan pengelola room. Ini lebih sederhana, murah, dan latensinya rendah.

| Lapisan | Pilihan |
| --- | --- |
| Frontend | HTML/JS atau React/Svelte, Tailwind |
| Render game | Canvas/Phaser/PixiJS (2D), Three.js (pseudo-3D) |
| Real-time | Socket.IO (Node.js) atau Flask-SocketIO |
| QR | library `qrcode` |
| Joystick | `nipplejs` atau touch events kustom |
| Hosting | VPS/Railway/Fly.io (butuh proses long-running untuk WebSocket) |
| Penyimpanan | In-memory untuk room (Redis bila scale-out); tanpa database untuk MVP |

**Rute utama**

- `/` landing
- `/games` katalog
- `/cara-main` panduan
- `/faq`
- `/host/:code` layar host (lobby dan game)
- `/join` dan `/join/:code` halaman controller di HP

## 11. Model Data (In-Memory)

```json
Room {
  code: "KXTP",
  hostSocketId: "...",
  createdAt: 1700000000,
  state: "lobby" | "playing" | "results",
  currentGame: "dorong" | null,
  players: {
    playerId: { name, avatar, color, socketId, sessionToken, connected, lastSeen }
  }
}
```

## 12. Protokol Pesan Real-Time

| Event | Arah | Isi |
| --- | --- | --- |
| `host:create` | Host → Server | (callback: `code`) |
| `player:join` | HP → Server | `{ code, name, avatar }` |
| `player:rejoin` | HP → Server | `{ code, sessionToken }` |
| `lobby:update` | Server → Host | daftar pemain |
| `game:select` | Host → Server → HP | `{ gameId, controllerType }` |
| `game:start` / `game:end` | Host → Server → HP | status dan hasil |
| `player:input` | HP → Server → Host | `{ playerId, data }` |
| `host:feedback` | Host → HP | getar, skor pribadi, status (opsional) |
| `room:closed` | Server → semua | alasan |

## 13. Spesifikasi Game MVP

**Kuis Cepat (2–8 pemain, 10 soal)**

- Soal tampil di layar host, 4 pilihan di HP.
- Poin berdasarkan kecepatan menjawab benar. Bank soal berupa file JSON.

**Dorong-dorongan (2–8 pemain, 90 detik)**

- Arena bulat yang mengecil; joystick untuk bergerak, tombol untuk mendorong.
- Pemain terakhir bertahan menang; ada replay slow-motion singkat.

**Rebut Receh (2–8 pemain, 45 detik)**

- Arena datar; joystick untuk bergerak, koin muncul acak, bom mengurangi koin.
- Koin terbanyak menang.

## 14. Halaman dan Komponen UI

**Host (laptop/TV):** landing, katalog game, lobby (QR besar, kode, pemain), layar game, layar skor. **HP (controller):** form join, ruang tunggu, controller (joystick/tombol/pilihan), layar hasil pribadi, layar terputus/reconnect.

Komponen bersama: tombol utama, kartu game, chip pemain, avatar, modal, toast, toggle suara, progress bar, hitung mundur.

## 15. Metrik Keberhasilan

- Waktu rata-rata dari "Bikin room" ke game pertama < 60 detik.
- Persentase pemain yang berhasil join dalam percobaan pertama > 90%.
- Rata-rata ronde per room per sesi ≥ 3.
- Tingkat reconnect berhasil > 85%.
- Crash/error client < 1% sesi.

## 16. Risiko dan Mitigasi

| Risiko | Mitigasi |
| --- | --- |
| Latensi tinggi di jaringan seluler | Throttle input, kirim delta kecil, server dekat pengguna (region Asia Tenggara) |
| HP mati layar memutus koneksi | Wake Lock, reconnect token, slot dicadangkan |
| Safari iOS membatasi fitur (audio autoplay, fullscreen) | Minta tap pertama untuk membuka audio; uji awal di iOS |
| Performa host lemah di TV/stick | Mode kualitas rendah, batas partikel, opsi kurangi animasi |
| Penyalahgunaan nama (konten kasar) | Filter kata, batas panjang, opsi kick |
| Pelanggaran hak cipta aset | Buat karakter, musik, dan visual sendiri atau gunakan aset berlisensi bebas |

## 17. Roadmap

| Fase | Cakupan | Perkiraan |
| --- | --- | --- |
| 0 | Desain UI di Stitch, pilih tema dan token desain | 2–3 hari |
| 1 | Lobby: room, QR, join, daftar pemain | 1–2 hari |
| 2 | Kuis Cepat end-to-end (uji alur penuh) | 2–3 hari |
| 3 | Dorong-dorongan dan Rebut Receh | 2–3 minggu |
| 4 | Polish: suara, animasi, reconnect, halaman statis | 1 minggu |
| 5 | Deploy dan uji dengan 4–8 HP nyata | 3–5 hari |

## 18. Pertanyaan Terbuka

1. Nama produk dan domain final?
2. Tetap di Node.js atau Python (Flask-SocketIO) untuk server relay?
3. Karakter/maskot: gambar sendiri, generate AI, atau aset berlisensi?
4. Bahasa: hanya Indonesia atau sekalian Inggris di V1?
5. Perlu mode offline/LAN untuk acara tanpa internet stabil?
