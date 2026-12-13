import type { CoretCepatSimulation, StrokeRecord } from './simulation';
import { CORET_CATEGORIES } from './config';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let cachedInkCanvas: HTMLCanvasElement | null = null;

function renderStrokePaths(
  targetCtx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly StrokeRecord[],
  useDestinationOut: boolean,
): void {
  targetCtx.lineCap = 'round';
  targetCtx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const isEraser = Boolean(stroke.isEraser) || stroke.color.toUpperCase() === '#FFFFFF';
    const lw = Math.max(2, stroke.size * width);
    targetCtx.globalCompositeOperation =
      useDestinationOut && isEraser ? 'destination-out' : 'source-over';
    targetCtx.strokeStyle = useDestinationOut && isEraser ? 'rgba(0,0,0,1)' : stroke.color;
    targetCtx.fillStyle = useDestinationOut && isEraser ? 'rgba(0,0,0,1)' : stroke.color;
    targetCtx.lineWidth = lw;

    const [x0, y0] = stroke.points[0]!;
    let hasMovement = false;
    for (let i = 1; i < stroke.points.length; i += 1) {
      const [px, py] = stroke.points[i]!;
      if (Math.hypot((px - x0) * width, (py - y0) * height) >= 0.5) {
        hasMovement = true;
        break;
      }
    }

    if (!hasMovement) {
      targetCtx.beginPath();
      targetCtx.arc(x0 * width, y0 * height, lw * 0.5, 0, Math.PI * 2);
      targetCtx.fill();
      continue;
    }

    targetCtx.beginPath();
    targetCtx.moveTo(x0 * width, y0 * height);

    for (let i = 1; i < stroke.points.length - 1; i += 1) {
      const [cx, cy] = stroke.points[i]!;
      const [nx, ny] = stroke.points[i + 1]!;
      const midX = ((cx + nx) * 0.5) * width;
      const midY = ((cy + ny) * 0.5) * height;
      targetCtx.quadraticCurveTo(cx * width, cy * height, midX, midY);
    }

    const [lastX, lastY] = stroke.points[stroke.points.length - 1]!;
    targetCtx.lineTo(lastX * width, lastY * height);
    targetCtx.stroke();
  }
  targetCtx.globalCompositeOperation = 'source-over';
}

/**
 * Shared smooth vector-stroke renderer used by both the TV live canvas and the
 * post-game Masterpiece Gallery thumbnails.
 */
export function drawStrokesOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly StrokeRecord[],
): void {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Subtle notebook dot grid so the blank canvas feels tactile and alive
  ctx.fillStyle = 'rgba(17, 17, 17, 0.06)';
  const step = Math.max(18, Math.round(width / 28));
  for (let y = step; y < height; y += step) {
    for (let x = step; x < width; x += step) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const hasEraser = strokes.some(
    (s) => Boolean(s.isEraser) || s.color.toUpperCase() === '#FFFFFF',
  );

  // Use an offscreen ink layer when erasing so the notebook paper dots stay clean
  if (hasEraser && typeof document !== 'undefined') {
    if (!cachedInkCanvas) {
      cachedInkCanvas = document.createElement('canvas');
    }
    if (cachedInkCanvas.width !== width || cachedInkCanvas.height !== height) {
      cachedInkCanvas.width = width;
      cachedInkCanvas.height = height;
    }
    const inkCtx = cachedInkCanvas.getContext('2d');
    if (inkCtx) {
      inkCtx.clearRect(0, 0, width, height);
      renderStrokePaths(inkCtx, width, height, strokes, true);
      ctx.drawImage(cachedInkCanvas, 0, 0);
      ctx.restore();
      return;
    }
  }

  renderStrokePaths(ctx, width, height, strokes, false);
  ctx.restore();
}

export class CoretCepatRenderer {
  private container: HTMLElement;
  private rootEl: HTMLDivElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private topBarEl: HTMLDivElement | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private reactionsEl: HTMLDivElement | null = null;
  private feedEl: HTMLDivElement | null = null;
  private boardEl: HTMLDivElement | null = null;
  private lastCanvasWidth = 0;
  private lastCanvasHeight = 0;
  private lastOverlayKey = '';
  private resizeHandler: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.buildShell();
  }

  private buildShell(): void {
    this.container.innerHTML = '';

    const root = document.createElement('div');
    root.className =
      'w-full h-full min-h-0 flex flex-col gap-3 p-3 sm:p-4 bg-cream text-ink select-none overflow-hidden';
    root.innerHTML = `
      <div data-role="topbar" class="shrink-0 flex flex-wrap items-center justify-between gap-3 bg-white border-[3px] border-ink rounded-2xl px-4 py-2.5 shadow-brutal-sm"></div>
      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div class="lg:col-span-8 min-h-0 relative flex items-center justify-center bg-[#FFFDF7] border-[3.5px] border-ink rounded-[22px] shadow-brutal-lg overflow-hidden p-2">
          <div class="relative w-full h-full flex items-center justify-center">
            <canvas data-role="canvas" class="max-w-full max-h-full aspect-[4/3] w-full h-auto bg-white rounded-2xl border-[2.5px] border-ink/20 block"></canvas>
            <div data-role="reactions" class="pointer-events-none absolute inset-0 overflow-hidden"></div>
            <div data-role="overlay" class="pointer-events-none absolute inset-0 flex items-center justify-center p-4"></div>
          </div>
        </div>
        <aside class="lg:col-span-4 min-h-0 flex flex-col gap-3 overflow-hidden">
          <div class="bg-white border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm flex flex-col min-h-0 flex-1">
            <div class="flex items-center justify-between mb-2 shrink-0">
              <span class="font-display text-lg text-ink">💬 Tebakan Live</span>
              <span class="brutal-pill bg-cream px-2.5 py-0.5 text-[11px] text-muted">ANTI-SPOILER</span>
            </div>
            <div data-role="feed" class="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1"></div>
          </div>
          <div class="bg-white border-[3px] border-ink rounded-2xl p-3 shadow-brutal-sm shrink-0 max-h-[42%] flex flex-col overflow-hidden">
            <div class="flex items-center justify-between mb-2 shrink-0">
              <span class="font-display text-lg text-ink">🏆 Papan Skor</span>
              <span class="text-xs font-extrabold text-muted">LIVE</span>
            </div>
            <div data-role="board" class="space-y-1.5 overflow-y-auto pr-1"></div>
          </div>
        </aside>
      </div>
    `;

    this.container.appendChild(root);
    this.rootEl = root;
    this.topBarEl = root.querySelector('[data-role="topbar"]');
    this.canvasEl = root.querySelector('[data-role="canvas"]');
    this.overlayEl = root.querySelector('[data-role="overlay"]');
    this.reactionsEl = root.querySelector('[data-role="reactions"]');
    this.feedEl = root.querySelector('[data-role="feed"]');
    this.boardEl = root.querySelector('[data-role="board"]');
    this.ctx = this.canvasEl?.getContext('2d') ?? null;

    this.resizeHandler = () => {
      this.lastCanvasWidth = 0;
      this.lastCanvasHeight = 0;
    };
    window.addEventListener('resize', this.resizeHandler);
  }

  render(sim: CoretCepatSimulation): void {
    const resized = this.syncCanvasSize();

    if ((sim.canvasDirty || resized) && this.canvasEl && this.ctx) {
      drawStrokesOnCanvas(this.ctx, this.canvasEl.width, this.canvasEl.height, sim.strokes);
      sim.canvasDirty = false;
    }

    if (sim.hudDirty) {
      this.renderTopBar(sim);
      this.renderOverlay(sim);
      this.renderFeed(sim);
      this.renderBoard(sim);
      sim.hudDirty = false;
    }

    if (sim.reactionsDirty) {
      this.renderReactions(sim);
      sim.reactionsDirty = false;
    }
  }

  private syncCanvasSize(): boolean {
    if (!this.canvasEl) return false;
    const rect = this.canvasEl.getBoundingClientRect();
    const cssW = Math.max(320, Math.round(rect.width || 800));
    const cssH = Math.max(240, Math.round((cssW * 3) / 4));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);

    if (this.lastCanvasWidth !== targetW || this.lastCanvasHeight !== targetH) {
      this.canvasEl.width = targetW;
      this.canvasEl.height = targetH;
      this.lastCanvasWidth = targetW;
      this.lastCanvasHeight = targetH;
      return true;
    }
    return false;
  }

  private renderTopBar(sim: CoretCepatSimulation): void {
    if (!this.topBarEl) return;

    const drawer = sim.currentDrawer;
    const catBadge = sim.activeWord
      ? CORET_CATEGORIES[sim.activeWord.category]?.badge ?? sim.activeWord.category
      : CORET_CATEGORIES[sim.categoryId].badge;
    const timeLeft = sim.timeLeftSec;
    const urgent = sim.phase === 'drawing' && timeLeft <= 10;

    let hintMarkup = `<span class="font-display text-2xl sm:text-3xl tracking-[0.18em] text-muted">SIAP-SIAP...</span>`;
    if (sim.phase === 'choosing') {
      hintMarkup = `<span class="font-display text-xl sm:text-2xl text-ink">🎨 ${escapeHtml(drawer?.player.name ?? 'Pelukis')} lagi pilih kata...</span>`;
    } else if (sim.phase === 'drawing') {
      const hint = sim.getHintText();
      const letterCount = sim.activeWord
        ? sim.activeWord.word.replace(/[^a-zA-Z0-9]/g, '').length
        : 0;
      hintMarkup = `
        <div class="flex flex-col items-center">
          <div class="font-display text-2xl sm:text-4xl tracking-[0.22em] text-ink leading-none whitespace-pre">${escapeHtml(hint)}</div>
          <span class="text-xs font-extrabold text-muted mt-2">${letterCount} huruf · ${escapeHtml(catBadge)}</span>
        </div>
      `;
    } else if (sim.phase === 'turn_reveal' && sim.activeWord) {
      hintMarkup = `
        <div class="flex flex-col items-center">
          <span class="text-xs font-extrabold uppercase text-muted">JAWABANNYA</span>
          <div class="font-display text-2xl sm:text-4xl text-coral leading-none">${escapeHtml(sim.activeWord.word.toUpperCase())}</div>
        </div>
      `;
    }

    const drawerChip = drawer
      ? `
        <div class="flex items-center gap-2">
          <span class="w-4 h-4 rounded-full border-[2px] border-ink shrink-0" style="background:${drawer.player.color}"></span>
          <div class="leading-tight">
            <div class="text-[11px] font-extrabold uppercase text-muted">Pelukis · Giliran ${Math.min(sim.turnIndex + 1, sim.turnOrder.length)}/${sim.turnOrder.length}</div>
            <div class="font-display text-lg text-ink">${escapeHtml(drawer.player.name)}</div>
          </div>
        </div>
      `
      : `<span class="font-display text-xl text-ink">🎨 Coret Cepat</span>`;

    const timerPill = `
      <div class="flex items-center gap-2">
        <span class="brutal-pill ${urgent ? 'bg-coral text-white animate-pulse' : 'bg-yellow text-ink'} px-4 py-1.5 font-display text-xl sm:text-2xl min-w-[82px] justify-center">
          ⏱ ${timeLeft}d
        </span>
      </div>
    `;

    this.topBarEl.innerHTML = `
      <div class="flex items-center gap-3 min-w-0">${drawerChip}</div>
      <div class="flex-1 flex justify-center px-2 text-center">${hintMarkup}</div>
      <div>${timerPill}</div>
    `;
  }

  private renderOverlay(sim: CoretCepatSimulation): void {
    if (!this.overlayEl) return;

    const key =
      sim.phase === 'countdown'
        ? `countdown:${sim.timeLeftSec}`
        : sim.phase === 'choosing'
          ? `choosing:${sim.turnIndex}:${sim.timeLeftSec}`
          : sim.phase === 'turn_reveal'
            ? `reveal:${sim.turnIndex}:${sim.guessedThisTurn.size}:${sim.drawerPointsThisTurn}`
            : sim.phase === 'drawing' && sim.strokes.length === 0
              ? `blank:${sim.turnIndex}`
              : 'none';

    if (key === this.lastOverlayKey) return;
    this.lastOverlayKey = key;

    if (sim.phase === 'countdown') {
      this.overlayEl.innerHTML = `
        <div class="brutal-card bg-yellow px-8 py-7 text-center max-w-lg w-full animate-brutal-pop">
          <span class="brutal-pill bg-white text-ink px-3.5 py-1 text-xs">🎨 CORET CEPAT</span>
          <div class="font-display text-7xl sm:text-8xl text-ink my-2">${Math.max(1, sim.timeLeftSec)}</div>
          <p class="font-display text-2xl text-ink">1 orang gambar di HP, lainnya tebak di TV!</p>
          <p class="text-sm font-extrabold text-ink/75 mt-1">Tebak makin cepat = poin makin gede!</p>
        </div>
      `;
      return;
    }

    if (sim.phase === 'choosing') {
      const drawer = sim.currentDrawer;
      this.overlayEl.innerHTML = `
        <div class="brutal-card bg-white/95 px-8 py-6 text-center max-w-md w-full animate-brutal-pop">
          <div class="inline-flex items-center gap-2 brutal-pill px-3.5 py-1 text-xs text-ink mb-3" style="background:${drawer?.player.color ?? '#FFD23F'}">
            🖌️ GILIRAN MENGGAMBAR
          </div>
          <h2 class="font-display text-4xl text-ink">${escapeHtml(drawer?.player.name ?? 'Pelukis')}</h2>
          <p class="font-extrabold text-muted text-base mt-2">
            Sedang memilih 1 dari 3 kata rahasia di HP-nya...
          </p>
          <div class="mt-4 inline-flex items-center gap-2 brutal-pill bg-cream px-4 py-1.5 text-sm font-black">
            ⏳ Otomatis mulai dalam ${sim.timeLeftSec} detik
          </div>
        </div>
      `;
      return;
    }

    if (sim.phase === 'turn_reveal' && sim.activeWord) {
      const guessedCount = sim.guessedThisTurn.size;
      const allCorrect = guessedCount >= sim.totalGuessers;
      const drawer = sim.currentDrawer;
      this.overlayEl.innerHTML = `
        <div class="self-end w-full max-w-xl brutal-card ${allCorrect ? 'bg-mint' : 'bg-yellow'} px-6 py-4 text-center animate-brutal-pop mb-2">
          <div class="text-xs font-extrabold uppercase text-ink/75">
            ${allCorrect ? '🎉 SEMUA BERHASIL MENEBAK!' : guessedCount > 0 ? `✨ ${guessedCount}/${sim.totalGuessers} PEMAIN BENAR!` : '⏰ WAKTU HABIS!'}
          </div>
          <div class="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            Kata: ${escapeHtml(sim.activeWord.word)}
          </div>
          <div class="text-sm font-extrabold text-ink/85 mt-1">
            Pelukis <strong>${escapeHtml(drawer?.player.name ?? '')}</strong> dapat +${sim.drawerPointsThisTurn} poin!
          </div>
        </div>
      `;
      return;
    }

    // During drawing, show subtle prompt only while canvas is blank
    if (sim.phase === 'drawing' && sim.strokes.length === 0) {
      const drawer = sim.currentDrawer;
      this.overlayEl.innerHTML = `
        <div class="bg-cream/90 border-[2.5px] border-dashed border-ink/40 rounded-2xl px-6 py-4 text-center">
          <div class="text-3xl mb-1">✏️</div>
          <div class="font-display text-2xl text-ink/75">
            ${escapeHtml(drawer?.player.name ?? 'Pelukis')} lagi mulai mencoret...
          </div>
        </div>
      `;
      return;
    }

    this.overlayEl.innerHTML = '';
  }

  private renderReactions(sim: CoretCepatSimulation): void {
    if (!this.reactionsEl) return;
    if (sim.reactions.length === 0) {
      if (this.reactionsEl.childElementCount > 0) {
        this.reactionsEl.innerHTML = '';
      }
      return;
    }

    this.reactionsEl.innerHTML = sim.reactions
      .map((r) => {
        const progress = Math.min(1, r.ageSec / r.durationSec);
        const bottomPct = 8 + progress * 72;
        const opacity = progress < 0.75 ? 1 : Math.max(0, 1 - (progress - 0.75) / 0.25);
        return `
          <div
            style="left:${r.xPct}%;bottom:${bottomPct.toFixed(1)}%;opacity:${opacity.toFixed(2)};transform:translateX(-50%) scale(${(0.95 + progress * 0.25).toFixed(2)})"
            class="absolute flex flex-col items-center"
          >
            <span class="text-4xl drop-shadow">${r.emoji}</span>
            <span class="bg-white/95 border-[2px] border-ink rounded-full px-2 py-0.5 text-[11px] font-black text-ink leading-none">${escapeHtml(r.playerName)}</span>
          </div>
        `;
      })
      .join('');
  }

  private renderFeed(sim: CoretCepatSimulation): void {
    if (!this.feedEl) return;
    if (sim.feed.length === 0) {
      this.feedEl.innerHTML = `
        <div class="text-center py-6 text-sm font-bold text-muted">
          Tebakan dari HP teman-teman bakal muncul di sini!
        </div>
      `;
      return;
    }

    this.feedEl.innerHTML = sim.feed
      .map((item) => {
        if (item.status === 'correct') {
          return `
            <div class="bg-[#D5F7EE] border-[2px] border-ink rounded-xl px-3 py-2 text-sm font-extrabold text-ink flex items-center justify-between gap-2">
              <span class="truncate">✅ <strong>${escapeHtml(item.playerName)}</strong> ${escapeHtml(item.text)}</span>
              <span class="brutal-pill bg-mint text-ink px-2 py-0.5 text-xs shrink-0">+${item.points ?? 0}</span>
            </div>
          `;
        }
        if (item.status === 'close') {
          return `
            <div class="bg-[#FFF2B2] border-[2px] border-ink rounded-xl px-3 py-1.5 text-sm font-extrabold text-ink">
              🔥 <strong>${escapeHtml(item.playerName)}</strong> hampir benar!
            </div>
          `;
        }
        if (item.status === 'system') {
          return `
            <div class="bg-cream border-[2px] border-ink/30 rounded-xl px-3 py-1.5 text-xs font-extrabold text-muted text-center">
              🎨 ${escapeHtml(item.text)}
            </div>
          `;
        }
        return `
          <div class="bg-cream/60 border-[2px] border-ink/15 rounded-xl px-3 py-1.5 text-sm font-bold text-ink flex items-baseline gap-1.5">
            <span class="w-2.5 h-2.5 rounded-full border border-ink shrink-0" style="background:${item.playerColor}"></span>
            <span class="font-black shrink-0">${escapeHtml(item.playerName)}:</span>
            <span class="truncate text-ink/85">${escapeHtml(item.text)}</span>
          </div>
        `;
      })
      .join('');

    this.feedEl.scrollTop = this.feedEl.scrollHeight;
  }

  private renderBoard(sim: CoretCepatSimulation): void {
    if (!this.boardEl) return;
    const sorted = sim.getSortedPlayers();
    const drawerId = sim.currentDrawerId;

    this.boardEl.innerHTML = sorted
      .map((st, idx) => {
        const isDrawer = st.player.id === drawerId;
        const guessed = sim.guessedThisTurn.has(st.player.id);
        const statusBadge = isDrawer
          ? `<span class="brutal-pill bg-yellow text-ink px-2 py-0.5 text-[10px]">🖌️ LUKIS</span>`
          : guessed
            ? `<span class="brutal-pill bg-mint text-ink px-2 py-0.5 text-[10px]">✓ BENAR</span>`
            : '';

        return `
          <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border-[2px] ${
            isDrawer
              ? 'border-ink bg-yellow/35'
              : guessed
                ? 'border-ink bg-[#D5F7EE]'
                : 'border-ink/20 bg-cream/40'
          }">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-display text-sm w-5 text-center text-muted">#${idx + 1}</span>
              <span class="w-3.5 h-3.5 rounded-full border-[2px] border-ink shrink-0" style="background:${st.player.color}"></span>
              <span class="font-extrabold text-sm truncate">${escapeHtml(st.player.name)}</span>
              ${statusBadge}
            </div>
            <span class="font-display text-base text-ink shrink-0">${st.score.toLocaleString('id-ID')}</span>
          </div>
        `;
      })
      .join('');
  }

  destroy(): void {
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.rootEl && this.rootEl.parentNode === this.container) {
      this.container.removeChild(this.rootEl);
    }
    this.rootEl = null;
    this.canvasEl = null;
    this.ctx = null;
  }
}
