export interface BlobRenderParams {
  name: string;
  color: string;
  x: number;
  y: number;
  radius: number;
  fx: number;
  fy: number;
  alive?: boolean;
  fallProgress?: number;
  pushing?: boolean;
  hitFlash?: boolean;
  stunned?: boolean;
  invulnerable?: boolean;
  showDirectionArrow?: boolean;
  badgeText?: string;
}

export interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

export function isLowQualityMode(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.lowQuality === 'true';
}

/**
 * Returns the Canvas 2D backing pixel ratio. Caps to 0.75 in Low Quality mode
 * so weak TVs and streaming sticks stay smoothly above 40 FPS.
 */
export function getCanvasRenderScale(): number {
  if (typeof window === 'undefined') return 1;
  if (isLowQualityMode()) return 0.75;
  return Math.min(window.devicePixelRatio || 1, 2);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function drawRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Shared neo-brutalist Canvas 2D blob character sprite used by Dorong-dorongan
 * and Rebut Receh.
 */
export function drawBlobCharacter(
  ctx: CanvasRenderingContext2D,
  blob: BlobRenderParams,
): void {
  const alive = blob.alive ?? true;
  const fallProgress = blob.fallProgress ?? 0;
  const scale = alive
    ? blob.pushing
      ? 1.14
      : 1
    : Math.max(0.15, 1 - fallProgress * 0.85);
  const radius = blob.radius * scale;

  ctx.save();
  ctx.translate(blob.x, blob.y);

  if (!alive) {
    ctx.globalAlpha = Math.max(0, 1 - fallProgress);
  } else if (blob.invulnerable) {
    // Subtle blink during post-bomb invulnerability
    ctx.globalAlpha = Math.floor(performance.now() / 80) % 2 === 0 ? 0.55 : 1;
  }

  // Offset hard shadow on arena surface
  if (alive) {
    ctx.beginPath();
    ctx.arc(4, 6, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#111111';
    ctx.fill();
  }

  // Optional directional nose arrow (used by Dorong-dorongan)
  if (alive && blob.showDirectionArrow) {
    const tipX = blob.fx * (radius + 9);
    const tipY = blob.fy * (radius + 9);
    const perpX = -blob.fy * 8;
    const perpY = blob.fx * 8;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(blob.fx * (radius - 2) + perpX, blob.fy * (radius - 2) + perpY);
    ctx.lineTo(blob.fx * (radius - 2) - perpX, blob.fy * (radius - 2) - perpY);
    ctx.closePath();
    ctx.fillStyle = blob.pushing ? '#FFD23F' : '#111111';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();
  }

  // Main colored blob circle
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = blob.hitFlash ? '#FFFFFF' : blob.color;
  ctx.fill();
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Expressive eyes shifted toward facing direction
  const eyeShiftX = blob.fx * 5 * scale;
  const eyeShiftY = blob.fy * 5 * scale;
  const eyeSep = 7.5 * scale;

  ctx.fillStyle = '#111111';
  if (blob.hitFlash || blob.stunned || !alive) {
    // Surprised / dizzy face on hit or fall
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.8 * scale;
    ctx.lineCap = 'round';

    if (blob.stunned) {
      // X eyes when stunned by bomb
      const s = 3.2 * scale;
      for (const dir of [-1, 1]) {
        const cx = eyeShiftX + dir * eyeSep;
        const cy = eyeShiftY - 3 * scale;
        ctx.beginPath();
        ctx.moveTo(cx - s, cy - s);
        ctx.lineTo(cx + s, cy + s);
        ctx.moveTo(cx + s, cy - s);
        ctx.lineTo(cx - s, cy + s);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(eyeShiftX - eyeSep, eyeShiftY - 3 * scale, 3.6 * scale, 0, Math.PI * 2);
      ctx.arc(eyeShiftX + eyeSep, eyeShiftY - 3 * scale, 3.6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(eyeShiftX, eyeShiftY + 7 * scale, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(eyeShiftX - eyeSep, eyeShiftY - 3 * scale, 3.2 * scale, 0, Math.PI * 2);
    ctx.arc(eyeShiftX + eyeSep, eyeShiftY - 3 * scale, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Cheerful smile
    ctx.beginPath();
    ctx.arc(eyeShiftX, eyeShiftY + 4 * scale, 5.5 * scale, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.8 * scale;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Crisp player name (and optional coin count) pill below blob
  if (alive) {
    const label = blob.badgeText ? `${blob.name} · ${blob.badgeText}` : blob.name;
    ctx.font = '900 14px Nunito, sans-serif';
    const textW = ctx.measureText(label).width;
    const badgeW = textW + 14;
    const badgeH = 22;
    const badgeY = radius + 8;

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.2;
    drawRoundRectPath(ctx, -badgeW / 2, badgeY, badgeW, badgeH, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, badgeY + badgeH / 2 + 0.5);
  }

  ctx.restore();
}

export function spawnBurstParticles(
  list: BurstParticle[],
  x: number,
  y: number,
  color: string,
  count: number,
  accentColor = '#FFD23F',
): void {
  const effectiveCount = isLowQualityMode()
    ? Math.max(2, Math.floor(count * 0.35))
    : count;

  for (let i = 0; i < effectiveCount; i += 1) {
    const angle = (i / effectiveCount) * Math.PI * 2 + (i % 3) * 0.22;
    const speed = 95 + ((i * 53) % 180);
    list.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 4 + (i % 4),
      color: i % 2 === 0 ? color : accentColor,
      age: 0,
      life: 0.35 + (i % 3) * 0.08,
    });
  }
}

export function stepBurstParticles(list: BurstParticle[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i]!;
    p.age += dt;
    if (p.age >= p.life) {
      list.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
  }
}

export function drawBurstParticles(
  ctx: CanvasRenderingContext2D,
  list: BurstParticle[],
): void {
  for (const p of list) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
