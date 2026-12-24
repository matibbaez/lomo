"use client";

import { useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./supabase/client";
import { isSupabaseConfigured } from "./supabase/config";
import { pullRemote, pushRemote, remoteOf, type Remote } from "./cloud";
import { LIMITS, clip, safeCoverUrl, validDailyGoal, validGoal, validPages, validRating } from "./validate";
import { cleanTitle, dayKey, type Book, type Lang, type LibraryEntry, type Ownership, type ReadStatus, type ShelfState } from "./types";

/**
 * Store de la app. Toda la UI lee/escribe solo desde acá.
 * Sin sesión: localStorage ("shelf:v1"). Con sesión: Supabase es la fuente de
 * verdad y localStorage es una caché optimista por usuario; cada cambio se
 * aplica al instante y se sube en segundo plano (ver `lib/cloud.ts`).
 */

const KEY = "shelf:v1";
/** Con sesión, la caché local es por usuario: no se mezcla con los datos anónimos. */
const cacheKey = (uid: string) => `shelf:v1:u:${uid}`;

const DEFAULT_STATE: ShelfState = {
  name: "",
  yearlyGoal: 24,
  dailyPageGoal: 0,
  initialBooks: [],
  onboardingCompleted: false,
  library: {},
  lists: [],
  sessions: [],
  hideSynopsis: false,
  lang: "es",
};

export type SyncStatus = "idle" | "error";

type Snapshot = ShelfState & {
  /** Listo para renderizar (localStorage leído y, si hay Supabase, sesión resuelta). */
  hydrated: boolean;
  userId: string | null;
  email: string | null;
  sync: SyncStatus;
};

const SERVER_SNAPSHOT: Snapshot = { ...DEFAULT_STATE, hydrated: false, userId: null, email: null, sync: "idle" };

let snapshot: Snapshot = SERVER_SNAPSHOT;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function readKey(key: string): Partial<ShelfState> | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<ShelfState>) : null;
  } catch {
    return null; // datos corruptos: arrancamos limpio
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  const stored = readKey(KEY) ?? {};
  snapshot = {
    ...normalize({ ...DEFAULT_STATE, ...stored }),
    hydrated: !isSupabaseConfigured,
    userId: null,
    email: null,
    sync: "idle",
  };
  initAuth();
}

const uniq = <T,>(items: T[], idOf: (x: T) => string): T[] => {
  const seen = new Set<string>();
  return items.filter((x) => {
    const id = idOf(x);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

/** Sin autor nulo ni URLs de portada peligrosas, venga de donde venga. */
function safeBook(book: Book): Book {
  const custom = book.custom && { ...book.custom };
  if (custom?.coverUrl && !safeCoverUrl(custom.coverUrl)) delete custom.coverUrl;
  return { ...book, author: book.author ?? "", pages: validPages(book.pages), coverUrl: safeCoverUrl(book.coverUrl), custom };
}

/** Limpia datos viejos o corruptos: sin ids repetidos en library, initialBooks ni lists. Idempotente. */
function normalize(state: ShelfState): ShelfState {
  // library: se reindexa por book.id real; si dos entradas apuntan al mismo libro, queda la primera.
  const entries = uniq(
    Object.values(state.library ?? {}).filter((e) => e?.book?.id),
    (e) => e.book.id,
  );
  const library: ShelfState["library"] = {};
  for (const e of entries) {
    // Títulos guardados antes de que existiera cleanTitle.
    // Un título corregido a mano se respeta tal cual.
    const title = e.book.custom?.title ?? cleanTitle(e.book.title || "Sin título");
    library[e.book.id] = { ...e, book: safeBook({ ...e.book, title }) };
  }
  return {
    ...state,
    yearlyGoal: validGoal(state.yearlyGoal),
    dailyPageGoal: validDailyGoal(state.dailyPageGoal),
    library,
    initialBooks: uniq(state.initialBooks ?? [], (b) => b.id).map(safeBook),
    lists: uniq(state.lists ?? [], (l) => l.id).map((l) => ({ ...l, bookIds: [...new Set(l.bookIds ?? [])] })),
    sessions: uniq(state.sessions ?? [], (s) => s.id).filter((s) => library[s.bookId]),
  };
}

const dataOf = (s: Snapshot): ShelfState => ({
  name: s.name,
  yearlyGoal: s.yearlyGoal,
  dailyPageGoal: s.dailyPageGoal,
  initialBooks: s.initialBooks,
  onboardingCompleted: s.onboardingCompleted,
  library: s.library,
  lists: s.lists,
  sessions: s.sessions,
  hideSynopsis: s.hideSynopsis,
  lang: s.lang,
});

function persist() {
  try {
    window.localStorage.setItem(snapshot.userId ? cacheKey(snapshot.userId) : KEY, JSON.stringify(dataOf(snapshot)));
  } catch {
    /* cuota llena o modo privado */
  }
}

function update(patch: Partial<ShelfState>) {
  load();
  snapshot = { ...snapshot, ...patch };
  persist();
  emit();
  if (snapshot.userId) {
    editedSincePull = true;
    schedulePush();
  }
}

/* ---------- sincronización con Supabase ---------- */

let mirror: Remote | null = null; // último estado conocido de la nube
let editedSincePull = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let chain: Promise<void> = Promise.resolve();

function setMeta(patch: Partial<Pick<Snapshot, "sync" | "email" | "hydrated">>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void flush(), 500);
}

/** Manda ya los cambios pendientes. Se serializa: nunca hay dos pushes a la vez. */
function flush(): Promise<void> {
  clearTimeout(pushTimer);
  chain = chain.then(runSync);
  return chain;
}

const SYNC_TIMEOUT_MS = 15000;
const withTimeout = <T,>(p: Promise<T>, what: string): Promise<T> =>
  Promise.race([
    p,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what}: sin respuesta de Supabase`)), SYNC_TIMEOUT_MS)),
  ]);

async function runSync() {
  const sb = getSupabase();
  const uid = snapshot.userId;
  if (!sb || !uid) return;
  try {
    if (!mirror) await withTimeout(pullAndApply(sb, uid), "pull");
    if (!mirror || snapshot.userId !== uid) return;
    const target = remoteOf(dataOf(snapshot));
    await withTimeout(pushRemote(sb, uid, mirror, target), "push");
    if (snapshot.userId === uid) {
      mirror = target;
      if (snapshot.sync !== "idle") setMeta({ sync: "idle" });
    }
  } catch (err) {
    console.error("[shelf] sync:", err);
    if (snapshot.userId === uid) setMeta({ sync: "error" });
  }
}

async function pullAndApply(sb: SupabaseClient, uid: string) {
  editedSincePull = false;
  const remote = await pullRemote(sb, uid);
  if (snapshot.userId !== uid) return;
  mirror = remote;
  if (editedSincePull) return; // hubo ediciones mientras bajaba: lo local se sube encima
  snapshot = {
    ...snapshot,
    ...normalize({
      ...DEFAULT_STATE,
      ...remote,
      // Sin la columna en la base (SQL sin actualizar) se conserva lo de este dispositivo.
      dailyPageGoal: remote.dailyPageGoal ?? snapshot.dailyPageGoal,
      initialBooks: snapshot.initialBooks,
      // Un perfil recién creado no pisa el idioma que ya elegiste.
      lang: remote.onboardingCompleted ? remote.lang : snapshot.lang,
    }),
    sync: "idle",
  };
  persist();
  emit();
}

function applyUser(user: { id: string; email?: string | null } | null) {
  const uid = user?.id ?? null;
  if (uid === snapshot.userId && snapshot.hydrated) {
    if (uid && snapshot.email !== (user?.email ?? null)) setMeta({ email: user?.email ?? null });
    return;
  }
  clearTimeout(pushTimer);
  mirror = null;
  editedSincePull = false;

  if (!uid) {
    // Sin sesión: vuelve la biblioteca anónima de este dispositivo.
    snapshot = {
      ...normalize({ ...DEFAULT_STATE, ...(readKey(KEY) ?? {}) }),
      hydrated: true,
      userId: null,
      email: null,
      sync: "idle",
    };
    emit();
    return;
  }

  const cached = readKey(cacheKey(uid));
  snapshot = {
    ...normalize({ ...DEFAULT_STATE, ...(cached ?? { lang: snapshot.lang }) }),
    hydrated: Boolean(cached), // sin caché, esperamos la primera bajada para no mostrar la landing
    userId: uid,
    email: user?.email ?? null,
    sync: "idle",
  };
  emit();
  // Pase lo que pase (error, tabla faltante, red lenta) la UI se destraba.
  const unlock = (sync?: SyncStatus) => {
    if (!snapshot.hydrated && snapshot.userId === uid) {
      if (sync) console.error("[shelf] la nube tardó más de 5 s: se usa la caché local");
      setMeta({ hydrated: true, ...(sync ? { sync } : {}) });
    }
  };
  if (!snapshot.hydrated) setTimeout(() => unlock("error"), 5000);
  void flush()
    .catch((err) => console.error("[shelf] sync:", err))
    .finally(() => unlock());
}

function initAuth() {
  const sb = getSupabase();
  if (!sb) return;
  // Dispara INITIAL_SESSION al suscribirse; se difiere para no llamar a Supabase dentro del callback.
  sb.auth.onAuthStateChange((_event, session) => {
    setTimeout(() => applyUser(session?.user ?? null), 0);
  });
  // Si el cliente de auth nunca avisa, tampoco nos quedamos esperando.
  setTimeout(() => {
    if (!snapshot.hydrated && !snapshot.userId) setMeta({ hydrated: true });
  }, 5000);
  window.addEventListener("online", () => {
    if (snapshot.userId) void flush();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  load();
  return snapshot;
}

export function useShelf(): Snapshot {
  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}

/** Edita la entrada de un libro; si no existe, la crea como pendiente. */
function editEntry(book: Book, fn: (e: LibraryEntry) => LibraryEntry) {
  load();
  const prev = snapshot.library[book.id];
  const entry: LibraryEntry = prev ?? { book, status: "want", favorite: false, addedAt: Date.now() };
  update({ library: { ...snapshot.library, [book.id]: fn(entry) } });
}

/* ---------- importación de datos locales ---------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Las tablas usan uuid; ids viejos con otro formato se regeneran. */
const asUuid = (id: string) => (UUID.test(id) ? id : crypto.randomUUID());

/** Datos anónimos de este dispositivo (la clave `shelf:v1`), solo si hay sesión. */
function readImportable(): ShelfState | null {
  if (typeof window === "undefined" || !snapshot.userId) return null;
  const raw = readKey(KEY);
  return raw ? normalize({ ...DEFAULT_STATE, ...raw }) : null;
}

export type ImportSummary = { books: number; quotes: number; notes: number; lists: number; sessions: number };

/** Qué hay en localStorage que todavía no está en la cuenta. null = nada para importar. */
export function localImportSummary(): ImportSummary | null {
  load();
  const local = readImportable();
  if (!local) return null;
  const s: ImportSummary = { books: 0, quotes: 0, notes: 0, lists: 0, sessions: 0 };
  const haveS = new Set(snapshot.sessions.map((x) => x.id));
  s.sessions = local.sessions.filter((x) => !haveS.has(x.id)).length;
  for (const e of Object.values(local.library)) {
    const cur = snapshot.library[e.book.id];
    if (!cur) s.books += 1;
    const qIds = new Set((cur?.quotes ?? []).map((q) => q.id));
    const nIds = new Set((cur?.journalNotes ?? []).map((n) => n.id));
    s.quotes += (e.quotes ?? []).filter((q) => !qIds.has(q.id)).length;
    s.notes += (e.journalNotes ?? []).filter((n) => !nIds.has(n.id)).length;
  }
  const have = new Map(snapshot.lists.map((l) => [l.id, new Set(l.bookIds)]));
  for (const l of local.lists) {
    const cur = have.get(l.id);
    if (!cur || l.bookIds.some((b) => !cur.has(b) && (snapshot.library[b] || local.library[b]))) s.lists += 1;
  }
  return s.books + s.quotes + s.notes + s.lists + s.sessions > 0 ? s : null;
}

/* ---------- acciones ---------- */

export const actions = {
  setName: (name: string) => update({ name: clip(name, LIMITS.name) }),
  setLang: (lang: Lang) => update({ lang }),
  setYearlyGoal: (yearlyGoal: number) =>
    update({ yearlyGoal: validGoal(yearlyGoal) }),
  setDailyPageGoal: (dailyPageGoal: number) => update({ dailyPageGoal: validDailyGoal(dailyPageGoal) }),
  setInitialBooks: (initialBooks: Book[]) => update({ initialBooks }),

  completeOnboarding: () => {
    load();
    const library = { ...snapshot.library };
    for (const book of snapshot.initialBooks) {
      if (!library[book.id]) {
        library[book.id] = { book, status: "want", favorite: false, addedAt: Date.now() };
      }
    }
    update({ library, onboardingCompleted: true });
  },

  /** Suma un libro nuevo. Si ese id ya existe no hace nada y devuelve false. */
  addBook: (book: Book, status: ReadStatus = "want"): boolean => {
    load();
    if (snapshot.library[book.id]) return false;
    update({
      library: {
        ...snapshot.library,
        [book.id]: {
          book: safeBook(book),
          status,
          favorite: false,
          addedAt: Date.now(),
          finishedAt: status === "read" ? Date.now() : undefined,
        },
      },
    });
    return true;
  },

  /** Borra todo y vuelve al estado inicial (para probar el flujo). */
  resetOnboarding: () => update({ ...DEFAULT_STATE, lang: snapshot.lang }),

  setStatus: (book: Book, status: ReadStatus) => {
    load();
    const prev = snapshot.library[book.id];
    const read = status === "read";
    update({
      library: {
        ...snapshot.library,
        [book.id]: {
          ...prev, // conserva puntaje, reseña, citas, apuntes y progreso
          book: prev?.book ?? safeBook(book),
          favorite: prev?.favorite ?? false,
          addedAt: prev?.addedAt ?? Date.now(),
          status,
          finishedAt: read ? (prev?.status === "read" ? prev.finishedAt : Date.now()) : undefined,
          exactDate: read ? prev?.exactDate : undefined,
          // Si lo empezaste a leer, ya no está en la lista de compras.
          ownership: status !== "want" && prev?.ownership === "wish" ? undefined : prev?.ownership,
        },
      },
    });
  },

  /** A la lista de compras. Si ya estaba en la estantería, conserva su estado y todo lo anotado. */
  addWish: (book: Book) => {
    editEntry(safeBook(book), (e) => ({ ...e, ownership: "wish", lentBy: undefined }));
  },

  setOwnership: (book: Book, ownership: Ownership, lentBy?: string) => {
    editEntry(book, (e) => ({
      ...e,
      ownership: ownership === "own" ? undefined : ownership,
      lentBy: ownership === "borrowed" ? clip(lentBy ?? e.lentBy ?? "", LIMITS.lentBy) || undefined : undefined, // "" lo borra
    }));
  },

  /** Fecha de lectura: `null` = no la recuerdo (cuenta en el total, no en calendario ni racha). */
  setFinishedDate: (id: string, ms: number | null) => {
    load();
    const e = snapshot.library[id];
    if (!e || e.status !== "read") return;
    update({
      library: {
        ...snapshot.library,
        [id]: ms === null ? { ...e, exactDate: false } : { ...e, finishedAt: ms, exactDate: undefined },
      },
    });
  },

  setSynopsisEs: (id: string, text: string | undefined) => {
    load();
    const e = snapshot.library[id];
    if (!e || e.synopsisEs === text) return;
    update({ library: { ...snapshot.library, [id]: { ...e, synopsisEs: text && clip(text, LIMITS.synopsis) } } });
  },

  setHideSynopsis: (hideSynopsis: boolean) => update({ hideSynopsis }),

  /** Corrige título, páginas o tapa de TU edición (no toca el catálogo compartido). */
  editBook: (book: Book, patch: { title?: string; pages?: number; coverUrl?: string }) => {
    editEntry(book, (e) => {
      const custom = { ...e.book.custom };
      const next = { ...e.book };
      const title = patch.title && clip(patch.title.trim(), LIMITS.title);
      const pages = validPages(patch.pages);
      const coverUrl = safeCoverUrl(patch.coverUrl);
      if (title && title !== next.title) next.title = custom.title = title;
      if (pages && pages !== next.pages) next.pages = custom.pages = pages;
      if (coverUrl && coverUrl !== next.coverUrl) next.coverUrl = custom.coverUrl = coverUrl;
      next.custom = Object.keys(custom).length ? custom : undefined;
      const currentPage = e.currentPage && next.pages ? Math.min(e.currentPage, next.pages) : e.currentPage;
      return { ...e, book: next, currentPage };
    });
  },

  /** 0 borra la puntuación. Si el libro no está en la estantería, lo suma como leído. */
  setRating: (book: Book, rating: number) => {
    load();
    const prev = snapshot.library[book.id];
    const entry = prev ?? {
      book,
      status: "read" as ReadStatus,
      favorite: false,
      addedAt: Date.now(),
      finishedAt: Date.now(),
    };
    update({
      library: { ...snapshot.library, [book.id]: { ...entry, rating: validRating(rating) } },
    });
  },

  /** Reseña final; si el libro no está, lo suma como pendiente. Pisa la `note` vieja. */
  setReview: (book: Book, review: string, hasSpoilers?: boolean) => {
    load();
    if (!snapshot.library[book.id] && !review.trim()) return;
    editEntry(book, (e) => ({
      ...e,
      review: clip(review, LIMITS.review),
      note: undefined,
      ...(hasSpoilers === undefined ? {} : { hasSpoilers: hasSpoilers || undefined }),
    }));
  },

  /**
   * Guarda la página actual. Si avanzó, registra la diferencia como sesión de hoy.
   * `total` completa las páginas del libro cuando no se conocían.
   */
  setProgress: (book: Book, page: number, total?: number, from?: number) => {
    load();
    const prev = snapshot.library[book.id];
    const base: LibraryEntry = prev ?? { book, status: "reading", favorite: false, addedAt: Date.now() };
    total = validPages(total);
    const pages = total ?? base.book.pages;
    let target = Math.max(0, Math.floor(page) || 0);
    target = Math.min(target, pages ?? LIMITS.pages);
    // `from` = por dónde venía: esas páginas no cuentan como leídas hoy.
    const before = Math.max(base.currentPage ?? 0, Math.min(from ?? 0, target));
    const entry: LibraryEntry = {
      ...base,
      // Las páginas que escribís son las de TU edición.
      book: total && total !== base.book.pages ? { ...base.book, pages: total, custom: { ...base.book.custom, pages: total } } : base.book,
      currentPage: target,
    };
    const sessions =
      target > before
        ? [
            ...snapshot.sessions,
            { id: crypto.randomUUID(), bookId: book.id, date: dayKey(), pagesRead: target - before, endPage: target, createdAt: Date.now() },
          ]
        : snapshot.sessions;
    update({ library: { ...snapshot.library, [book.id]: entry }, sessions });
  },

  addQuote: (book: Book, text: string, page?: number) => {
    const clean = clip(text.trim(), LIMITS.quote);
    if (!clean) return;
    editEntry(book, (e) => ({
      ...e,
      quotes: [...(e.quotes ?? []), { id: crypto.randomUUID(), text: clean, page: validPages(page), createdAt: Date.now() }],
    }));
  },

  removeQuote: (book: Book, id: string) =>
    editEntry(book, (e) => ({ ...e, quotes: (e.quotes ?? []).filter((q) => q.id !== id) })),

  addJournalNote: (book: Book, text: string, hasSpoilers?: boolean) => {
    const clean = clip(text.trim(), LIMITS.note);
    if (!clean) return;
    editEntry(book, (e) => ({
      ...e,
      journalNotes: [
        ...(e.journalNotes ?? []),
        { id: crypto.randomUUID(), text: clean, createdAt: Date.now(), ...(hasSpoilers ? { hasSpoilers: true } : {}) },
      ],
    }));
  },

  removeJournalNote: (book: Book, id: string) =>
    editEntry(book, (e) => ({ ...e, journalNotes: (e.journalNotes ?? []).filter((n) => n.id !== id) })),

  /** Guarda la nota; si el libro no está, lo suma como pendiente. */
  setNote: (book: Book, note: string) => {
    load();
    const prev = snapshot.library[book.id];
    if (!prev && !note.trim()) return;
    const entry = prev ?? { book, status: "want" as ReadStatus, favorite: false, addedAt: Date.now() };
    update({ library: { ...snapshot.library, [book.id]: { ...entry, note: clip(note, LIMITS.review) } } });
  },

  /** Actualiza los datos del libro guardado (título, páginas, portada…) sin tocar su estado. */
  updateBook: (id: string, patch: Partial<Book>) => {
    load();
    const entry = snapshot.library[id];
    if (!entry) return;
    const book = safeBook({ ...entry.book, ...patch, ...entry.book.custom }); // las correcciones del usuario ganan
    if (book.customSynopsis) book.customSynopsis = clip(book.customSynopsis, LIMITS.synopsis);
    update({ library: { ...snapshot.library, [id]: { ...entry, book } } });
  },

  /** Asegura que el libro esté en la estantería (como pendiente) antes de listarlo. */
  ensure: (book: Book) => {
    actions.addBook(book, "want");
  },

  remove: (id: string) => {
    load();
    const { [id]: _removed, ...rest } = snapshot.library;
    void _removed;
    update({
      library: rest,
      lists: snapshot.lists.map((l) => ({ ...l, bookIds: l.bookIds.filter((b) => b !== id) })),
      sessions: snapshot.sessions.filter((s) => s.bookId !== id),
    });
  },

  toggleFavorite: (id: string) => {
    load();
    const entry = snapshot.library[id];
    if (!entry) return;
    const favCount = Object.values(snapshot.library).filter((e) => e.favorite).length;
    if (!entry.favorite && favCount >= 4) return; // top 4
    update({ library: { ...snapshot.library, [id]: { ...entry, favorite: !entry.favorite } } });
  },

  createList: (name: string): string | null => {
    load();
    const clean = clip(name.trim(), LIMITS.listName);
    if (!clean) return null;
    const id = crypto.randomUUID();
    update({ lists: [...snapshot.lists, { id, name: clean, bookIds: [] }] });
    return id;
  },

  deleteList: (id: string) => {
    load();
    update({ lists: snapshot.lists.filter((l) => l.id !== id) });
  },

  toggleInList: (listId: string, bookId: string) => {
    load();
    update({
      lists: snapshot.lists.map((l) =>
        l.id !== listId
          ? l
          : {
              ...l,
              bookIds: l.bookIds.includes(bookId)
                ? l.bookIds.filter((b) => b !== bookId)
                : [...l.bookIds, bookId],
            },
      ),
    });
  },

  /** Sube ya los cambios pendientes (sin sesión no hace nada). */
  flush: (): Promise<void> => flush(),

  /** Lee la sesión actual y la aplica ya. Llamar tras un login/registro, antes de navegar. */
  refreshSession: async () => {
    load();
    const { data } = (await getSupabase()?.auth.getSession()) ?? { data: { session: null } };
    applyUser(data.session?.user ?? null);
  },

  /** Cierra la sesión y vuelve a la biblioteca anónima del dispositivo. */
  signOut: async () => {
    load();
    const uid = snapshot.userId;
    if (uid) await flush(); // que no se pierda nada antes de irnos
    await getSupabase()?.auth.signOut();
    if (uid) {
      try {
        window.localStorage.removeItem(cacheKey(uid)); // no dejamos la caché en un dispositivo compartido
      } catch {
        /* sin acceso a storage */
      }
    }
    applyUser(null);
  },

  /**
   * Suma a la nube lo que había en este dispositivo antes de iniciar sesión.
   * Solo agrega: no pisa libros, citas ni listas que ya existen.
   */
  importLocal: async (): Promise<boolean> => {
    load();
    const local = readImportable();
    if (!snapshot.userId || !local) return false;
    const library = { ...snapshot.library };
    for (const e of Object.values(local.library ?? {})) {
      if (!e?.book?.id) continue;
      const cur = library[e.book.id];
      if (!cur) {
        library[e.book.id] = {
          ...e,
          quotes: (e.quotes ?? []).map((q) => ({ ...q, id: asUuid(q.id) })),
          journalNotes: (e.journalNotes ?? []).map((n) => ({ ...n, id: asUuid(n.id) })),
        };
        continue;
      }
      const qIds = new Set((cur.quotes ?? []).map((q) => q.id));
      const nIds = new Set((cur.journalNotes ?? []).map((n) => n.id));
      const quotes = (e.quotes ?? []).filter((q) => !qIds.has(q.id)).map((q) => ({ ...q, id: asUuid(q.id) }));
      const notes = (e.journalNotes ?? []).filter((n) => !nIds.has(n.id)).map((n) => ({ ...n, id: asUuid(n.id) }));
      if (quotes.length || notes.length) {
        library[e.book.id] = {
          ...cur,
          quotes: [...(cur.quotes ?? []), ...quotes],
          journalNotes: [...(cur.journalNotes ?? []), ...notes],
        };
      }
    }
    const lists = snapshot.lists.map((l) => ({ ...l }));
    for (const l of local.lists ?? []) {
      const ids = (l.bookIds ?? []).filter((id) => library[id]);
      const cur = lists.find((x) => x.id === l.id);
      if (cur) cur.bookIds = [...new Set([...cur.bookIds, ...ids])];
      else lists.push({ id: asUuid(l.id), name: l.name, bookIds: ids });
    }
    const haveS = new Set(snapshot.sessions.map((s) => s.id));
    const sessions = [
      ...snapshot.sessions,
      ...(local.sessions ?? []).filter((s) => !haveS.has(s.id) && library[s.bookId]).map((s) => ({ ...s, id: asUuid(s.id) })),
    ];
    update({
      library,
      lists,
      sessions,
      name: snapshot.name || local.name || "",
      yearlyGoal: snapshot.name ? snapshot.yearlyGoal : (local.yearlyGoal ?? snapshot.yearlyGoal),
    });
    await flush();
    if (snapshot.sync !== "idle") return false;
    try {
      window.localStorage.removeItem(KEY); // ya está en la nube
    } catch {
      /* sin acceso a storage */
    }
    return true;
  },
};
