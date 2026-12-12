---
name: Ramean Neo-Arcade Party
dial: ENERGY 3 / RHYTHM 2 / MOTION 2
colors:
  cream: '#FFF8E7'
  cream-dim: '#F4EDDD'
  cream-high: '#EEE8D7'
  coral: '#FF6B4A'
  coral-dark: '#D94B2B'
  coral-ink: '#AE3115'
  yellow: '#FFD23F'
  yellow-dim: '#EDC22E'
  sky: '#4CC9F0'
  sky-dark: '#0BA7CD'
  sky-ink: '#006780'
  mint: '#2EC4B6'
  ink: '#111111'
  muted: '#59413C'
  surface: '#FFFFFF'
typography:
  display: Lilita One
  body: Nunito (700, 800, 900)
---

# Ramean Design Direction

## Identity & Personality
**Ramean** is a browser-based Indonesian party game platform where a laptop or TV acts as the shared arena and smartphones act as tactile controllers, plus a phone-only **Mabar HP** mode. The visual language blends **Playful Neo-Brutalism** with high-visibility party arcade energy: warm cream canvas, pitch-black graphic borders (`3px solid #111111`), and chunky tactile buttons.

## Liveliness Dials
- **Dial**: `ENERGY 3 / RHYTHM 2 / MOTION 2`
- **ENERGY 3**: Bold arcade headlines, high-contrast color blocks, playful micro-rotations on hero focal elements.
- **RHYTHM 2**: Consistent Neo-Brutal framing with deliberate breaks between sections (asymmetric hero, featured split card + game grid, horizontal flow strip, high-impact CTA banner).
- **MOTION 2**: Tactile button press translation (`translate(4px, 4px)`), crisp stage entrance transitions, and full support for `prefers-reduced-motion` plus an in-app toggle.

## Color & Contrast Rules (WCAG AA)
- **Canvas**: `#FFF8E7` (Cream) with `#FFFFFF` cards and `#F4EDDD` secondary surfaces.
- **Primary Accent**: `#FF6B4A` (Coral) reserved for primary actions (`Bikin Room`) and key highlights. Always pair with `#111111` (`text-ink`, 6.70:1 contrast) — never white text on `#FF6B4A`.
- **Text-Safe Accents on Light Surfaces**: Use `#AE3115` (`coral-ink`, 6.23:1 on white, 5.88:1 on cream) and `#006780` (`sky-ink`, 6.32:1 on white) for colored text labels.
- **Secondary / Mode Accents**: `#FFD23F` (Yellow) for Shared-Screen mode & game actions, `#4CC9F0` (Sky) for Mabar HP mode, `#2EC4B6` (Mint) for affirmative/ready states. Always pair with `#111111` text.

## Typography
- **Display (`Lilita One`)**: Chunky, poster-grade display face chosen for instant legibility from 3+ meters on living-room TVs and punchy party character.
- **Body (`Nunito`, 700–900)**: Rounded, friendly legibility for fast scanning on phones and laptops.

## Elevation & Shapes
- **Interactive Buttons & Primary Cards**: Solid `3px solid #111111` border + hard offset shadow (`shadow-brutal` / `shadow-brutal-lg`) that collapses on press.
- **Static Pills & Metadata Tags**: Solid `2px solid #111111` border, `rounded-full`, flat (no drop shadow) so offset elevation signals clickable controls and primary containers.
- **Radius Hierarchy**: `28px` hero/banner frames, `20px` cards, `16px` buttons/inputs, `9999px` navigation and status pills.
