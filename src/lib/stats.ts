import { dayKey, type Book, type LibraryEntry, type ReadingSession } from "./types";

export type YearSummary = {
  year: number;
  count: number;
  pages: number;
  best?: LibraryEntry;
  /** Hasta 4 mejores lecturas del año (por puntuación, después favoritos y más recientes). */
  top: LibraryEntry[];
};

const finishedYear = (e: LibraryEntry) => new Date(e.finishedAt ?? e.addedAt).getFullYear();

/** Resumen de lecturas terminadas en `year`. */
export function yearSummary(entries: LibraryEntry[], year = new Date().getFullYear()): YearSummary {
  const read = entries.filter((e) => e.status === "read" && finishedYear(e) === year);
  const ranked = [...read].sort(
    (a, b) =>
      (b.rating ?? 0) - (a.rating ?? 0) ||
      Number(b.favorite) - Number(a.favorite) ||
      (b.finishedAt ?? b.addedAt) - (a.finishedAt ?? a.addedAt),
  );
  return {
    year,
    count: read.length,
    pages: read.reduce((n, e) => n + (e.book.pages ?? 0), 0),
    best: ranked.find((e) => e.rating) ?? ranked[0],
    top: ranked.slice(0, 4),
  };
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
    if (e.status === "read") at(dayKey(e.finishedAt ?? e.addedAt)).finished.push(e);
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

export function activityKpis(days: Map<string, DayActivity>, year: number, today = new Date()) {
  let readingDays = 0;
  let pages = 0;
  let finished = 0;
  for (const [key, d] of days) {
    if (!key.startsWith(`${year}-`)) continue;
    if (hasActivity(d)) readingDays += 1;
    pages += d.pages;
    finished += d.finished.length;
  }
  // Racha: días seguidos hasta hoy; si hoy todavía no leíste, cuenta desde ayer.
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!hasActivity(days.get(dayKey(cursor.getTime())))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (hasActivity(days.get(dayKey(cursor.getTime())))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return { readingDays, streak, pages, finished };
}
