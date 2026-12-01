# Ramean Asset & Library Credits

All audio, illustrations, and icons in Ramean are self-generated or open-source with permissive licenses.

## Audio (SFX & Background Music)
- **All Sound Effects** (`ui_click`, `join`, `countdown`, `go`, `correct`, `wrong`, `coin`, `coin_gold`, `bomb`, `push`, `push_hit`, `buzz`, `tick`, `win` jingle): Procedurally synthesized in real time via the Web Audio API in [`apps/web/src/lib/audio.ts`](../apps/web/src/lib/audio.ts). Original work created for Ramean (no third-party audio samples).
- **Looping Background Tracks** (`lobby`, `kuis-cepat`, `dorong-dorongan`, `rebut-receh`): Procedurally sequenced Web Audio chiptune loops in [`apps/web/src/lib/audio.ts`](../apps/web/src/lib/audio.ts). Original work created for Ramean.
  - Host TV plays looping BGM + SFX (default ON, unlocked on first tap/click for iOS Safari / browser autoplay policies).
  - Player phones stay muted until first tap and play tactile SFX + haptics without BGM so multiple phones in one room do not overlap music.

## Visuals & Avatars
- **Blob Avatars (8 SVG characters):** Original inline vector art in [`apps/web/src/components/BlobAvatar.tsx`](../apps/web/src/components/BlobAvatar.tsx) and Canvas 2D sprite renderer in [`games/_shared/canvas.ts`](../games/_shared/canvas.ts).
- **Favicon & Open Graph Banner:** Original Ramean vector/PNG graphics in `apps/web/public/`.

## Typography
- **Lilita One** (Display font) — Google Fonts, SIL Open Font License 1.1.
- **Nunito** (Body font) — Google Fonts, SIL Open Font License 1.1.

## Open-Source Packages
- **React & React Router** — MIT License
- **Vite & Vitest** — MIT License
- **Tailwind CSS** — MIT License
- **Socket.IO & Express** — MIT License
- **qrcode** — MIT License
- **nipplejs** — MIT License
