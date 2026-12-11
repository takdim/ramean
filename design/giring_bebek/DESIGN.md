---
name: Neo-Arcade Party
colors:
  surface: '#fff9ec'
  surface-dim: '#e0dac9'
  surface-bright: '#fff9ec'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#faf3e2'
  surface-container: '#f4eddd'
  surface-container-high: '#eee8d7'
  surface-container-highest: '#e9e2d2'
  on-surface: '#1e1c12'
  on-surface-variant: '#59413c'
  inverse-surface: '#333025'
  inverse-on-surface: '#f7f0df'
  outline: '#8d716a'
  outline-variant: '#e1bfb8'
  surface-tint: '#ae3115'
  primary: '#ae3115'
  on-primary: '#ffffff'
  primary-container: '#ff6b4a'
  on-primary-container: '#661000'
  inverse-primary: '#ffb4a3'
  secondary: '#745c00'
  on-secondary: '#ffffff'
  secondary-container: '#fcd03d'
  on-secondary-container: '#705900'
  tertiary: '#006780'
  on-tertiary: '#ffffff'
  tertiary-container: '#0ba7cd'
  on-tertiary-container: '#003745'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdad2'
  primary-fixed-dim: '#ffb4a3'
  on-primary-fixed: '#3d0600'
  on-primary-fixed-variant: '#8c1900'
  secondary-fixed: '#ffe089'
  secondary-fixed-dim: '#edc22e'
  on-secondary-fixed: '#241a00'
  on-secondary-fixed-variant: '#574500'
  tertiary-fixed: '#b7eaff'
  tertiary-fixed-dim: '#5bd5fc'
  on-tertiary-fixed: '#001f28'
  on-tertiary-fixed-variant: '#004e61'
  background: '#fff9ec'
  on-background: '#1e1c12'
  surface-variant: '#e9e2d2'
typography:
  display-tv:
    fontFamily: Epilogue
    fontSize: 72px
    fontWeight: '900'
    lineHeight: 80px
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: Epilogue
    fontSize: 48px
    fontWeight: '800'
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Epilogue
    fontSize: 32px
    fontWeight: '800'
    lineHeight: 38px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Epilogue
    fontSize: 28px
    fontWeight: '800'
    lineHeight: 36px
  headline-sm:
    fontFamily: Epilogue
    fontSize: 22px
    fontWeight: '800'
    lineHeight: 30px
  body-lg:
    fontFamily: Nunito Sans
    fontSize: 18px
    fontWeight: '800'
    lineHeight: 26px
  body-md:
    fontFamily: Nunito Sans
    fontSize: 16px
    fontWeight: '700'
    lineHeight: 24px
  body-sm:
    fontFamily: Nunito Sans
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 20px
  label-lg:
    fontFamily: Epilogue
    fontSize: 18px
    fontWeight: '800'
    lineHeight: 24px
    letterSpacing: 0.02em
  label-md:
    fontFamily: Epilogue
    fontSize: 14px
    fontWeight: '800'
    lineHeight: 18px
    letterSpacing: 0.04em
  label-sm:
    fontFamily: Epilogue
    fontSize: 12px
    fontWeight: '800'
    lineHeight: 16px
    letterSpacing: 0.05em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.25rem
  gutter-tv: 2rem
  margin: 1rem
  margin-tv: 3.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system blends **Playful Neo-Brutalism** with vibrant modern party arcade dynamics. Crafted specifically for synchronized multiplayer experiences where a TV/laptop serves as the central game arena and personal smartphones act as tactile game controllers.

### Core Tenets
- **Playful Tactility**: Every interactive surface mimics a chunky, arcade-grade physical button. Interfaces are chunky, punchy, and instantly responsive.
- **Dual-Surface Duality**: Seamless visual continuity between the macro viewer screen (TV/Laptop: high-legibility stadium UI) and the micro control surface (Mobile Controller: ergonomic, thumb-first oversized hit targets).
- **High-Voltage Expression**: Expressive Indonesian party game tone ("GASPOL!", "MANTAP!", "SANTUY"). Visuals employ hard lines, saturated accents, and unblurred drop-shadows to ensure high ambient visibility in dim party environments.

## Colors

The palette is anchored by saturated pop tones set against an inviting, low-fatigue cream background and framed with deep graphic black borders.

### Palette Architecture
- **Primary (`#FF6B4A`)**: Saturated Coral-Orange for decisive action points, timers, lead players, and primary call-to-actions.
- **Secondary (`#FFD23F`)**: Arcade Yellow for bonuses, scores, coin states, and streak callouts.
- **Tertiary (`#4CC9F0`)**: Sky Blue for secondary player slots, team allocations, and room discovery pins.
- **Accent Mint (`#2EC4B6`)**: Success banners, ready confirmations, and affirmative interactive toggles.
- **Neutral Canvas (`#FFF8E7`)**: Warm cream surface preventing visual glare during prolonged living room sessions.
- **Ink / Line Border (`#111111`)**: Pitch black structural lines and brutalist drop-shadows.
- **Surface Elevation (`#FFFFFF`)**: Pure card and modal fill surface ensuring contrast above `#FFF8E7`.

## Typography

Typography delivers an energetic, comic-like punch without sacrificing instant legibility across rooms or on compact mobile controller screens.

- **Headlines & Labels (`Epilogue`, 800/900 weights)**: Geometric, bold, and unapologetically loud. Used for room codes, countdowns, player rankings, and critical action buttons.
- **Body & Supporting Copy (`Nunito Sans`, 700/800 weights)**: Rounded, friendly letterforms engineered for quick scanning during hectic party gameplay. Light weights (400/500) are forbidden in this system to maintain punchy Neo-Brutal weight throughout.

## Layout & Spacing

The layout model handles two distinct viewports with bespoke layout logic:

### 1. The Controller Screen (Mobile Viewport)
- Utilizes full viewport height (`100dvh`) without page scrolling during live mini-games.
- Spacing relies on thumb-reachable clusters: top bar for player state, bottom 60% of viewport dedicated to tactile command quadrants.
- Safe padding: `margin: 1rem` (`16px`), input gap: `space-md` (`16px`).

### 2. The Game Board / Shared Screen (Desktop / TV Viewport)
- Wide 12-column fluid grid locked inside a 16:9 safe-box container.
- Large gutters (`gutter-tv: 2rem`) to prevent player tiles, scores, and central prompts from visually colliding when viewed from 3+ meters away.
- Generous stage margins (`margin-tv: 3.5rem`) providing comfortable overscan margins on television displays.

## Elevation & Depth

Visual depth is achieved strictly through **Hard Neo-Brutalist Offsets**, avoiding blurred shadows or soft gradients.

### The Offset Shadow Scale
- **Interactive Buttons (Resting State)**: `box-shadow: 5px 5px 0px #111111;`
- **Interactive Buttons (Active / Pressed State)**: `transform: translate(5px, 5px); box-shadow: 0px 0px 0px #111111;`
- **Cards & Static Containers**: `box-shadow: 6px 6px 0px #111111;`
- **Dialogs & Overlay Modals**: `box-shadow: 10px 10px 0px #111111; border: 4px solid #111111;`

### Layering Rules
1. Every container and interactive unit carries a solid border (`3px solid #111111`).
2. Floating elements (turn timers, snack-bar notices) employ an additional slight counter-rotation (`transform: rotate(-1.5deg)`) paired with offset shadows to reinforce arcade playfulness.

## Shapes

The geometry strikes a deliberate tension between bold neo-brutal edges and friendly rounded softness.

- **Base Corner Radius (`16px` to `20px`)**: Standard containers, game cards, voting tiles, and input fields.
- **Pill Elements (`9999px`)**: All trigger buttons, status chips, player name badges, and room PIN capsules.
- **Borders**: Uniform `3px solid #111111` across all cards, controls, and chips.

## Components

### 1. Buttons
- **Primary ("GAS!")**: Background `#FF6B4A`, text `#FFFFFF`, border `3px solid #111111`, shadow `5px 5px 0px #111111`, border-radius `9999px`, font `label-lg`.
- **Secondary ("SIAP")**: Background `#FFD23F`, text `#111111`, border `3px solid #111111`, shadow `5px 5px 0px #111111`, border-radius `9999px`.
- **Active State**: Translates `5px 5px` on press with zero shadow, providing instantaneous physical feedback on mobile touch.

### 2. Cards & Game Tiles
- **Surface**: Background `#FFFFFF`, border `3px solid #111111`, border-radius `20px`, shadow `6px 6px 0px #111111`.
- **Player Card**: Displays avatar within a rounded-full nested frame (`border: 3px solid #111111`), custom colored badges (`#4CC9F0`, `#2EC4B6`, or `#FFD23F`), and real-time controller ping indicators.

### 3. Controller Quadrants (Mobile Mini-Game Buttons)
- Oversized game controllers split across 2x2 or 4x1 grid layouts.
- Vibrant contrasting fills for unambiguous choices: Button A (`#FF6B4A`), Button B (`#4CC9F0`), Button C (`#FFD23F`), Button D (`#2EC4B6`).
- Minimum touch target: `72px` vertical height.

### 4. Input Fields (Room Code & Nickname)
- Background `#FFFFFF`, text `#111111`, border `3px solid #111111`, border-radius `16px`, shadow `4px 4px 0px #111111`.
- Text styled in `headline-md` centered, all uppercase, with tracking for room codes (e.g., `K M P L`).
- Focus state: Outline remains `#111111`, shadow increases to `6px 6px 0px #FF6B4A`.

### 5. Chips & Status Badges
- Background `#2EC4B6` (Ready / "SUDAH SIAP"), `#FFD23F` (Host / "KETUA ROOM"), or `#FFFFFF` (Waiting / "MENUNGGU").
- Border `2px solid #111111`, border-radius `9999px`, shadow `2px 2px 0px #111111`.
- Padding: `0.375rem 0.875rem`.

### 6. Room Code Banner (Shared TV Screen)
- Chunky header capsule: Background `#FFFFFF`, border `4px solid #111111`, border-radius `24px`, shadow `8px 8px 0px #111111`.
- Contains large room code in `display-tv` alongside instructions: *"Gabung di kumpulmain.id pakai HP kamu!"*