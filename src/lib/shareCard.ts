/**
 * Tarjetas compartibles (9:16) dibujadas directo en <canvas>: sin dependencias y
 * sin riesgo de "canvas tainted". Las portadas se piden con CORS; si una falla,
 * se dibuja el respaldo editorial con título y autor, así la descarga nunca se rompe.
 */

const W = 1080;
const H = 1920;
const BG = "#111110";
const SURFACE = "#1A1918";
const FG = "#F2EFE9";
const MUTED = "#9E9A93";
const ACCENT = "#D96B43";

type CardBook = { title: string; author: string; coverUrl?: string };

function fonts() {
  const css = getComputedStyle(document.documentElement);
  const pick = (v: string, fb: string) => css.getPropertyValue(v).trim() || fb;
  return {
    serif: pick("--font-newsreader", "Georgia, serif"),
    sans: pick("--font-geist", "system-ui, sans-serif"),
  };
}

async function ensureFonts(serif: string, sans: string) {
  try {
    await Promise.all([
      document.fonts.load(`400 64px ${serif}`),
      document.fonts.load(`italic 400 64px ${serif}`),
      document.fonts.load(`400 24px ${sans}`),
      document.fonts.load(`500 24px ${sans}`),
    ]);
  } catch {
    /* seguimos con la fuente de respaldo */
  }
}

function loadImage(url?: string, timeout = 7000): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), timeout);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth >= 10 && img.naturalHeight >= 10 ? img : null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.replace(/[\s,.;:]+$/, "")}…`;
    return kept;
  }
  return lines;
}

function setup() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  return { canvas, ctx };
}

function grain(ctx: CanvasRenderingContext2D) {
  const n = document.createElement("canvas");
  n.width = n.height = 220;
  const nctx = n.getContext("2d")!;
  const data = nctx.createImageData(220, 220);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = Math.random() * 255;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  nctx.putImageData(data, 0, 0);
  ctx.save();
  ctx.globalAlpha = 0.035;
  ctx.fillStyle = ctx.createPattern(n, "repeat")!;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tracking: number, align: "left" | "center" = "left") {
  const upper = text.toUpperCase();
  const widths = [...upper].map((c) => ctx.measureText(c).width + tracking);
  const total = widths.reduce((a, b) => a + b, 0) - tracking;
  let cx = align === "center" ? x - total / 2 : x;
  [...upper].forEach((c, i) => {
    ctx.fillText(c, cx, y);
    cx += widths[i];
  });
  return total;
}

/** Portada 2:3 con sombra, borde y lomo; si no hay imagen, respaldo editorial. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  book: CardBook,
  x: number,
  y: number,
  w: number,
  f: ReturnType<typeof fonts>,
  rotate = 0,
) {
  const h = (w * 3) / 2;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.translate(-w / 2, -h / 2);

  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.7)";
  ctx.shadowBlur = w * 0.18;
  ctx.shadowOffsetY = w * 0.07;
  ctx.fillStyle = SURFACE;
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 4);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 4);
  ctx.clip();
  if (img) {
    // object-fit: cover
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s;
    const ih = img.naturalHeight * s;
    ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
  } else {
    const pad = w * 0.1;
    ctx.fillStyle = FG;
    ctx.font = `400 ${w * 0.13}px ${f.serif}`;
    const lines = wrap(ctx, book.title, w - pad * 2, 5);
    lines.forEach((l, i) => ctx.fillText(l, pad, pad + w * 0.14 + i * w * 0.15));
    if (book.author) {
      ctx.fillStyle = MUTED;
      ctx.font = `400 ${w * 0.08}px ${f.sans}`;
      wrap(ctx, book.author, w - pad * 2, 2).forEach((l, i, a) => ctx.fillText(l, pad, h - pad - (a.length - 1 - i) * w * 0.1));
    }
  }
  // lomo
  const g = ctx.createLinearGradient(0, 0, Math.max(6, w * 0.035), 0);
  g.addColorStop(0, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, Math.max(6, w * 0.035), h);
  ctx.restore();

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(1, 1, w - 2, h - 2, 4);
  ctx.stroke();
  ctx.restore();
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawStars(ctx: CanvasRenderingContext2D, rating: number, x: number, y: number, size: number) {
  const gap = size * 0.35;
  for (let i = 0; i < 5; i++) {
    const cx = x + size / 2 + i * (size + gap);
    const cy = y + size / 2;
    const fill = Math.min(1, Math.max(0, rating - i));
    starPath(ctx, cx, cy, size / 2);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 3;
    ctx.stroke();
    if (fill > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - size / 2, cy - size / 2, size * fill, size);
      ctx.clip();
      starPath(ctx, cx, cy, size / 2);
      ctx.fillStyle = ACCENT;
      ctx.fill();
      ctx.restore();
    }
  }
}

function footer(ctx: CanvasRenderingContext2D, f: ReturnType<typeof fonts>) {
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(96, H - 190, W - 192, 2);
  ctx.fillStyle = MUTED;
  ctx.font = `400 52px ${f.serif}`;
  ctx.textAlign = "left";
  // El nombre va siempre con el logo (mismas proporciones que components/Logo.tsx).
  const k = 34 / 250; // alto del logo, a la altura de las mayúsculas
  [
    [0, 60, 190],
    [80, 0, 250],
    [160, 35, 215],
    [240, 80, 170],
  ].forEach(([x, y, h], i) => {
    ctx.fillStyle = i === 2 ? ACCENT : "#F2EFE9";
    ctx.fillRect(96 + x * k, H - 108 - (250 - y) * k, 52 * k, h * k);
  });
  ctx.fillStyle = MUTED;
  ctx.fillText("Lomo", 96 + 292 * k + 20, H - 108);
}

/* ---------- Resumen del año ---------- */

export type YearCardData = {
  year: number;
  name?: string;
  count: number;
  pages: number;
  top: (CardBook & { rating?: number })[];
  labels: { eyebrow: string; books: string; pages: string; top: string };
  numLocale: string;
};

export async function renderYearCard(d: YearCardData): Promise<HTMLCanvasElement> {
  const f = fonts();
  await ensureFonts(f.serif, f.sans);
  const imgs = await Promise.all(d.top.slice(0, 4).map((b) => loadImage(b.coverUrl)));
  const { canvas, ctx } = setup();

  // Eyebrow
  ctx.fillStyle = MUTED;
  ctx.font = `500 28px ${f.sans}`;
  spaced(ctx, `${d.labels.eyebrow} ${d.year}`, 96, 170, 6);
  if (d.name) {
    ctx.textAlign = "right";
    ctx.fillStyle = MUTED;
    ctx.font = `400 30px ${f.serif}`;
    ctx.fillText(d.name, W - 96, 170);
    ctx.textAlign = "left";
  }

  // Número grande
  ctx.fillStyle = FG;
  ctx.font = `400 340px ${f.serif}`;
  ctx.fillText(String(d.count), 84, 560);
  const nw = ctx.measureText(String(d.count)).width;
  ctx.fillStyle = MUTED;
  ctx.font = `italic 400 64px ${f.serif}`;
  ctx.fillText(d.labels.books, 96 + nw + 24, 560);

  // Páginas
  ctx.fillStyle = FG;
  ctx.font = `400 96px ${f.serif}`;
  const pg = d.pages.toLocaleString(d.numLocale);
  ctx.fillText(pg, 96, 700);
  const pw = ctx.measureText(pg).width;
  ctx.fillStyle = MUTED;
  ctx.font = `italic 400 44px ${f.serif}`;
  ctx.fillText(d.labels.pages, 96 + pw + 20, 700);

  // Top
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fillRect(96, 800, W - 192, 2);
  ctx.fillStyle = MUTED;
  ctx.font = `500 24px ${f.sans}`;
  spaced(ctx, d.labels.top, 96, 860, 5);

  const n = Math.max(1, Math.min(4, d.top.length));
  const gap = 28;
  const cw = (W - 192 - gap * (n - 1)) / n;
  const cwUse = Math.min(cw, 220);
  const rowW = cwUse * n + gap * (n - 1);
  const startX = 96 + (W - 192 - rowW) / 2;
  d.top.slice(0, 4).forEach((b, i) => {
    const x = startX + i * (cwUse + gap);
    drawCover(ctx, imgs[i], b, x, 900, cwUse, f);
    ctx.fillStyle = FG;
    ctx.font = `400 40px ${f.serif}`;
    ctx.fillText(String(i + 1).padStart(2, "0"), x, 900 + cwUse * 1.5 + 64);
  });

  // Mejor puntuado con su título
  const best = d.top[0];
  if (best) {
    const y = 900 + cwUse * 1.5 + 150;
    ctx.fillStyle = ACCENT;
    ctx.font = `500 22px ${f.sans}`;
    if (best.rating) drawStars(ctx, best.rating, 96, y - 30, 34);
    ctx.fillStyle = FG;
    ctx.font = `400 64px ${f.serif}`;
    wrap(ctx, best.title, W - 192, 2).forEach((l, i) => ctx.fillText(l, 96, y + 80 + i * 72));
    ctx.fillStyle = MUTED;
    ctx.font = `400 34px ${f.sans}`;
    ctx.fillText(best.author, 96, y + 80 + 2 * 72 + 6);
  }

  footer(ctx, f);
  grain(ctx);
  return canvas;
}

/* ---------- Tarjeta de un libro ---------- */

export type BookCardData = {
  title: string;
  author: string;
  coverUrl?: string;
  rating?: number;
  note?: string;
  eyebrow: string;
};

export async function renderBookCard(d: BookCardData): Promise<HTMLCanvasElement> {
  const f = fonts();
  await ensureFonts(f.serif, f.sans);
  const img = await loadImage(d.coverUrl);
  const { canvas, ctx } = setup();

  ctx.fillStyle = MUTED;
  ctx.font = `500 28px ${f.sans}`;
  spaced(ctx, d.eyebrow, 96, 170, 6);

  const cw = 520;
  drawCover(ctx, img, d, (W - cw) / 2, 260, cw, f, -2);

  let y = 260 + cw * 1.5 + 130;
  ctx.textAlign = "center";
  ctx.fillStyle = FG;
  ctx.font = `400 76px ${f.serif}`;
  const tl = wrap(ctx, d.title, W - 192, 2);
  tl.forEach((l, i) => ctx.fillText(l, W / 2, y + i * 84));
  y += tl.length * 84 - 20;
  ctx.fillStyle = MUTED;
  ctx.font = `400 36px ${f.sans}`;
  ctx.fillText(d.author, W / 2, y + 30);
  y += 100;

  if (d.rating) {
    const size = 56;
    const total = size * 5 + size * 0.35 * 4;
    drawStars(ctx, d.rating, (W - total) / 2, y, size);
    y += size + 70;
  }

  if (d.note?.trim()) {
    ctx.fillStyle = FG;
    ctx.font = `italic 400 44px ${f.serif}`;
    const lines = wrap(ctx, `“${d.note.trim().replace(/\s+/g, " ")}”`, W - 280, 5);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + i * 62));
  }

  ctx.textAlign = "left";
  footer(ctx, f);
  grain(ctx);
  return canvas;
}

/* ---------- Tarjeta de una cita ---------- */

export type QuoteCardData = {
  quote: string;
  page?: number;
  title: string;
  author: string;
  eyebrow: string;
  pageLabel?: string;
};

export async function renderQuoteCard(d: QuoteCardData): Promise<HTMLCanvasElement> {
  const f = fonts();
  await ensureFonts(f.serif, f.sans);
  const { canvas, ctx } = setup();

  ctx.fillStyle = MUTED;
  ctx.font = `500 28px ${f.sans}`;
  spaced(ctx, d.eyebrow, 96, 170, 6);

  // Tamaño según el largo, para que entre sin recortar.
  const text = d.quote.trim().replace(/\s+/g, " ");
  const size = text.length <= 120 ? 76 : text.length <= 240 ? 62 : text.length <= 420 ? 52 : 44;
  const lh = Math.round(size * 1.34);

  ctx.fillStyle = ACCENT;
  ctx.font = `400 220px ${f.serif}`;
  ctx.fillText("“", 84, 520);

  ctx.fillStyle = FG;
  ctx.font = `italic 400 ${size}px ${f.serif}`;
  const lines = wrap(ctx, text, W - 192, Math.floor(820 / lh));
  lines.forEach((l, i) => ctx.fillText(l, 96, 640 + i * lh));
  const endY = 640 + lines.length * lh;

  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(96, endY + 30, 72, 2);

  ctx.fillStyle = FG;
  ctx.font = `400 52px ${f.serif}`;
  wrap(ctx, d.title, W - 192, 2).forEach((l, i) => ctx.fillText(l, 96, endY + 120 + i * 60));
  const tl = wrap(ctx, d.title, W - 192, 2).length;
  ctx.fillStyle = MUTED;
  ctx.font = `400 32px ${f.sans}`;
  const meta = d.page ? `${d.author}  ·  ${d.pageLabel ?? "p."} ${d.page}` : d.author;
  ctx.fillText(meta, 96, endY + 120 + tl * 60 + 10);

  footer(ctx, f);
  grain(ctx);
  return canvas;
}

/* ---------- Salida ---------- */

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/png"),
  );
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function canShareFiles(blob: Blob, filename: string): boolean {
  try {
    return !!navigator.canShare?.({ files: [new File([blob], filename, { type: "image/png" })] });
  } catch {
    return false;
  }
}

/** Devuelve false si el usuario canceló. */
export async function shareBlob(blob: Blob, filename: string, title: string): Promise<boolean> {
  try {
    await navigator.share({ files: [new File([blob], filename, { type: "image/png" })], title });
    return true;
  } catch (e) {
    if ((e as Error).name === "AbortError") return false;
    downloadBlob(blob, filename);
    return true;
  }
}
