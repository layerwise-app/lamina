import { useTheme } from 'next-themes';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { cn } from '~/lib/utils';

export type BackdropKind = 'heart' | 'brain' | 'home';

export interface BackdropHandle {
  /** shift the far field as the camera turns (−1..1 each way) */
  parallax(x: number, y: number): void;
}

interface Palette {
  centre: string;
  mid: string;
  edge: string;
  blobs: string[];
  folds: string;
  vessels: string;
  /** strength of the soft folds and highlights */
  sheen: number;
  vesselAlpha: number;
}

const PALETTES: Record<'dark' | 'light', Record<BackdropKind, Palette>> = {
  dark: {
    heart: { centre: '#46190f', mid: '#250c08', edge: '#090403', blobs: ['#6a2518', '#80311f', '#4f1810', '#93432c', '#3a110b', '#5b2a1f'], folds: '#d08a6c', vessels: '#1a0604', sheen: 1, vesselAlpha: 0.5 },
    brain: { centre: '#2a1512', mid: '#160b09', edge: '#060303', blobs: ['#3d1f1a', '#4b2620', '#2f1713', '#583027'], folds: '#9a6656', vessels: '#120605', sheen: 0.45, vesselAlpha: 0.3 },
    home: { centre: '#3a1610', mid: '#1d0b08', edge: '#070302', blobs: ['#5e2116', '#702c1d', '#43160f', '#82402a', '#3a1d18'], folds: '#c48468', vessels: '#170604', sheen: 0.8, vesselAlpha: 0.4 }
  },
  light: {
    heart: { centre: '#f8eee8', mid: '#efdcd2', edge: '#d9bfb1', blobs: ['#ecd0c3', '#e5c0b1', '#f1ddd3', '#ddb2a2', '#f3e2da'], folds: '#fffaf6', vessels: '#b9867a', sheen: 0.9, vesselAlpha: 0.22 },
    brain: { centre: '#f7f0ec', mid: '#eee2db', edge: '#d9c8bf', blobs: ['#eddcd4', '#e7d0c6', '#f2e6e0'], folds: '#fffaf7', vessels: '#bf9a8e', sheen: 0.6, vesselAlpha: 0.15 },
    home: { centre: '#f8efe9', mid: '#eedfd6', edge: '#dac4b8', blobs: ['#ecd2c6', '#e6c4b6', '#f1e0d8', '#e0b9aa'], folds: '#fffaf6', vessels: '#bb8c80', sheen: 0.8, vesselAlpha: 0.18 }
  }
};

/** A small seeded generator, so the backdrop is the same on every visit. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * Paint an out-of-focus tissue field: a warm glow behind the organ, soft
 * blobs of tissue around it, a few broad wet folds catching the light and
 * thin vessels, all blurred as if far behind the focal plane.
 */
function paint(far: HTMLCanvasElement, near: HTMLCanvasElement, kind: BackdropKind, theme: 'dark' | 'light') {
  const pal = PALETTES[theme][kind];
  const W = far.width;
  const H = far.height;
  const ctx = far.getContext('2d');
  const ntx = near.getContext('2d');
  if (!ctx || !ntx) return;
  const rand = rng(kind === 'heart' ? 7 : kind === 'brain' ? 19 : 31);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.46, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.62);
  g.addColorStop(0, pal.centre);
  g.addColorStop(0.55, pal.mid);
  g.addColorStop(1, pal.edge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // soft masses of tissue, mostly in a ring round the middle (the organ sits in the hollow)
  const blobs = kind === 'brain' ? 26 : 44;
  for (let i = 0; i < blobs; i++) {
    const ang = rand() * Math.PI * 2;
    const ring = 0.28 + rand() * 0.42;
    const x = W * (0.5 + Math.cos(ang) * ring * 0.75);
    const y = H * (0.48 + Math.sin(ang) * ring * 0.62);
    const r = (0.06 + rand() * 0.16) * W;
    const col = pal.blobs[Math.floor(rand() * pal.blobs.length)];
    const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = (theme === 'dark' ? 0.35 : 0.5) + rand() * 0.35;
    bg.addColorStop(0, hexA(col, a));
    bg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.55 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // wet folds: broad curved strokes catching the light
  ctx.lineCap = 'round';
  const folds = kind === 'brain' ? 8 : 18;
  for (let i = 0; i < folds; i++) {
    const ang = rand() * Math.PI * 2;
    const ring = 0.3 + rand() * 0.35;
    const x0 = W * (0.5 + Math.cos(ang) * ring * 0.8);
    const y0 = H * (0.48 + Math.sin(ang) * ring * 0.7);
    const len = (0.12 + rand() * 0.22) * W;
    const t = ang + Math.PI / 2 + (rand() - 0.5) * 0.8;
    const x1 = x0 + Math.cos(t) * len;
    const y1 = y0 + Math.sin(t) * len;
    const cx = (x0 + x1) / 2 + (rand() - 0.5) * len * 0.6;
    const cy = (y0 + y1) / 2 + (rand() - 0.5) * len * 0.6;
    const width = (0.014 + rand() * 0.034) * W;
    // the fold's shadowed flank, a little below its crest, then the wet crest catching the light
    const nx = -Math.sin(t) * width * 0.9;
    const ny = Math.cos(t) * width * 0.9;
    ctx.strokeStyle = hexA(pal.edge, 0.42 * pal.sheen);
    ctx.lineWidth = width * 2.2;
    ctx.beginPath();
    ctx.moveTo(x0 + nx, y0 + ny);
    ctx.quadraticCurveTo(cx + nx, cy + ny, x1 + nx, y1 + ny);
    ctx.stroke();
    ctx.strokeStyle = hexA(pal.folds, (0.08 + rand() * 0.16) * pal.sheen);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }
  // thin vessels in the near layer, less blurred
  ntx.clearRect(0, 0, near.width, near.height);
  ntx.lineCap = 'round';
  const vessels = kind === 'brain' ? 9 : 18;
  for (let i = 0; i < vessels; i++) {
    let x = rand() * W;
    let y = rand() * H;
    // keep the middle (behind the organ) clear
    if (Math.hypot(x / W - 0.5, y / H - 0.48) < 0.22) x = x < W / 2 ? x * 0.4 : W - (W - x) * 0.4;
    let dir = rand() * Math.PI * 2;
    ntx.strokeStyle = hexA(pal.vessels, pal.vesselAlpha * (0.5 + rand() * 0.5));
    ntx.lineWidth = 0.6 + rand() * 1.6;
    ntx.beginPath();
    ntx.moveTo(x, y);
    const steps = 8 + Math.floor(rand() * 10);
    for (let k = 0; k < steps; k++) {
      dir += (rand() - 0.5) * 0.7;
      const l = (0.015 + rand() * 0.03) * W;
      const nx = x + Math.cos(dir) * l;
      const ny = y + Math.sin(dir) * l;
      ntx.quadraticCurveTo((x + nx) / 2 + (rand() - 0.5) * l * 0.5, (y + ny) / 2 + (rand() - 0.5) * l * 0.5, nx, ny);
      x = nx;
      y = ny;
    }
    ntx.stroke();
  }
}

/**
 * The atlas backdrop: a warm, dark vignette over an out-of-focus tissue field,
 * so the organ sits inside the body rather than in a void. Painted once per
 * organ and theme on two small canvases (far and near), blurred by CSS, and
 * shifted a little as the camera turns.
 */
export const Backdrop = forwardRef<BackdropHandle, { kind: BackdropKind; className?: string }>(function Backdrop({ kind, className }, ref) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const farRef = useRef<HTMLCanvasElement>(null);
  const nearRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const theme: 'dark' | 'light' = mounted && resolvedTheme === 'light' ? 'light' : 'dark';
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!mounted || !farRef.current || !nearRef.current) return;
    paint(farRef.current, nearRef.current, kind, theme);
  }, [kind, theme, mounted]);
  useImperativeHandle(ref, () => ({
    parallax(x: number, y: number) {
      const el = wrapRef.current;
      if (el) el.style.transform = `translate3d(${(-x * 2.2).toFixed(2)}%, ${(y * 1.6).toFixed(2)}%, 0) scale(1.12)`;
    }
  }));
  return (
    <div className={cn('pointer-events-none absolute inset-0 overflow-hidden', theme === 'dark' ? 'bg-[#0b0605]' : 'bg-[#ead9cf]', className)} aria-hidden>
      <div ref={wrapRef} className='absolute inset-0 will-change-transform' style={{ transform: 'scale(1.12)' }}>
        <canvas ref={farRef} width={640} height={400} className='absolute inset-[-6%] h-[112%] w-[112%] blur-[18px]' />
        <canvas ref={nearRef} width={640} height={400} className='absolute inset-[-6%] h-[112%] w-[112%] blur-[2.5px] opacity-80' />
      </div>
      {/* the vignette, and a soft darkening behind the side columns of text */}
      <div className='absolute inset-0' style={{ background: theme === 'dark' ? 'radial-gradient(ellipse 75% 70% at 50% 48%, transparent 30%, rgba(5, 2, 2, 0.72) 100%)' : 'radial-gradient(ellipse 75% 70% at 50% 48%, transparent 35%, rgba(120, 80, 64, 0.22) 100%)' }} />
    </div>
  );
});
