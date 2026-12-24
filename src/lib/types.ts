export type Book = {
  /** Identificador estable (clave de Open Library o `isbn:<n>`) */
  id: string;
  title: string;
  author: string;
  year?: number;
  coverUrl?: string;
  isbn?: string;
  pages?: number;
  description?: string;
  /** Sinopsis escrita por el usuario; tiene prioridad sobre cualquier otra. */
  customSynopsis?: string;
  /** Correcciones del usuario sobre su edición; tienen prioridad sobre el catálogo compartido. */
  custom?: { title?: string; pages?: number; coverUrl?: string };
};

/** tengo / prestado / quiero (sin valor = tengo). */
export type Ownership = "own" | "borrowed" | "wish";

export type Lang = "es" | "en";

export type ReadStatus = "reading" | "want" | "read";

export const STATUS_LABEL: Record<ReadStatus, string> = {
  reading: "Leyendo",
  want: "Pendientes",
  read: "Leídos",
};

export type LibraryEntry = {
  book: Book;
  status: ReadStatus;
  favorite: boolean;
  addedAt: number;
  finishedAt?: number;
  /** false = sé que lo terminé, pero no el día: no entra en calendario ni racha. */
  exactDate?: boolean;
  ownership?: Ownership;
  /** A quién hay que devolverlo. */
  lentBy?: string;
  /** Sinopsis en español ya traducida o resuelta (para no volver a pedirla). */
  synopsisEs?: string;
  /** 0.5 a 5, en pasos de 0.5 */
  rating?: number;
  /** Nota única de versiones anteriores. Si no hay `review`, se muestra como reseña. */
  note?: string;
  /** Reseña final completa. */
  review?: string;
  /** La reseña cuenta partes del libro: se muestra difuminada. */
  hasSpoilers?: boolean;
  /** Página por la que va (solo tiene sentido mientras lo está leyendo). */
  currentPage?: number;
  /** Pasajes o frases textuales del libro. */
  quotes?: Quote[];
  /** Apuntes sueltos de lectura (bitácora). */
  journalNotes?: JournalNote[];
};

export type Quote = { id: string; text: string; page?: number; createdAt: number };
export type JournalNote = { id: string; text: string; createdAt: number; hasSpoilers?: boolean };

/** Páginas leídas en un día (se registra sola al avanzar el progreso). */
export type ReadingSession = {
  id: string;
  bookId: string;
  /** Día local, YYYY-MM-DD */
  date: string;
  pagesRead: number;
  endPage?: number;
  createdAt: number;
};

/** Día local (no UTC) en formato YYYY-MM-DD. */
export const dayKey = (ms: number = Date.now()) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** La reseña vigente, con compatibilidad hacia la `note` vieja. */
export const reviewOf = (e?: Pick<LibraryEntry, "review" | "note">) => e?.review ?? e?.note ?? "";

export type BookList = {
  id: string;
  name: string;
  bookIds: string[];
};

export type ShelfState = {
  name: string;
  yearlyGoal: number;
  /** Meta de páginas por día. 0 = sin meta. */
  dailyPageGoal: number;
  initialBooks: Book[];
  onboardingCompleted: boolean;
  library: Record<string, LibraryEntry>;
  lists: BookList[];
  sessions: ReadingSession[];
  hideSynopsis: boolean;
  lang: Lang;
};

/**
 * El único título que se muestra: el que corregiste vos si existe, si no el de la ficha.
 * Toda pantalla y tarjeta pasa por acá.
 */
export const displayTitle = (b: Book) => b.custom?.title?.trim() || b.title;

/** "/works/OL123W" -> "OL123W" (las claves con "/" no sirven en una URL). */
export const bookSlug = (id: string) => id.replace(/^\/works\//, "");
export const bookHref = (id: string) => `/libro/${encodeURIComponent(bookSlug(id))}`;

/** Quita subtítulos redundantes: "(Edición…)", "[Spanish]", ": una novela", " / autor". */
export function cleanTitle(raw: string): string {
  let t = raw.replace(/\s*[([][^)\]]*[)\]]/g, "");
  t = t.split(" / ")[0];
  const i = t.indexOf(":");
  if (i > 2) t = t.slice(0, i);
  t = t.replace(/\s+/g, " ").trim();
  return t || raw.trim();
}
