import { dayKey, type Book, type LibraryEntry, type ReadingSession } from "./types";

export type YearSummary = {
  year: number;
  count: number;
  pages: number;
  best?: LibraryEntry;
  /** Hasta 4 mejores lecturas del año (por puntuación, después favoritos y más recientes). */
  top: LibraryEntry[];
};

/* ───── Única fuente de verdad: Perfil, Actividad y Resumen salen de acá ───── */

/** Año en que se terminó (aunque no se sepa el día). */
const finishedIn = (e: LibraryEntry) => new Date(e.finishedAt ?? e.addedAt).getFullYear();
/** Terminado con fecha real: es lo único que entra en calendario, barras y racha. */
export const isDated = (e: LibraryEntry) => e.status === "read" && e.exactDate !== false;

export type ReadingStats = {
  /** Todos los terminados, de cualquier año. */
  total: number;
  /** Terminados en el año (con o sin fecha exacta). */
  finished: LibraryEntry[];
  /** De esos, cuántos no tienen fecha exacta. */
  undated: number;
  /** Páginas del año: libros terminados + lo registrado en los que siguen abiertos, sin contar dos veces. */
  pages: number;
  readingDays: number;
  streak: number;
  days: Map<string, DayActivity>;
};

export function readingStats(
  entries: LibraryEntry[],
  sessions: ReadingSession[],
  year = new Date().getFullYear(),
  today = new Date(),
): ReadingStats {
  const all = entries.filter((e) => e.status === "read");
  const finished = all.filter((e) => finishedIn(e) === year);

  const logged = new Map<string, number>();
  for (const s of sessions) {
    if (s.date.startsWith(`${year}-`)) logged.set(s.bookId, (logged.get(s.bookId) ?? 0) + s.pagesRead);
  }
  let pages = 0;
  for (const e of finished) {
    pages += Math.max(e.book.pages ?? 0, logged.get(e.book.id) ?? 0);
    logged.delete(e.book.id);
  }
  for (const n of logged.values()) pages += n;

  const days = activityByDay(entries, sessions);
  let readingDays = 0;
  for (const [key, d] of days) if (key.startsWith(`${year}-`) && hasActivity(d)) readingDays += 1;

  // Racha: días seguidos hasta hoy; si hoy todavía no leíste, cuenta desde ayer.
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!hasActivity(days.get(dayKey(cursor.getTime())))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (hasActivity(days.get(dayKey(cursor.getTime())))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return { total: all.length, finished, undated: finished.filter((e) => !isDated(e)).length, pages, readingDays, streak, days };
}

/** Resumen del año (póster y tarjeta), sobre los mismos números. */
export function yearSummary(entries: LibraryEntry[], sessions: ReadingSession[], year = new Date().getFullYear()): YearSummary {
  const { finished, pages } = readingStats(entries, sessions, year);
  const ranked = [...finished].sort(
    (a, b) =>
      (b.rating ?? 0) - (a.rating ?? 0) ||
      Number(b.favorite) - Number(a.favorite) ||
      (b.finishedAt ?? b.addedAt) - (a.finishedAt ?? a.addedAt),
  );
  return { year, count: finished.length, pages, best: ranked.find((e) => e.rating) ?? ranked[0], top: ranked.slice(0, 4) };
}

export const pad2 = (n: number) => String(n).padStart(2, "0");

/** Separador de miles según idioma, para números grandes. */
export const fmtNum = (n: number, lang: string) => n.toLocaleString(lang === "es" ? "es-AR" : "en-US");

/* ---------- Actividad de lectura ---------- */

export type DayActivity = {
  pages: number;
  /** Libros terminados ese día. */
  finished: LibraryEntry[];
  /** Libros en los que se leyó ese día (sin repetir). */
  books: Book[];
};

/** Agrupa sesiones y libros terminados por día local (YYYY-MM-DD). */
export function activityByDay(entries: LibraryEntry[], sessions: ReadingSession[]): Map<string, DayActivity> {
  const days = new Map<string, DayActivity>();
  const at = (key: string) => {
    let d = days.get(key);
    if (!d) days.set(key, (d = { pages: 0, finished: [], books: [] }));
    return d;
  };
  const byId = new Map(entries.map((e) => [e.book.id, e.book]));
  for (const s of sessions) {
    const d = at(s.date);
    d.pages += s.pagesRead;
    const b = byId.get(s.bookId);
    if (b && !d.books.some((x) => x.id === b.id)) d.books.push(b);
  }
  for (const e of entries) {
    if (isDated(e)) at(dayKey(e.finishedAt ?? e.addedAt)).finished.push(e);
  }
  return days;
}

/** 0 = sin actividad … 4 = lo máximo (también si terminó un libro). */
export function activityLevel(d?: DayActivity): 0 | 1 | 2 | 3 | 4 {
  if (!d) return 0;
  if (d.finished.length) return 4;
  if (d.pages <= 0) return 0;
  if (d.pages < 15) return 1;
  if (d.pages < 40) return 2;
  if (d.pages < 80) return 3;
  return 4;
}

const hasActivity = (d?: DayActivity) => !!d && (d.pages > 0 || d.finished.length > 0);
