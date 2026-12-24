import { isDated } from "./stats";
import type { LibraryEntry, ReadingSession } from "./types";

/**
 * Ritmo, proyección y comparativas. Funciones puras sobre lo que ya se registra (sesiones y
 * fechas). Si un dato no alcanza, devuelven "sin dato": nunca se estima de la nada.
 */

const DAY = 86_400_000;
const WINDOW = 14;
/** Para creer en la fecha de inicio, las sesiones tienen que cubrir al menos esta parte del libro. */
const MIN_COVERAGE = 0.6;

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};
/** Días de calendario entre dos fechas locales (inmune a cambios de hora). */
const daysBetween = (a: Date, b: Date) => Math.round((midnight(b).getTime() - midnight(a).getTime()) / DAY);

export type Projection = {
  remaining: number;
  pct: number;
  estimate:
    | { kind: "none" } // sin sesiones o sin total de páginas
    | { kind: "one-day" } // recién empezado: falta un segundo día
    | { kind: "done" }
    | { kind: "ok"; pace: number; days: number; date: Date };
};

export function projection(entry: LibraryEntry, sessions: ReadingSession[], today = new Date()): Projection {
  const pages = entry.book.pages ?? 0;
  const current = entry.currentPage ?? 0;
  const remaining = Math.max(0, pages - current);
  const pct = pages ? Math.min(100, Math.round((current / pages) * 100)) : 0;
  const base = { remaining, pct };
  if (!pages) return { ...base, estimate: { kind: "none" } };
  if (!remaining) return { ...base, estimate: { kind: "done" } };

  const own = sessions.filter((s) => s.bookId === entry.book.id && s.pagesRead > 0);
  if (!own.length) return { ...base, estimate: { kind: "none" } };
  const first = own.reduce((min, s) => (s.date < min ? s.date : min), own[0].date);
  const span = daysBetween(fromKey(first), today) + 1; // incluye hoy y los días sin leer
  if (span < 2) return { ...base, estimate: { kind: "one-day" } };

  // Últimos 14 días; con menos de 2 días registrados ahí, el promedio desde que se empezó.
  const recent = own.filter((s) => daysBetween(fromKey(s.date), today) < WINDOW);
  const useRecent = new Set(recent.map((s) => s.date)).size >= 2;
  const read = (useRecent ? recent : own).reduce((n, s) => n + s.pagesRead, 0);
  const pace = read / (useRecent ? Math.min(WINDOW, span) : span);
  const days = Math.ceil(remaining / pace);
  const date = midnight(today);
  date.setDate(date.getDate() + days);
  return { ...base, estimate: { kind: "ok", pace, days, date } };
}

/* ───── Contra tu promedio ───── */

export type Metric = "days" | "speed" | "rating" | "pages";
export type Comparison = { metric: Metric; value: number; average: number };

function measure(e: LibraryEntry, sessions: ReadingSession[]): Partial<Record<Metric, number>> {
  const pages = e.book.pages;
  const out: Partial<Record<Metric, number>> = { rating: e.rating || undefined, pages };
  if (!pages || !isDated(e) || !e.finishedAt) return out;
  const own = sessions.filter((s) => s.bookId === e.book.id && s.pagesRead > 0);
  if (!own.length) return out;
  const first = own.reduce((min, s) => (s.date < min ? s.date : min), own[0].date);
  const elapsed = daysBetween(fromKey(first), new Date(e.finishedAt));
  // Un solo registro el día que lo terminaste no dice cuándo lo empezaste.
  if (elapsed < 1 || own.reduce((n, s) => n + s.pagesRead, 0) < pages * MIN_COVERAGE) return out;
  out.days = elapsed + 1;
  out.speed = pages / out.days;
  return out;
}

/** Filas con dato propio y al menos otro libro contra el cual comparar. */
export function compareToAverage(entry: LibraryEntry, entries: LibraryEntry[], sessions: ReadingSession[]): Comparison[] {
  const all = entries.filter((e) => e.status === "read").map((e) => measure(e, sessions));
  const mine = measure(entry, sessions);
  return (["days", "speed", "rating", "pages"] as const).flatMap((metric) => {
    const value = mine[metric];
    const known = all.map((m) => m[metric]).filter((v): v is number => v !== undefined);
    if (value === undefined || known.length < 2) return [];
    return [{ metric, value, average: known.reduce((a, b) => a + b, 0) / known.length }];
  });
}

/* ───── Semana y rachas ───── */

/** Los 7 días (lunes a domingo) de la semana de `today`. */
export function weekOf(today = new Date()): Date[] {
  const monday = midnight(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
}

/** La racha más larga de días consecutivos (claves YYYY-MM-DD con actividad). */
export function bestStreak(keys: string[]): number {
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of [...keys].sort()) {
    const day = fromKey(key);
    run = prev && daysBetween(prev, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

/* ───── Ranking y lomos ───── */

export const readYear = (e: LibraryEntry) => new Date(e.finishedAt ?? e.addedAt).getFullYear();

/** Por puntaje (con medios), después favoritos y más recientes. Sin puntaje, al final. */
export const ranking = (entries: LibraryEntry[], year?: number) =>
  entries
    .filter((e) => e.status === "read" && (year === undefined || readYear(e) === year))
    .sort(
      (a, b) =>
        (b.rating ?? 0) - (a.rating ?? 0) ||
        Number(b.favorite) - Number(a.favorite) ||
        (b.finishedAt ?? b.addedAt) - (a.finishedAt ?? a.addedAt),
    );

const hashOf = (text: string) => {
  let hash = 0;
  for (const c of text) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return hash;
};

/** Grosor según páginas (entre 24 y 60 px), altura estable por libro y tono por autor. */
export function spineSize(id: string, author: string, pages?: number) {
  return {
    width: pages ? Math.round(Math.min(60, Math.max(24, 18 + pages / 18))) : 30,
    height: 156 + (hashOf(id) % 6) * 5,
    tone: hashOf(author) % 3,
  };
}
