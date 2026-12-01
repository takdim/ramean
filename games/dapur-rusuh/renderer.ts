import {
  drawBlobCharacter,
  drawBurstParticles,
  drawRoundRectPath,
  escapeHtml,
  getCanvasRenderScale,
  isLowQualityMode,
  spawnBurstParticles,
  stepBurstParticles,
  type BurstParticle,
} from '../_shared/canvas';
import { INGREDIENT_CATALOG, type CookwareKind } from './config';
import {
  computeStars,
  formatHeldItemLabel,
  getMovingTileCoords,
  tileKey,
  type CookwareItem,
  type DapurState,
  type HeldItem,
  type StationEntity,
} from './simulation';

const TUTORIAL_SEEN_KEY = 'ramean:dapurRusuhTutorialSeen';

interface SteamPuff {
  x: number;
  y: number;
  vy: number;
  radius: number;
  age: number;
  life: number;
  color: string;
}

interface PlateClinkRing {
  x: number;
  y: number;
  age: number;
  life: number;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function cookwareTagIcon(cookware: 'none' | CookwareKind): string {
  switch (cookware) {
    case 'pot':
      return '🍲';
    case 'pan':
      return '🍳';
    case 'grill':
      return '🔥';
    case 'simmer_pot':
      return '🥘';
    case 'bowl':
      return '🥗';
    default:
      return '🍽️';
  }
}

export function shouldShowFirstMatchTutorial(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(TUTORIAL_SEEN_KEY) !== 'true';
  } catch {
    return false;
  }
}

export function markFirstMatchTutorialSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TUTORIAL_SEEN_KEY, 'true');
  } catch {
    // Ignore storage errors
  }
}

export class DapurRusuhRenderer {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private hudOrdersEl: HTMLElement | null = null;
  private hudScoreEl: HTMLElement | null = null;
  private hudTimerEl: HTMLElement | null = null;
  private hudBannerEl: HTMLElement | null = null;
  private hudTutorialEl: HTMLElement | null = null;
  private hudDebugEl: HTMLElement | null = null;
  private hudLevelPillEl: HTMLElement | null = null;
  private hudLegendEl: HTMLElement | null = null;

  private particles: BurstParticle[] = [];
  private steam: SteamPuff[] = [];
  private clinks: PlateClinkRing[] = [];
  private width = 1280;
  private height = 600;
  private dpr = 1;
  private debugEnabled = false;
  private tutorialOpen = false;
  private bannerText = '';
  private bannerColor = '#FFD23D';
  private bannerTimer = 0;
  private hudSyncTimer = 0;
  private fpsSmoothed = 60;
  private lastLegendKey = '';

  private onResizeBound: (() => void) | null = null;
  private onKeyDownBound: ((e: KeyboardEvent) => void) | null = null;
  private onTutorialDismissed: (() => void) | null = null;

  mount(container: HTMLElement, onTutorialDismissed?: () => void): void {
    this.unmount();
    this.container = container;
    this.onTutorialDismissed = onTutorialDismissed ?? null;

    container.innerHTML = `
      <div class="relative w-full h-full min-h-[540px] bg-[#F5EFE0] rounded-[24px] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] overflow-hidden select-none flex flex-col justify-between p-3 gap-2.5">
        <!-- 1. TOP HUD: Order Tickets Row + Team Score & Stars + Timer -->
        <header class="relative z-20 flex flex-wrap items-start justify-between gap-2.5 shrink-0">
          <div data-role="orders" class="flex items-stretch gap-2 flex-wrap"></div>

          <div class="flex items-center gap-2 ml-auto shrink-0">
            <div data-role="score" class="bg-[#FCD03D] border-[3px] border-[#1A1A1A] rounded-2xl shadow-[4px_4px_0px_#1A1A1A] px-3.5 py-1.5 flex items-center gap-3"></div>
            <div data-role="timer" class="bg-white border-[3px] border-[#1A1A1A] rounded-2xl shadow-[4px_4px_0px_#1A1A1A] px-3.5 py-2 font-display text-2xl text-[#1A1A1A] leading-none">
              ⏱ 3:00
            </div>
          </div>
        </header>

        <!-- 2. CENTER CANVAS 2D WARUNG KITCHEN -->
        <div class="relative flex-1 min-h-[300px] w-full flex items-center justify-center rounded-2xl border-[3.5px] border-[#1A1A1A] bg-[#FFF9EC] shadow-[5px_5px_0px_#1A1A1A] overflow-hidden">
          <canvas class="block w-full h-full"></canvas>

          <div data-role="banner" class="pointer-events-none hidden absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"></div>

          <!-- First-Ever Match Tutorial Overlay (Dismissible, persisted in localStorage) -->
          <div data-role="tutorial" class="hidden absolute inset-0 z-40 bg-[#1A1A1A]/70 flex items-center justify-center p-4">
            <div class="bg-[#FFF9EC] border-[4px] border-[#1A1A1A] shadow-[8px_8px_0px_#1A1A1A] rounded-3xl max-w-lg w-full p-6 text-center space-y-4">
              <span class="inline-block bg-[#FCD03D] text-[#1A1A1A] border-[2.5px] border-[#1A1A1A] rounded-full px-3.5 py-1 text-xs font-black uppercase">
                🍳 PANDUAN CEPAT DAPUR RUSUH
              </span>
              <h2 class="font-display text-3xl text-[#1A1A1A]">Kerja Sama Layani Warung!</h2>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left text-xs font-extrabold text-[#1A1A1A]">
                <div class="bg-white border-[2.5px] border-[#1A1A1A] rounded-2xl p-3 space-y-1">
                  <div class="text-xl">🖐️ AMBIL (A)</div>
                  <p>Ambil bahan, taruh di talenan/kompor/panggangan/mangkuk, tuang ke piring, oper ke teman, &amp; sajikan di Loket Antar!</p>
                </div>
                <div class="bg-white border-[2.5px] border-[#1A1A1A] rounded-2xl p-3 space-y-1">
                  <div class="text-xl">🔪 AKSI (B)</div>
                  <p><strong>Tahan tombol B</strong> di depan Talenan untuk potong bahan (Sawi/Ayam/Tahu), dan di Wastafel untuk cuci Piring Kotor!</p>
                </div>
                <div class="bg-white border-[2.5px] border-[#1A1A1A] rounded-2xl p-3 space-y-1">
                  <div class="text-xl">🔥 AWAS GOSONG</div>
                  <p>Angkat panci/wajan/panggangan saat matang! Kalau gosong, buang di Sampah lalu tunggu 3d sampai bersih.</p>
                </div>
              </div>
              <button type="button" data-action="dismiss-tutorial" class="bg-[#FF6B4A] hover:bg-[#e85535] text-white border-[3px] border-[#1A1A1A] shadow-[4px_4px_0px_#1A1A1A] rounded-full px-8 py-3 font-display text-xl cursor-pointer">
                🚀 SIAP MASAK!
              </button>
            </div>
          </div>

          <pre data-role="debug" class="hidden pointer-events-none absolute top-2 right-2 z-30 bg-[#111111]/90 text-[#5BD5FC] border-[2px] border-[#5BD5FC] rounded-xl p-2 text-[11px] leading-snug font-mono max-w-[380px] whitespace-pre"></pre>
        </div>

        <!-- 3. BOTTOM QUICK LEGEND -->
        <footer class="relative z-20 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#1A1A1A] shrink-0">
          <div data-role="level-pill" class="bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-3.5 py-1">
            🍳 DAPUR RUSUH · Tekan [D] Debug
          </div>
          <div data-role="legend" class="flex flex-wrap items-center gap-3 bg-white border-[2.5px] border-[#1A1A1A] shadow-[3px_3px_0px_#1A1A1A] rounded-full px-4 py-1"></div>
        </footer>
      </div>
    `;

    this.canvas = container.querySelector('canvas');
    this.ctx = this.canvas?.getContext('2d') ?? null;
    this.hudOrdersEl = container.querySelector('[data-role="orders"]');
    this.hudScoreEl = container.querySelector('[data-role="score"]');
    this.hudTimerEl = container.querySelector('[data-role="timer"]');
    this.hudBannerEl = container.querySelector('[data-role="banner"]');
    this.hudTutorialEl = container.querySelector('[data-role="tutorial"]');
    this.hudDebugEl = container.querySelector('[data-role="debug"]');
    this.hudLevelPillEl = container.querySelector('[data-role="level-pill"]');
    this.hudLegendEl = container.querySelector('[data-role="legend"]');
    this.lastLegendKey = '';

    const dismissBtn = container.querySelector('[data-action="dismiss-tutorial"]');
    dismissBtn?.addEventListener('click', () => {
      this.hideTutorial();
    });

    this.resize();

    this.onResizeBound = () => this.resize();
    window.addEventListener('resize', this.onResizeBound);

    this.onKeyDownBound = (e: KeyboardEvent) => {
      if (e.key === 'd' || e.key === 'D') {
        this.debugEnabled = !this.debugEnabled;
        if (this.hudDebugEl) {
          this.hudDebugEl.classList.toggle('hidden', !this.debugEnabled);
        }
      } else if (this.tutorialOpen && (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ')) {
        this.hideTutorial();
      }
    };
    window.addEventListener('keydown', this.onKeyDownBound);
  }

  showTutorial(): void {
    this.tutorialOpen = true;
    this.hudTutorialEl?.classList.remove('hidden');
  }

  hideTutorial(): void {
    if (!this.tutorialOpen) return;
    this.tutorialOpen = false;
    markFirstMatchTutorialSeen();
    this.hudTutorialEl?.classList.add('hidden');
    this.onTutorialDismissed?.();
  }

  isTutorialOpen(): boolean {
    return this.tutorialOpen;
  }

  unmount(): void {
    if (this.onResizeBound) {
      window.removeEventListener('resize', this.onResizeBound);
      this.onResizeBound = null;
    }
    if (this.onKeyDownBound) {
      window.removeEventListener('keydown', this.onKeyDownBound);
      this.onKeyDownBound = null;
    }
    if (this.container) this.container.innerHTML = '';
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
    this.steam = [];
    this.clinks = [];
  }

  resetVisuals(): void {
    this.particles = [];
    this.steam = [];
    this.clinks = [];
    this.bannerText = '';
    this.bannerTimer = 0;
    this.lastLegendKey = '';
  }

  showBanner(text: string, color = '#FCD03D', durationSec = 1.4): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = durationSec;
  }

  spawnStationBurst(
    state: DapurState,
    col: number,
    row: number,
    color: string,
    count: number,
    reduceMotion: boolean,
  ): void {
    if (reduceMotion) return;
    const layout = this.computeLayout(state);
    const px = layout.originX + (col + 0.5) * layout.tileSize;
    const py = layout.originY + (row + 0.5) * layout.tileSize;
    const actual = isLowQualityMode() ? Math.max(3, Math.floor(count * 0.4)) : count;
    spawnBurstParticles(this.particles, px, py, color, actual);
  }

  spawnPlateClink(state: DapurState, col: number, row: number, reduceMotion: boolean): void {
    if (reduceMotion || isLowQualityMode()) return;
    const layout = this.computeLayout(state);
    this.clinks.push({
      x: layout.originX + (col + 0.5) * layout.tileSize,
      y: layout.originY + (row + 0.45) * layout.tileSize,
      age: 0,
      life: 0.42,
    });
  }

  private resize(): void {
    if (!this.canvas) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    this.width = Math.max(320, Math.floor(rect.width));
    this.height = Math.max(220, Math.floor(rect.height));
    this.dpr = getCanvasRenderScale();
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
  }

  private computeLayout(state: DapurState) {
    const padX = 18;
    const padY = 14;
    const tileSize = Math.floor(
      Math.min(
        Math.max(120, this.width - padX * 2) / state.level.cols,
        Math.max(100, this.height - padY * 2) / state.level.rows,
      ),
    );
    const gridW = tileSize * state.level.cols;
    const gridH = tileSize * state.level.rows;
    const originX = Math.floor((this.width - gridW) * 0.5);
    const originY = Math.floor((this.height - gridH) * 0.5);
    return { tileSize, gridW, gridH, originX, originY };
  }

  stepVisuals(state: DapurState, dt: number, reduceMotion: boolean): void {
    if (dt > 0.0001) {
      this.fpsSmoothed = this.fpsSmoothed * 0.9 + Math.min(120, 1 / dt) * 0.1;
    }
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    stepBurstParticles(this.particles, dt);

    for (let i = this.clinks.length - 1; i >= 0; i -= 1) {
      const c = this.clinks[i]!;
      c.age += dt;
      if (c.age >= c.life) this.clinks.splice(i, 1);
    }

    // Spawn rising steam / smoke above active stoves & grills (paused during blackout)
    const lowQ = isLowQualityMode();
    const isBlackout = state.blackoutRemainingSec > 0;
    if (
      !reduceMotion &&
      !isBlackout &&
      state.tick % (lowQ ? 16 : 7) === 0 &&
      this.steam.length < (lowQ ? 14 : 44)
    ) {
      const layout = this.computeLayout(state);
      for (const st of state.stations.values()) {
        if ((st.type !== 'kompor' && st.type !== 'panggangan') || st.item?.kind !== 'cookware') {
          continue;
        }
        const cw = st.item;
        if (
          cw.state === 'cooking' ||
          cw.state === 'ready' ||
          cw.state === 'warning' ||
          cw.state === 'burnt'
        ) {
          const isGrill = st.type === 'panggangan';
          this.steam.push({
            x: layout.originX + (st.col + 0.5) * layout.tileSize + ((state.tick % 5) - 2) * 3.2,
            y: layout.originY + (st.row + 0.34) * layout.tileSize,
            vy: isGrill ? -28 : -24,
            radius: cw.state === 'burnt' || cw.state === 'warning' ? 6.5 : 4.5,
            age: 0,
            life: 0.9,
            color:
              cw.state === 'burnt'
                ? '#2D2926'
                : cw.state === 'warning'
                  ? '#FF4D36'
                  : isGrill
                    ? '#FFE8CC'
                    : '#FFFFFF',
          });
        }
      }
    }

    for (let i = this.steam.length - 1; i >= 0; i -= 1) {
      const puff = this.steam[i]!;
      puff.age += dt;
      if (puff.age >= puff.life) {
        this.steam.splice(i, 1);
      } else {
        puff.y += puff.vy * dt;
        puff.radius += dt * 7;
      }
    }

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.syncDomHud(state);
    }
  }

  render(state: DapurState, reduceMotion: boolean): void {
    if (!this.ctx || !this.canvas) return;
    const desiredDpr = getCanvasRenderScale();
    if (Math.abs(desiredDpr - this.dpr) > 0.05) this.resize();

    const ctx = this.ctx;
    const layout = this.computeLayout(state);
    const { tileSize, originX, originY } = layout;
    const lowQ = isLowQualityMode();

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Checkered Warung Tile Floor (#FFF9EC / #EADBBE)
    for (let r = 0; r < state.level.rows; r += 1) {
      for (let c = 0; c < state.level.cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#FFF9EC' : '#EADBBE';
        ctx.fillRect(originX + c * tileSize, originY + r * tileSize, tileSize, tileSize);
      }
    }

    // 1b. Moving counter steel floor guide rails (so players read its slide track instantly)
    if (state.movingCounter) {
      this.drawMovingCounterRails(ctx, state, originX, originY, tileSize);
    }

    // Build targeted-tile color map so targeted stations glow in the chef's color
    const targetedBy = new Map<string, string>();
    const targetedMoving = new Map<number, string>();
    for (const chef of state.chefs) {
      if (chef.targetMovingIndex !== null) {
        targetedMoving.set(chef.targetMovingIndex, chef.color);
      } else if (chef.targetCol !== null && chef.targetRow !== null) {
        targetedBy.set(tileKey(chef.targetCol, chef.targetRow), chef.color);
      }
    }

    // 2. Render Static & Conveyor Stations
    for (const st of state.stations.values()) {
      const highlightColor = targetedBy.get(tileKey(st.col, st.row)) ?? null;
      this.drawStation(
        ctx,
        state,
        st,
        originX + st.col * tileSize,
        originY + st.row * tileSize,
        tileSize,
        highlightColor,
        reduceMotion,
        lowQ,
      );
    }

    // 2b. Render Sliding Moving Counter
    if (state.movingCounter) {
      this.drawMovingCounter(ctx, state, originX, originY, tileSize, targetedMoving, reduceMotion);
    }

    // 3. Steam & Smoke Puffs above stoves & grills
    for (const puff of this.steam) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, (1 - puff.age / puff.life) * 0.72);
      ctx.fillStyle = puff.color;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Upright Blob Chefs (sorted by Y for slight 3/4 depth feel)
    const sortedChefs = [...state.chefs].sort((a, b) => a.y - b.y);
    const chefRadiusPx = state.config.playerRadius * tileSize;

    for (const chef of sortedChefs) {
      const cx = originX + chef.x * tileSize;
      const cy = originY + chef.y * tileSize;

      drawBlobCharacter(ctx, {
        name: chef.name,
        color: chef.color,
        x: cx,
        y: cy,
        radius: chefRadiusPx,
        fx: chef.facingX,
        fy: chef.facingY,
        pushing: chef.actionHeld,
        showDirectionArrow: true,
      });

      // Cute White Chef Hat (Toque) on top of blob
      ctx.save();
      ctx.translate(cx, cy - chefRadiusPx - 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(
        ctx,
        -chefRadiusPx * 0.6,
        -chefRadiusPx * 0.55,
        chefRadiusPx * 1.2,
        chefRadiusPx * 0.6,
        8,
      );
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Held item bubble floating cleanly above chef
      if (chef.heldItem) {
        const info = formatHeldItemLabel(chef.heldItem, state.recipes);
        const bx = cx + chef.facingX * (chefRadiusPx * 0.75);
        const by = cy - chefRadiusPx * 1.95;

        ctx.save();
        ctx.fillStyle = '#1A1A1A';
        ctx.beginPath();
        ctx.arc(bx + 2, by + 2, 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle =
          chef.heldItem.kind === 'cookware' && chef.heldItem.state === 'burnt'
            ? '#FF4D36'
            : '#FFFFFF';
        ctx.strokeStyle = '#1A1A1A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bx, by, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(info.icon, bx, by + 1);
        ctx.restore();
      }
    }

    // 4b. Render "Kucing Lewat" stray orange cat if active!
    if (state.cat) {
      this.drawCatHazard(ctx, state, originX, originY, tileSize, reduceMotion);
    }

    // 5. Burst particles & Plate Clink sparkle rings
    drawBurstParticles(ctx, this.particles);
    this.drawPlateClinks(ctx);

    // 5b. Render "Mati Lampu" 5-second blackout dim screen overlay
    if (state.blackoutRemainingSec > 0) {
      this.drawBlackoutOverlay(ctx, state, originX, originY, tileSize, lowQ);
    }

    // 6. Debug grid overlay (tile coordinates + chef target rays)
    if (this.debugEnabled) {
      ctx.save();
      ctx.strokeStyle = 'rgba(11, 167, 205, 0.35)';
      ctx.lineWidth = 1;
      for (let r = 0; r < state.level.rows; r += 1) {
        for (let c = 0; c < state.level.cols; c += 1) {
          const tx = originX + c * tileSize;
          const ty = originY + r * tileSize;
          ctx.strokeRect(tx, ty, tileSize, tileSize);
          ctx.fillStyle = 'rgba(17,17,17,0.55)';
          ctx.font = '9px monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(`${c},${r}`, tx + 2, ty + 2);
        }
      }
      for (const chef of state.chefs) {
        if (chef.targetCol !== null && chef.targetRow !== null) {
          ctx.strokeStyle = chef.color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(originX + chef.x * tileSize, originY + chef.y * tileSize);
          ctx.lineTo(
            originX + (chef.targetCol + 0.5) * tileSize,
            originY + (chef.targetRow + 0.5) * tileSize,
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawMovingCounterRails(
    ctx: CanvasRenderingContext2D,
    state: DapurState,
    originX: number,
    originY: number,
    tileSize: number,
  ): void {
    const mc = state.movingCounter;
    if (!mc || mc.tiles.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const t of mc.tiles) {
      const x1 = t.baseCol + (mc.axis === 'x' ? mc.minOffset : 0);
      const x2 = t.baseCol + (mc.axis === 'x' ? mc.maxOffset : 0) + 1;
      const y1 = t.baseRow + (mc.axis === 'y' ? mc.minOffset : 0);
      const y2 = t.baseRow + (mc.axis === 'y' ? mc.maxOffset : 0) + 1;
      minX = Math.min(minX, x1);
      minY = Math.min(minY, y1);
      maxX = Math.max(maxX, x2);
      maxY = Math.max(maxY, y2);
    }

    ctx.save();
    const rx = originX + minX * tileSize + 8;
    const ry = originY + minY * tileSize + 8;
    const rw = (maxX - minX) * tileSize - 16;
    const rh = (maxY - minY) * tileSize - 16;
    ctx.fillStyle = 'rgba(26, 26, 26, 0.12)';
    drawRoundRectPath(ctx, rx, ry, rw, rh, 10);
    ctx.fill();
    ctx.strokeStyle = '#6B5B4B';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.restore();
  }

  private drawMovingCounter(
    ctx: CanvasRenderingContext2D,
    state: DapurState,
    originX: number,
    originY: number,
    tileSize: number,
    targetedMoving: Map<number, string>,
    reduceMotion: boolean,
  ): void {
    const mc = state.movingCounter;
    if (!mc) return;

    for (let i = 0; i < mc.tiles.length; i += 1) {
      const tile = mc.tiles[i]!;
      const pos = getMovingTileCoords(mc, i);
      const x = originX + pos.x * tileSize;
      const y = originY + pos.y * tileSize;
      const pad = 2;
      const w = tileSize - pad * 2;
      const h = tileSize - pad * 2;

      ctx.save();
      ctx.fillStyle = '#5D4037';
      drawRoundRectPath(ctx, x + pad, y + pad + 4, w, h - 2, 8);
      ctx.fill();

      ctx.fillStyle = '#E09F3E';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2.5;
      drawRoundRectPath(ctx, x + pad, y + pad, w, h - 4, 8);
      ctx.fill();
      ctx.stroke();

      // Corner metal rivets to signal moving cart counter
      ctx.fillStyle = '#1A1A1A';
      ctx.beginPath();
      ctx.arc(x + 9, y + 9, 2.2, 0, Math.PI * 2);
      ctx.arc(x + tileSize - 9, y + 9, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (tile.item) {
        this.drawStationItem(
          ctx,
          state,
          tile.item,
          x + tileSize * 0.5,
          y + tileSize * 0.5 - 2,
          tileSize,
          reduceMotion,
        );
      }

      const hl = targetedMoving.get(i);
      if (hl) {
        ctx.strokeStyle = hl;
        ctx.lineWidth = 4;
        ctx.setLineDash([7, 5]);
        drawRoundRectPath(ctx, x + 1, y + 1, tileSize - 2, tileSize - 2, 9);
        ctx.stroke();
        ctx.fillStyle = `${hl}26`;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawCatHazard(
    ctx: CanvasRenderingContext2D,
    state: DapurState,
    originX: number,
    originY: number,
    tileSize: number,
    reduceMotion: boolean,
  ): void {
    const cat = state.cat;
    if (!cat) return;

    const cx = originX + cat.x * tileSize;
    const cy = originY + cat.y * tileSize;
    const r = tileSize * 0.34;
    const bob = reduceMotion ? 0 : Math.sin(state.tick * 0.38) * 3;
    const dir = cat.facingX >= 0 ? 1 : -1;

    ctx.save();
    ctx.translate(cx, cy + bob);

    // Shadow
    ctx.fillStyle = 'rgba(26, 26, 26, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78 - bob, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wagging tail
    const tailWag = reduceMotion ? 0 : Math.sin(state.tick * 0.5) * 6;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-dir * r * 0.75, r * 0.15);
    ctx.quadraticCurveTo(-dir * r * 1.35, -r * 0.5 + tailWag, -dir * r * 1.15, -r * 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#FF9F1C';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Pointy ears
    ctx.fillStyle = '#FF9F1C';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2.5;
    for (const earSign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(earSign * r * 0.65, -r * 0.3);
      ctx.lineTo(earSign * r * 0.85, -r * 1.1);
      ctx.lineTo(earSign * r * 0.15, -r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Round orange tabby body/head
    ctx.fillStyle = '#FF9F1C';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute forehead stripes
    ctx.strokeStyle = '#C85A17';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -r * 0.68);
    ctx.lineTo(-4, -r * 0.35);
    ctx.moveTo(0, -r * 0.76);
    ctx.lineTo(0, -r * 0.38);
    ctx.moveTo(4, -r * 0.68);
    ctx.lineTo(4, -r * 0.35);
    ctx.stroke();

    // Eyes & pink nose
    ctx.fillStyle = '#1A1A1A';
    ctx.beginPath();
    ctx.arc(dir * 4 - 4, -2, 2.5, 0, Math.PI * 2);
    ctx.arc(dir * 4 + 5, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF6B81';
    ctx.beginPath();
    ctx.arc(dir * 4 + 0.5, 3, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Stolen item carried in mouth OR cheeky "MEONG!" tag
    if (cat.stolenItem) {
      const info = formatHeldItemLabel(cat.stolenItem, state.recipes);
      this.drawCountBadge(ctx, dir * r * 0.9, -r * 1.25, `${info.icon} KABUR!`, '#FF6B4A');
    } else {
      this.drawCountBadge(ctx, 0, -r * 1.35, 'MEONG!', '#FCD03D');
    }

    ctx.restore();
  }

  private drawPlateClinks(ctx: CanvasRenderingContext2D): void {
    for (const c of this.clinks) {
      const t = c.age / c.life;
      const radius = 10 + t * 24;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = '#FCD03D';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✦', c.x + radius * 0.7, c.y - radius * 0.6);
      ctx.fillText('✦', c.x - radius * 0.75, c.y + radius * 0.45);
      ctx.restore();
    }
  }

  private drawBlackoutOverlay(
    ctx: CanvasRenderingContext2D,
    state: DapurState,
    originX: number,
    originY: number,
    tileSize: number,
    lowQ: boolean,
  ): void {
    ctx.save();
    ctx.fillStyle = lowQ ? 'rgba(11, 15, 28, 0.72)' : 'rgba(11, 15, 28, 0.80)';
    ctx.fillRect(0, 0, this.width, this.height);

    // Warm soft lantern halos around chefs & active flames so players can still navigate
    if (!lowQ) {
      ctx.globalCompositeOperation = 'lighter';
      for (const chef of state.chefs) {
        const cx = originX + chef.x * tileSize;
        const cy = originY + chef.y * tileSize;
        const grad = ctx.createRadialGradient(cx, cy, tileSize * 0.2, cx, cy, tileSize * 1.85);
        grad.addColorStop(0, 'rgba(255, 232, 163, 0.48)');
        grad.addColorStop(1, 'rgba(255, 232, 163, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, tileSize * 1.85, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // Crisp top-center Mati Lampu warning badge
    const badgeW = 310;
    const badgeH = 38;
    const bx = (this.width - badgeW) * 0.5;
    const by = 12;
    ctx.fillStyle = '#FCD03D';
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 3;
    drawRoundRectPath(ctx, bx, by, badgeW, badgeH, 19);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1A1A1A';
    ctx.font = '900 15px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `⚡ MATI LAMPU! (${state.blackoutRemainingSec.toFixed(1)}d) · Stasiun Berhenti`,
      this.width * 0.5,
      by + badgeH * 0.5 + 1,
    );
    ctx.restore();
  }

  private drawBurnerFlames(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    tick: number,
    isGrill: boolean,
    reduceMotion: boolean,
    lowQ: boolean,
  ): void {
    const flicker = reduceMotion ? 0 : Math.sin(tick * 0.45 + cx) * 2.5;
    ctx.save();
    if (lowQ) {
      ctx.fillStyle = isGrill ? 'rgba(255, 107, 74, 0.5)' : 'rgba(255, 183, 3, 0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const lobes = isGrill ? 3 : 4;
    for (let i = 0; i < lobes; i += 1) {
      const angle = (i / lobes) * Math.PI * 2 + (reduceMotion ? 0 : tick * 0.04);
      const fx = cx + Math.cos(angle) * (size * 0.22);
      const fy = cy + Math.sin(angle) * (size * 0.16);
      const fh = size * 0.19 + flicker * (i % 2 === 0 ? 1 : -0.7);
      ctx.fillStyle = isGrill ? '#FF6B4A' : '#FB8500';
      ctx.beginPath();
      ctx.moveTo(fx - 4.5, fy + 3);
      ctx.quadraticCurveTo(fx, fy - fh, fx + 4.5, fy + 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FCD03D';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStation(
    ctx: CanvasRenderingContext2D,
    state: DapurState,
    st: StationEntity,
    x: number,
    y: number,
    size: number,
    highlightColor: string | null,
    reduceMotion: boolean,
    lowQ: boolean,
  ): void {
    const pad = 2;
    const w = size - pad * 2;
    const h = size - pad * 2;
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const isBlackout = state.blackoutRemainingSec > 0;

    ctx.save();

    const baseFill =
      st.type === 'wall'
        ? '#59413C'
        : st.type === 'kompor'
          ? '#3A3634'
          : st.type === 'panggangan'
            ? '#2E2320'
            : st.type === 'conveyor'
              ? '#374151'
              : st.type === 'wastafel'
                ? '#BAE6FD'
                : st.type === 'loket_antar'
                  ? '#48BB78'
                  : st.type === 'tempat_sampah'
                    ? '#2D2926'
                    : st.type === 'meja_kotor'
                      ? '#D6C4A8'
                      : '#C98B4E';

    // Subtle 3/4 front counter lip
    ctx.fillStyle =
      st.type === 'wall'
        ? '#332522'
        : st.type === 'conveyor'
          ? '#1F2937'
          : st.type === 'panggangan'
            ? '#1A1412'
            : '#9A632F';
    drawRoundRectPath(ctx, x + pad, y + pad + 4, w, h - 2, 8);
    ctx.fill();

    ctx.fillStyle = baseFill;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 2.5;
    drawRoundRectPath(ctx, x + pad, y + pad, w, h - 4, 8);
    ctx.fill();
    ctx.stroke();

    // Station-specific flat art
    if (st.type === 'peti_bahan' && st.ingredientId) {
      const meta = INGREDIENT_CATALOG[st.ingredientId];
      ctx.fillStyle = '#FFF9EC';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2;
      drawRoundRectPath(ctx, x + 7, y + 7, size - 14, size - 18, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = `${Math.floor(size * 0.42)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.icon, cx, cy - 3);

      ctx.fillStyle = '#1A1A1A';
      ctx.font = `900 ${Math.max(8, Math.floor(size * 0.16))}px Nunito, sans-serif`;
      ctx.fillText(meta.label.slice(0, 6).toUpperCase(), cx, y + size - 11);
    } else if (st.type === 'talenan') {
      ctx.fillStyle = '#FDE68A';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2;
      drawRoundRectPath(ctx, x + 8, y + 8, size - 16, size - 20, 5);
      ctx.fill();
      ctx.stroke();

      if (!st.item) {
        ctx.font = `${Math.floor(size * 0.36)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔪', cx, cy - 2);
      }
    } else if (st.type === 'kompor') {
      ctx.fillStyle = '#1A1A1A';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, size * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isBlackout ? '#6B7280' : '#FF6B4A';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Flickering burner flame when actively cooking / ready / warning
      if (
        !isBlackout &&
        st.item?.kind === 'cookware' &&
        (st.item.state === 'cooking' || st.item.state === 'ready' || st.item.state === 'warning')
      ) {
        this.drawBurnerFlames(ctx, cx, cy - 2, size, state.tick, false, reduceMotion, lowQ);
      }
    } else if (st.type === 'panggangan') {
      // Glowing coal bed + iron grill grates
      ctx.fillStyle = isBlackout ? '#3F3A38' : '#B91C1C';
      drawRoundRectPath(ctx, x + 7, y + 7, size - 14, size - 18, 6);
      ctx.fill();
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2;
      for (let g = 1; g <= 4; g += 1) {
        const gy = y + 7 + ((size - 18) * g) / 5;
        ctx.beginPath();
        ctx.moveTo(x + 9, gy);
        ctx.lineTo(x + size - 9, gy);
        ctx.stroke();
      }
      if (
        !isBlackout &&
        st.item?.kind === 'cookware' &&
        (st.item.state === 'cooking' || st.item.state === 'ready' || st.item.state === 'warning')
      ) {
        this.drawBurnerFlames(ctx, cx, cy - 2, size, state.tick, true, reduceMotion, lowQ);
      }
    } else if (st.type === 'conveyor') {
      // Dark belt interior + animated directional chevrons
      ctx.fillStyle = '#1F2937';
      drawRoundRectPath(ctx, x + 6, y + 7, size - 12, size - 18, 4);
      ctx.fill();

      const phase = reduceMotion || isBlackout ? 0 : state.conveyorAnimPhase;
      const dir = st.conveyorDir ?? 'right';
      const angle =
        dir === 'right' ? 0 : dir === 'down' ? Math.PI / 2 : dir === 'left' ? Math.PI : -Math.PI / 2;

      ctx.save();
      ctx.translate(cx, cy - 2);
      ctx.rotate(angle);
      ctx.strokeStyle = isBlackout ? '#6B7280' : '#FCD03D';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const baseOffset of [-0.28, 0.16]) {
        const ox = (((baseOffset + phase * 0.44 + 0.5) % 0.88) - 0.44) * size;
        ctx.beginPath();
        ctx.moveTo(ox - 5, -7);
        ctx.lineTo(ox + 3, 0);
        ctx.lineTo(ox - 5, 7);
        ctx.stroke();
      }
      ctx.restore();
    } else if (st.type === 'wastafel') {
      ctx.fillStyle = '#7DD3FC';
      ctx.strokeStyle = '#1A1A1A';
      ctx.lineWidth = 2;
      drawRoundRectPath(ctx, x + 7, y + 7, size - 14, size - 18, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = `${Math.floor(size * 0.36)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🚰', cx, cy - 4);

      if (st.dirtyPlateCount > 0) {
        this.drawCountBadge(ctx, x + size - 12, y + 12, `🟤${st.dirtyPlateCount}`, '#FCD03D');
      }
    } else if (st.type === 'rak_piring') {
      ctx.font = `${Math.floor(size * 0.4)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🍽️', cx, cy - 3);
      this.drawCountBadge(
        ctx,
        x + size - 12,
        y + 12,
        String(st.cleanPlateCount),
        st.cleanPlateCount > 0 ? '#48BB78' : '#FF4D36',
      );
    } else if (st.type === 'meja_kotor') {
      ctx.font = `${Math.floor(size * 0.34)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.dirtyPlateCount > 0 ? '🟤' : '↩️', cx, cy - 3);
      if (st.dirtyPlateCount > 0) {
        this.drawCountBadge(ctx, x + size - 12, y + 12, String(st.dirtyPlateCount), '#FF6B4A');
      }
    } else if (st.type === 'loket_antar') {
      ctx.font = `${Math.floor(size * 0.38)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🛎️', cx, cy - 4);
      ctx.fillStyle = '#1A1A1A';
      ctx.font = `900 ${Math.max(8, Math.floor(size * 0.16))}px Nunito, sans-serif`;
      ctx.fillText('ANTAR', cx, y + size - 10);
    } else if (st.type === 'tempat_sampah') {
      ctx.font = `${Math.floor(size * 0.4)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🗑️', cx, cy - 2);
    }

    // Draw item placed on station
    if (st.item) {
      this.drawStationItem(ctx, state, st.item, cx, cy - 2, size, reduceMotion);
    }

    // Draw chop / wash work progress ring
    if (st.workProgress > 0) {
      this.drawProgressRing(
        ctx,
        cx,
        cy - 2,
        size * 0.38,
        st.workProgress,
        st.type === 'wastafel' ? '#0BA7CD' : '#FCD03D',
      );
    }

    // Interaction target highlight glow
    if (highlightColor) {
      ctx.save();
      ctx.strokeStyle = highlightColor;
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 5]);
      drawRoundRectPath(ctx, x + 1, y + 1, size - 2, size - 2, 9);
      ctx.stroke();
      ctx.fillStyle = `${highlightColor}26`;
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawStationItem(
    ctx: CanvasRenderingContext2D,
    state: DapurState,
    item: HeldItem,
    cx: number,
    cy: number,
    size: number,
    reduceMotion: boolean,
  ): void {
    const info = formatHeldItemLabel(item, state.recipes);

    ctx.save();
    ctx.font = `${Math.floor(size * 0.44)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(info.icon, cx, cy);

    if (item.kind === 'ingredient' && item.prep === 'chopped') {
      this.drawCountBadge(ctx, cx + size * 0.28, cy - size * 0.28, '✓', '#48BB78');
    } else if (item.kind === 'plate' && item.dishId) {
      this.drawCountBadge(ctx, cx + size * 0.28, cy - size * 0.28, '★', '#FCD03D');
    } else if (item.kind === 'cookware') {
      this.drawCookwareOverlay(ctx, item, cx, cy, size, state.tick, reduceMotion);
    }
    ctx.restore();
  }

  private drawCookwareOverlay(
    ctx: CanvasRenderingContext2D,
    cw: CookwareItem,
    cx: number,
    cy: number,
    size: number,
    tick: number,
    reduceMotion: boolean,
  ): void {
    if (cw.state === 'cooking' && cw.cookDurationSec > 0) {
      const pct = Math.min(1, cw.cookTimerSec / cw.cookDurationSec);
      this.drawProgressRing(ctx, cx, cy, size * 0.39, pct, '#0BA7CD');
    } else if (cw.state === 'ready') {
      this.drawProgressRing(ctx, cx, cy, size * 0.39, 1, '#48BB78');
      this.drawCountBadge(ctx, cx, cy - size * 0.36, 'SIAP!', '#48BB78');
    } else if (cw.state === 'warning') {
      const flash = reduceMotion || Math.floor(tick / 8) % 2 === 0;
      this.drawProgressRing(ctx, cx, cy, size * 0.4, 1, flash ? '#FF4D36' : '#FCD03D');
      this.drawCountBadge(ctx, cx, cy - size * 0.38, 'AWAS!', '#FF4D36');
    } else if (cw.state === 'burnt') {
      this.drawProgressRing(ctx, cx, cy, size * 0.4, 1, '#1A1A1A');
      this.drawCountBadge(ctx, cx, cy - size * 0.38, 'GOSONG!', '#FF4D36');
    } else if (cw.state === 'cleaning') {
      const pct = 1 - cw.cleanTimerSec / 3.0;
      this.drawProgressRing(ctx, cx, cy, size * 0.39, pct, '#45D3D0');
    } else if (cw.ingredients.length > 0) {
      const mini = cw.ingredients.map((i) => INGREDIENT_CATALOG[i.id].icon).join('');
      this.drawCountBadge(ctx, cx, cy + size * 0.3, mini, '#FFF9EC');
    }
  }

  private drawProgressRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    progress: number,
    color: string,
  ): void {
    const pct = Math.max(0, Math.min(1, progress));
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawCountBadge(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    text: string,
    bg: string,
  ): void {
    ctx.save();
    ctx.font = '900 10px Nunito, sans-serif';
    const w = Math.max(18, ctx.measureText(text).width + 10);
    const h = 16;
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#1A1A1A';
    ctx.lineWidth = 1.8;
    drawRoundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1A1A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 0.5);
    ctx.restore();
  }

  private syncDomHud(state: DapurState): void {
    // 0. Level & dynamic recipe legend (only re-render when level/chaos changes)
    const legendKey = `${state.level.id}:${state.chaosMode ? 1 : 0}`;
    if (legendKey !== this.lastLegendKey) {
      this.lastLegendKey = legendKey;
      if (this.hudLevelPillEl) {
        const chaosChip = state.chaosMode
          ? ' <span class="inline-block bg-[#FF4D36] text-white px-2 py-0.5 rounded-full text-[10px] ml-1">🌪️ KACAU 2×</span>'
          : '';
        this.hudLevelPillEl.innerHTML = `🍳 ${escapeHtml(state.level.name)}${chaosChip} · [D] Debug`;
      }
      if (this.hudLegendEl) {
        this.hudLegendEl.innerHTML = state.recipes
          .map((rec) => {
            const ings = rec.ingredients
              .map((i) => `${INGREDIENT_CATALOG[i.id].icon}${i.prep === 'chopped' ? '🔪' : ''}`)
              .join('+');
            const cw = cookwareTagIcon(rec.cookware);
            return `<span>${rec.icon} ${escapeHtml(rec.name)} (${cw}): ${ings}</span>`;
          })
          .join('');
      }
    }

    // 1. Order tickets row (Stitch style)
    if (this.hudOrdersEl) {
      this.hudOrdersEl.innerHTML = state.orders
        .map((ord) => {
          const rec = state.recipes.find((r) => r.id === ord.recipeId);
          if (!rec) return '';
          const pct = Math.max(0, Math.min(100, (ord.timeRemainingSec / ord.durationSec) * 100));
          const urgent = pct <= 28;
          const barColor = pct > 55 ? '#0BA7CD' : pct > 28 ? '#FCD03D' : '#FF4D36';
          const badges = rec.ingredients
            .map((ing) => {
              const meta = INGREDIENT_CATALOG[ing.id];
              return `<span class="inline-flex items-center justify-center bg-[#FFF9EC] border-[2px] border-[#1A1A1A] rounded-lg px-1.5 py-0.5 text-xs font-black" title="${escapeHtml(meta.label)}">${meta.icon}${ing.prep === 'chopped' ? '🔪' : ''}</span>`;
            })
            .join('');
          const cookwareTag = cookwareTagIcon(rec.cookware);

          return `
            <div class="bg-white border-[3px] border-[#1A1A1A] rounded-2xl shadow-[4px_4px_0px_#1A1A1A] p-2 w-[184px] flex flex-col justify-between gap-1.5 ${urgent ? '-rotate-1' : ''}">
              <div class="flex items-center justify-between gap-1">
                <span class="font-display text-sm text-[#1A1A1A] truncate">${rec.icon} ${escapeHtml(rec.name)}</span>
                <span class="text-[10px] font-black px-1.5 py-0.5 rounded-full border border-[#1A1A1A] ${urgent ? 'bg-[#FF4D36] text-white animate-pulse' : 'bg-[#EADBBE] text-[#1A1A1A]'}">${urgent ? 'CEPAT!' : `#${ord.id}`}</span>
              </div>
              <div class="flex items-center gap-1 flex-wrap">${badges}<span class="ml-auto text-xs">${cookwareTag}</span></div>
              <div class="w-full h-2.5 bg-[#E5E7EB] border-[2px] border-[#1A1A1A] rounded-full overflow-hidden">
                <div class="h-full rounded-full transition-all duration-150" style="width:${pct.toFixed(1)}%;background:${barColor}"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // 2. Team score & stars
    if (this.hudScoreEl) {
      const stars = computeStars(state.teamScore, state.level.starThresholds);
      const starHtml = [1, 2, 3]
        .map(
          (n) =>
            `<span class="text-xl leading-none ${n <= stars ? 'text-[#EAA800]' : 'text-[#D6D3D1]'}">${n <= stars ? '★' : '☆'}</span>`,
        )
        .join('');
      const comboBadge =
        state.combo >= 2
          ? `<span class="bg-[#FF6B4A] text-white text-[10px] font-black px-1.5 py-0.5 rounded-md border border-[#1A1A1A]">x${state.combo} 🔥</span>`
          : '';

      this.hudScoreEl.innerHTML = `
        <div class="flex flex-col leading-tight">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-black uppercase text-[#1A1A1A]/75">SKOR TIM</span>
            ${comboBadge}
          </div>
          <span class="font-display text-2xl text-[#1A1A1A]">${state.teamScore.toLocaleString('id-ID')}</span>
        </div>
        <div class="flex items-center gap-0.5 bg-white px-2 py-1 rounded-xl border-[2px] border-[#1A1A1A]">
          ${starHtml}
        </div>
      `;
    }

    // 3. Level timer
    if (this.hudTimerEl) {
      this.hudTimerEl.textContent = `⏱ ${formatClock(state.timeRemainingSec)}`;
      this.hudTimerEl.style.backgroundColor =
        state.timeRemainingSec <= 20 ? '#FF6B4A' : '#FFFFFF';
      this.hudTimerEl.style.color = state.timeRemainingSec <= 20 ? '#FFFFFF' : '#1A1A1A';
    }

    // 4. Countdown / Pop banner
    if (this.hudBannerEl) {
      if (state.phase === 'countdown' && !this.tutorialOpen) {
        const count = Math.max(1, Math.ceil(state.countdownRemainingSec));
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div class="bg-[#FCD03D] text-[#1A1A1A] border-[5px] border-[#1A1A1A] shadow-[9px_9px_0px_#1A1A1A] rounded-[28px] px-12 py-5 text-center -rotate-2">
            <div class="text-xs font-black uppercase tracking-widest">${escapeHtml(state.level.name)}${state.chaosMode ? ' · 🌪️ KACAU' : ''}</div>
            <div class="font-display text-8xl leading-none mt-1">${count}</div>
          </div>
        `;
      } else if (this.bannerTimer > 0 && this.bannerText) {
        this.hudBannerEl.classList.remove('hidden');
        this.hudBannerEl.innerHTML = `
          <div style="background:${escapeHtml(this.bannerColor)}" class="text-[#1A1A1A] border-[4px] border-[#1A1A1A] shadow-[7px_7px_0px_#1A1A1A] rounded-full px-7 py-2.5 font-display text-2xl rotate-1">
            ${escapeHtml(this.bannerText)}
          </div>
        `;
      } else {
        this.hudBannerEl.classList.add('hidden');
      }
    }

    // 5. Debug overlay
    if (this.debugEnabled && this.hudDebugEl) {
      const stoveLines: string[] = [];
      for (const st of state.stations.values()) {
        if ((st.type === 'kompor' || st.type === 'panggangan') && st.item?.kind === 'cookware') {
          const cw = st.item;
          stoveLines.push(
            `${st.type}(${st.col},${st.row}) ${cw.cookware}:${cw.state} c:${cw.cookTimerSec.toFixed(1)} b:${cw.burnTimerSec.toFixed(1)}`,
          );
        } else if (st.workProgress > 0) {
          stoveLines.push(`${st.type}(${st.col},${st.row}) work:${Math.round(st.workProgress * 100)}%`);
        }
      }
      const hazardLine = `Hazards | Kacau:${state.chaosMode ? 'ON' : 'OFF'} | Lampu:${state.blackoutRemainingSec > 0 ? state.blackoutRemainingSec.toFixed(1) + 's' : 'OK'} | Cat:${state.cat ? state.cat.phase : 'none'} | MC:${state.movingCounter ? state.movingCounter.offset.toFixed(2) : '-'}`;
      const lines = [
        `DEBUG [D] | FPS:${Math.round(this.fpsSmoothed)} | Tick:${state.tick} | Orders:${state.orders.length} | RetPlates:${state.pendingPlateReturns.length}`,
        hazardLine,
        ...state.chefs.map(
          (c) =>
            `${c.name.slice(0, 6).padEnd(6)} in:(${c.rawInputX.toFixed(1)},${c.rawInputY.toFixed(1)}) B:${c.actionHeld ? '1' : '0'} tgt:(${c.targetMovingIndex !== null ? 'MC#' + c.targetMovingIndex : `${c.targetCol ?? '-'},${c.targetRow ?? '-'}`}) steps:${c.completedSteps}`,
        ),
        ...stoveLines,
      ];
      this.hudDebugEl.textContent = lines.join('\n');
    }
  }
}
