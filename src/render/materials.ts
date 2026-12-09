// Shared 60fps tactile physical rendering primitives (zero per-frame allocations)
// Consistent upper-left directional light across all 6 labs.

export const PALETTE = {
  paper: '#f5f8fb',
  ink: '#13202e',
  inkSoft: '#33485c',
  muted: '#607489',
  grid: '#e2ebf3',
  blue: '#1c7ed6',
  blueDeep: '#1864ab',
  red: '#d92d20',
  orange: '#e8590c',
  green: '#16794b',
  amber: '#d97706',
  steelLight: '#e2e8f0',
  steelMid: '#94a3b8',
  steelDark: '#334155',
  brassLight: '#fde68a',
  brassMid: '#d97706',
  brassDark: '#78350f',
} as const;

export interface CanvasTheme {
  isDark: boolean;
  stageBg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  ink: string;
  inkSoft: string;
  muted: string;
  halo: string;
  blue: string;
  red: string;
  green: string;
  amber: string;
  axis: string;
  gridSubtle: string;
}

const LIGHT_CANVAS_THEME: CanvasTheme = {
  isDark: false,
  stageBg: '#f8f9fb',
  surface: '#ffffff',
  surfaceMuted: '#eef1f5',
  border: '#cbd5e1',
  ink: '#111827',
  inkSoft: '#334155',
  muted: '#475569',
  halo: 'rgba(248, 249, 251, 0.94)',
  blue: '#1d6fd8',
  red: '#dc2626',
  green: '#15803d',
  amber: '#d97706',
  axis: '#64748b',
  gridSubtle: 'rgba(148, 163, 184, 0.24)',
};

const DARK_CANVAS_THEME: CanvasTheme = {
  isDark: true,
  stageBg: '#131720',
  surface: '#191e29',
  surfaceMuted: '#222938',
  border: '#334155',
  ink: '#f1f5f9',
  inkSoft: '#cbd5e1',
  muted: '#94a3b8',
  halo: 'rgba(19, 23, 32, 0.94)',
  blue: '#60a5fa',
  red: '#f87171',
  green: '#4ade80',
  amber: '#fbbf24',
  axis: '#94a3b8',
  gridSubtle: 'rgba(148, 163, 184, 0.14)',
};

export function getCanvasTheme(isDark: boolean): CanvasTheme {
  return isDark ? DARK_CANVAS_THEME : LIGHT_CANVAS_THEME;
}

export function isCanvasDarkMode(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  );
}

/**
 * Pure, checkered-free physics stage background with an ultra-subtle corner vignette
 * for natural studio depth behind 3D metallic/glass instruments.
 */
export function clearCleanStage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isDark: boolean = isCanvasDarkMode()
): void {
  const theme = getCanvasTheme(isDark);
  ctx.save();
  ctx.fillStyle = theme.stageBg;
  ctx.fillRect(0, 0, width, height);

  if (width > 0 && height > 0) {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const outerR = Math.hypot(cx, cy);
    const innerR = outerR * 0.54;
    const vignette = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(
      1,
      isDark ? 'rgba(0, 0, 0, 0.24)' : 'rgba(15, 23, 42, 0.04)'
    );
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

const UI_FONT = '"Be Vietnam Pro", system-ui, sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, monospace';

export interface SphereSprite {
  canvas: HTMLCanvasElement;
  half: number;
}

const sphereCache = new Map<string, SphereSprite>();
let currentDpr = 1;

export function setMaterialsDpr(dpr: number) {
  const safeDpr = Math.max(1, Math.min(2, dpr || 1));
  if (safeDpr !== currentDpr) {
    currentDpr = safeDpr;
    sphereCache.clear();
  }
}

function parseHex(c: string): [number, number, number] {
  const clean = c.trim();
  if (clean.startsWith('#') && clean.length === 4) {
    return [
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
      parseInt(clean[3] + clean[3], 16),
    ];
  }
  return [
    parseInt(clean.slice(1, 3), 16) || 0,
    parseInt(clean.slice(3, 5), 16) || 0,
    parseInt(clean.slice(5, 7), 16) || 0,
  ];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): string {
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(
    a[1] + (b[1] - a[1]) * t
  )},${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

/**
 * Cached 3D shaded sphere sprite (baked contact shadow + upper-left specular light + projector contrast rim).
 * Built once per (color, radius, dpr); per-frame cost is a single drawImage().
 */
export function getSphereSprite(color: string, radius: number): SphereSprite {
  const key = `${color}|${radius.toFixed(1)}|${currentDpr}`;
  const hit = sphereCache.get(key);
  if (hit) return hit;

  const pad = Math.ceil(radius * 0.55) + 1;
  const half = radius + pad;
  const px = Math.ceil(half * 2 * currentDpr);
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;

  const g = canvas.getContext('2d')!;
  const s = px / (half * 2);
  const cx = px / 2;
  const cy = px / 2;
  const R = radius * s;
  const base = parseHex(color);

  // Baked soft contact shadow (below-right)
  const sh = g.createRadialGradient(
    cx + R * 0.28,
    cy + R * 0.4,
    R * 0.3,
    cx + R * 0.28,
    cy + R * 0.4,
    R * 1.32
  );
  sh.addColorStop(0, 'rgba(15, 25, 40, 0.25)');
  sh.addColorStop(1, 'rgba(15, 25, 40, 0)');
  g.fillStyle = sh;
  g.fillRect(0, 0, px, px);

  // 3D sphere body gradient (upper-left key light)
  const body = g.createRadialGradient(
    cx - R * 0.35,
    cy - R * 0.4,
    R * 0.08,
    cx - R * 0.1,
    cy - R * 0.12,
    R * 1.05
  );
  body.addColorStop(0, mixRgb(base, [255, 255, 255], 0.65));
  body.addColorStop(0.45, color);
  body.addColorStop(1, mixRgb(base, [0, 0, 0], 0.44));
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.fillStyle = body;
  g.fill();

  // Crisp dark rim for classroom projector readability
  g.lineWidth = Math.max(1, 0.75 * s);
  g.strokeStyle = mixRgb(base, [0, 0, 0], 0.55);
  g.stroke();

  // Specular highlight dot
  if (radius >= 2.5) {
    g.beginPath();
    g.arc(
      cx - R * 0.36,
      cy - R * 0.4,
      Math.max(0.75 * s, R * 0.2),
      0,
      Math.PI * 2
    );
    g.fillStyle = 'rgba(255, 255, 255, 0.88)';
    g.fill();
  }

  const sprite = { canvas, half };
  if (sphereCache.size > 200) sphereCache.clear();
  sphereCache.set(key, sprite);
  return sprite;
}

export function drawSphere(
  ctx: CanvasRenderingContext2D,
  color: string,
  r: number,
  x: number,
  y: number
) {
  const sp = getSphereSprite(color, r);
  ctx.drawImage(sp.canvas, x - sp.half, y - sp.half, sp.half * 2, sp.half * 2);
}

/** 3-layer shaded rope / wire / tube stroke (dark core + body tone + white specular edge). */
export function strokeShadedTube(
  ctx: CanvasRenderingContext2D,
  drawPath: () => void,
  width: number,
  bodyColor = '#64748b',
  coreColor = '#1e293b'
) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.beginPath();
  drawPath();
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = width;
  ctx.stroke();

  ctx.beginPath();
  drawPath();
  ctx.strokeStyle = bodyColor;
  ctx.lineWidth = width * 0.64;
  ctx.stroke();

  ctx.translate(0, -width * 0.16);
  ctx.beginPath();
  drawPath();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = Math.max(1, width * 0.2);
  ctx.stroke();
  ctx.restore();
}

/** 3D metallic vertical or horizontal helical coil spring. */
export function drawMetallicSpring(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  coils = 12,
  radius = 14
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 12) return;
  const angle = Math.atan2(dy, dx);
  const lead = Math.min(14, len * 0.12);
  const bodyLen = Math.max(4, len - lead * 2);

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(angle);

  const tracePath = () => {
    ctx.moveTo(0, 0);
    ctx.lineTo(lead, 0);
    const steps = coils * 2;
    for (let i = 1; i <= steps; i++) {
      const px = lead + (bodyLen * i) / steps;
      const py = i === steps ? 0 : i % 2 === 1 ? -radius : radius;
      ctx.lineTo(px, py);
    }
    ctx.lineTo(len, 0);
  };

  strokeShadedTube(ctx, tracePath, 5.2, '#94a3b8', '#334155');
  ctx.restore();
}

/** Brushed-metal lab instrument housing with bevel, corner screws, and active status LED. */
export function drawMetalCasing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ledActive = true
) {
  ctx.save();
  // Soft drop contact shadow
  ctx.fillStyle = 'rgba(15, 25, 40, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 4, w, h, 8);
  ctx.fill();

  // Metallic vertical body gradient
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#eef3f8');
  grad.addColorStop(0.5, '#d5dfe9');
  grad.addColorStop(1, '#b8c6d6');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.stroke();

  // Top highlight bevel
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 1.5);
  ctx.lineTo(x + w - 6, y + 1.5);
  ctx.stroke();

  // Corner screws
  const inset = 7;
  for (const [sx, sy] of [
    [x + inset, y + inset],
    [x + w - inset, y + inset],
    [x + inset, y + h - inset],
    [x + w - inset, y + h - inset],
  ]) {
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Status LED
  const lx = x + w - 16;
  const ly = y + 14;
  ctx.fillStyle = ledActive ? '#16a34a' : '#dc2626';
  ctx.beginPath();
  ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(lx - 1, ly - 1, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Box-free bold label with crisp stage-colored halo (zero ugly rectangular frames). */
export function drawHaloLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: {
    size?: number;
    color?: string;
    mono?: boolean;
    align?: CanvasTextAlign;
    halo?: string;
  } = {}
) {
  const isDark = isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  const { size = 12, mono = false, align = 'center' } = opts;

  let resolvedColor = opts.color ?? theme.ink;
  if (isDark && opts.color) {
    if (opts.color === PALETTE.ink) resolvedColor = theme.ink;
    else if (opts.color === PALETTE.inkSoft) resolvedColor = theme.inkSoft;
    else if (opts.color === PALETTE.muted) resolvedColor = theme.muted;
    else if (opts.color === PALETTE.blueDeep || opts.color === PALETTE.blue)
      resolvedColor = theme.blue;
    else if (opts.color === PALETTE.red) resolvedColor = theme.red;
    else if (opts.color === PALETTE.green) resolvedColor = theme.green;
    else if (opts.color === PALETTE.amber) resolvedColor = theme.amber;
  }

  let resolvedHalo = opts.halo ?? theme.halo;
  if (
    isDark &&
    opts.halo &&
    (opts.halo === 'rgba(245,248,251,0.95)' ||
      opts.halo === 'rgba(255, 255, 255, 0.96)')
  ) {
    resolvedHalo = theme.halo;
  }

  ctx.save();
  ctx.font = `600 ${size}px ${mono ? MONO_FONT : UI_FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = resolvedHalo;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = resolvedColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Subtle dashed grab-affordance ring for draggable objects + optional one-time ghost cue. */
export function drawGrabAffordance(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hovered: boolean,
  ghostHint?: string
) {
  const isDark = isCanvasDarkMode();
  const theme = getCanvasTheme(isDark);
  ctx.save();
  ctx.strokeStyle = hovered
    ? theme.blue
    : isDark
      ? 'rgba(96, 165, 250, 0.52)'
      : 'rgba(29, 111, 216, 0.45)';
  ctx.lineWidth = hovered ? 1.8 : 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(x, y, r + 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (ghostHint) {
    drawHaloLabel(ctx, ghostHint, x, y - r - 15, {
      size: 11,
      color: theme.blue,
    });
  }
  ctx.restore();
}

/**
 * Optical normal-mapped water shading (Fresnel/sky-glare look for Canvas 2D Uint32Array).
 * Returns packed little-endian ABGR uint32 pixel for fast ImageData rendering.
 */
export function shadeWaterPixelABGR(
  dhdx: number,
  dhdy: number,
  height: number
): number {
  // Surface normal N = normalize(-dhdx, -dhdy, 1)
  const nx = -dhdx * 2.4;
  const ny = -dhdy * 2.4;
  const nz = 1.0;
  const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
  const Nz = nz * invLen;
  const Nx = nx * invLen;
  const Ny = ny * invLen;

  // Directional sky key light from upper-left-front
  const dotL = Math.max(0, Nx * -0.45 + Ny * -0.55 + Nz * 0.7);
  // Crisp two-lobe specular glare on wave crests (exact integer powers, zero Math.pow overhead)
  const d2 = dotL * dotL;
  const d3 = d2 * dotL;
  const d4 = d2 * d2;
  const d8 = d4 * d4;
  const d14 = d8 * d4 * d2;
  const spec = d14 * 0.92 + d3 * 0.28;
  // Subtle depth tint (troughs darker navy, crests clearer teal-blue)
  const hBoost = Math.max(-0.22, Math.min(0.25, height * 0.25));

  const r = Math.min(255, Math.max(0, (12 + hBoost * 30 + spec * 230 + 0.5) | 0));
  const g = Math.min(255, Math.max(0, (48 + hBoost * 60 + spec * 215 + 0.5) | 0));
  const b = Math.min(255, Math.max(0, (92 + hBoost * 75 + spec * 185 + 0.5) | 0));
  return (255 << 24) | (b << 16) | (g << 8) | r;
}
