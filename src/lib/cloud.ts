import type { SupabaseClient } from "@supabase/supabase-js";
import { LIMITS, clip, clipOpt, safeCoverUrl, validDailyGoal, validGoal, validPages, validRating } from "./validate";
import type { Book, BookList, JournalNote, LibraryEntry, Quote, ReadingSession, ReadStatus, ShelfState } from "./types";

/**
 * Traducción entre `ShelfState` (lo que usa la UI) y las tablas de Supabase.
 * Todo corre con la sesión del usuario: las políticas RLS hacen el resto.
 */

/** Lo que vive en la nube (initialBooks es solo del onboarding). */
export type Remote = Omit<ShelfState, "initialBooks" | "dailyPageGoal"> & { dailyPageGoal?: number };

export const remoteOf = (s: ShelfState): Remote => ({
  name: s.name,
  yearlyGoal: s.yearlyGoal,
  dailyPageGoal: s.dailyPageGoal,
  onboardingCompleted: s.onboardingCompleted,
  library: s.library,
  lists: s.lists,
  sessions: s.sessions,
  hideSynopsis: s.hideSynopsis,
  lang: s.lang,
});

const iso = (ms: number) => new Date(ms).toISOString();
const fail = (e: { message: string } | null) => {
  if (e) throw new Error(e.message);
};
const chunk = <T,>(arr: T[], n = 200): T[][] =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/* ───────────── filas ───────────── */

const bookRow = (b: Book) => ({
  id: b.id,
  title: clip(b.title || "Sin título", LIMITS.title),
  author: clip(b.author ?? "", LIMITS.author),
  cover_url: safeCoverUrl(b.coverUrl) ?? null,
  pages: validPages(b.pages) ?? null,
  description: clipOpt(b.description, LIMITS.synopsis) ?? null,
  published_year: Number.isInteger(b.year) ? b.year! : null,
  isbn: clipOpt(b.isbn, LIMITS.isbn) ?? null,
});

/** Posición (1–4) de cada favorito, en el orden de la biblioteca. */
const favoritePositions = (library: Remote["library"]) => {
  const pos = new Map<string, number>();
  Object.values(library)
    .filter((e) => e.favorite)
    .slice(0, 4)
    .forEach((e, i) => pos.set(e.book.id, i + 1));
  return pos;
};

const userBookRow = (e: LibraryEntry, position: number | undefined) => ({
  book_id: e.book.id,
  status: e.status,
  rating: validRating(e.rating) ?? null,
  review: clipOpt(e.review, LIMITS.review) ?? null,
  note: clipOpt(e.note, LIMITS.review) ?? null,
  custom_synopsis: clipOpt(e.book.customSynopsis, LIMITS.synopsis) ?? null,
  favorite_position: position ?? null,
  current_page: e.currentPage == null ? null : (validPages(e.currentPage) ?? 0),
  has_spoilers: e.hasSpoilers ?? false,
  finished_exact: e.exactDate !== false,
  ownership: e.ownership ?? "own",
  lent_by: clipOpt(e.lentBy, LIMITS.lentBy) ?? null,
  synopsis_es: clipOpt(e.synopsisEs, LIMITS.synopsis) ?? null,
  custom_title: clipOpt(e.book.custom?.title, LIMITS.title) ?? null,
  custom_pages: validPages(e.book.custom?.pages) ?? null,
  custom_cover_url: safeCoverUrl(e.book.custom?.coverUrl) ?? null,
  added_at: iso(e.addedAt),
  finished_at: e.finishedAt ? iso(e.finishedAt) : null,
});

/* ───────────── pull ───────────── */

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function pullRemote(sb: SupabaseClient, uid: string): Promise<Remote> {
  const [profile, userBooks, quotes, notes, lists, sessionRows] = await Promise.all([
    sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
    sb.from("user_books").select("*, books(*)").eq("user_id", uid).order("added_at").limit(5000),
    sb.from("book_quotes").select("*").eq("user_id", uid).order("created_at").limit(5000),
    sb.from("book_journal_notes").select("*").eq("user_id", uid).order("created_at").limit(5000),
    sb.from("lists").select("*, list_items(book_id, position)").eq("user_id", uid).order("created_at"),
    sb.from("reading_sessions").select("*").eq("user_id", uid).order("date").limit(10000),
  ]);
  for (const r of [profile, userBooks, quotes, notes, lists]) fail(r.error);
  // Las sesiones son opcionales: si falta la tabla (SQL sin actualizar) no se bloquea el resto.
  if (sessionRows.error) console.error("[shelf] reading_sessions:", sessionRows.error.message);

  const rows = ((userBooks.data ?? []) as any[]).sort(
    (a, b) => (a.favorite_position ?? 99) - (b.favorite_position ?? 99),
  );
  const library: Remote["library"] = {};
  for (const r of rows) {
    const b = r.books;
    if (!b) continue;
    const book: Book = {
      id: b.id,
      title: b.title,
      author: b.author ?? "",
      coverUrl: safeCoverUrl(b.cover_url),
      pages: b.pages ?? undefined,
      description: b.description ?? undefined,
      year: b.published_year ?? undefined,
      isbn: b.isbn ?? undefined,
      customSynopsis: r.custom_synopsis ?? undefined,
    };
    const custom = {
      ...(r.custom_title ? { title: r.custom_title as string } : {}),
      ...(r.custom_pages ? { pages: r.custom_pages as number } : {}),
      ...(safeCoverUrl(r.custom_cover_url) ? { coverUrl: safeCoverUrl(r.custom_cover_url) } : {}),
    };
    if (Object.keys(custom).length) Object.assign(book, custom, { custom });
    library[book.id] = {
      book,
      status: r.status as ReadStatus,
      favorite: r.favorite_position != null,
      addedAt: Date.parse(r.added_at),
      finishedAt: r.finished_at ? Date.parse(r.finished_at) : undefined,
      rating: r.rating != null ? Number(r.rating) : undefined,
      review: r.review ?? undefined,
      note: r.note ?? undefined,
      hasSpoilers: r.has_spoilers ? true : undefined,
      currentPage: r.current_page ?? undefined,
      exactDate: r.finished_exact === false ? false : undefined,
      ownership: r.ownership && r.ownership !== "own" ? r.ownership : undefined,
      lentBy: r.lent_by ?? undefined,
      synopsisEs: r.synopsis_es ?? undefined,
    };
  }
  for (const q of (quotes.data ?? []) as any[]) {
    const e = library[q.book_id];
    if (!e) continue;
    const quote: Quote = { id: q.id, text: q.text, page: q.page ?? undefined, createdAt: Date.parse(q.created_at) };
    (e.quotes ??= []).push(quote);
  }
  for (const n of (notes.data ?? []) as any[]) {
    const e = library[n.book_id];
    if (!e) continue;
    const note: JournalNote = {
      id: n.id,
      text: n.text,
      createdAt: Date.parse(n.created_at),
      ...(n.has_spoilers ? { hasSpoilers: true } : {}),
    };
    (e.journalNotes ??= []).push(note);
  }

  const bookLists: BookList[] = ((lists.data ?? []) as any[]).map((l) => ({
    id: l.id,
    name: l.name,
    bookIds: [...(l.list_items ?? [])].sort((a: any, b: any) => a.position - b.position).map((i: any) => i.book_id),
  }));

  const p = profile.data as any;
  return {
    name: p?.name ?? "",
    yearlyGoal: p?.yearly_goal ?? 24,
    dailyPageGoal: p?.daily_page_goal ?? undefined,
    onboardingCompleted: Boolean(p?.onboarding_completed),
    lang: p?.locale === "en" ? "en" : "es",
    hideSynopsis: Boolean(p?.hide_synopsis),
    library,
    lists: bookLists,
    sessions: ((sessionRows.error ? [] : (sessionRows.data ?? [])) as any[])
      .filter((r) => library[r.book_id])
      .map(
        (r): ReadingSession => ({
          id: r.id,
          bookId: r.book_id,
          date: String(r.date).slice(0, 10),
          pagesRead: r.pages_read ?? 0,
          endPage: r.end_page ?? undefined,
          createdAt: Date.parse(r.created_at),
        }),
      ),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ───────────── push (solo la diferencia) ───────────── */

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export async function pushRemote(sb: SupabaseClient, uid: string, prev: Remote, next: Remote): Promise<void> {
  const now = new Date().toISOString();

  // 1) Perfil
  if (
    prev.name !== next.name ||
    prev.yearlyGoal !== next.yearlyGoal ||
    prev.lang !== next.lang ||
    prev.hideSynopsis !== next.hideSynopsis ||
    prev.onboardingCompleted !== next.onboardingCompleted
  ) {
    const { error } = await sb.from("profiles").upsert({
      id: uid,
      name: clip(next.name, LIMITS.name),
      yearly_goal: validGoal(next.yearlyGoal),
      locale: next.lang,
      onboarding_completed: next.onboardingCompleted,
      hide_synopsis: next.hideSynopsis,
      updated_at: now,
    });
    fail(error);
  }

  // Meta diaria: aparte, para que una base sin la columna nueva no frene el resto de la sincronización.
  if ((prev.dailyPageGoal ?? 0) !== (next.dailyPageGoal ?? 0)) {
    const { error } = await sb.from("profiles").update({ daily_page_goal: validDailyGoal(next.dailyPageGoal) }).eq("id", uid);
    if (error && !["PGRST204", "42703"].includes(error.code)) fail(error);
    if (error) console.error("[shelf] daily_page_goal: falta correr supabase/schema.sql");
  }

  const prevPos = favoritePositions(prev.library);
  const nextPos = favoritePositions(next.library);
  const nextEntries = Object.values(next.library);
  const removed = Object.keys(prev.library).filter((id) => !next.library[id]);

  // 2) Catálogo de libros: alta de nuevos (sin pisar los existentes) y edición de los propios
  const newBooks = nextEntries.filter((e) => !prev.library[e.book.id]).map((e) => bookRow(e.book));
  for (const part of chunk(newBooks)) {
    const { error } = await sb.from("books").upsert(part, { onConflict: "id", ignoreDuplicates: true });
    fail(error);
  }
  for (const e of nextEntries) {
    const before = prev.library[e.book.id];
    if (!before || same(bookRow(before.book), bookRow(e.book))) continue;
    const { id, ...patch } = bookRow(e.book);
    // Lo corregido a mano vive en user_books: no se escribe en el catálogo compartido.
    if (e.book.custom?.title) delete (patch as Partial<typeof patch>).title;
    if (e.book.custom?.pages) delete (patch as Partial<typeof patch>).pages;
    if (e.book.custom?.coverUrl) delete (patch as Partial<typeof patch>).cover_url;
    const { error } = await sb.from("books").update(patch).eq("id", id); // RLS: solo si la creaste vos
    fail(error);
  }

  // 3) user_books
  const changed = nextEntries
    .filter((e) => {
      const before = prev.library[e.book.id];
      return !before || !same(userBookRow(before, prevPos.get(e.book.id)), userBookRow(e, nextPos.get(e.book.id)));
    })
    .map((e) => ({ user_id: uid, ...userBookRow(e, nextPos.get(e.book.id)), updated_at: now }));
  for (const part of chunk(changed)) {
    const { error } = await sb.from("user_books").upsert(part, { onConflict: "user_id,book_id" });
    fail(error);
  }

  // 4) Citas y apuntes: por id
  const diffItems = <T extends { id: string }>(pick: (e: LibraryEntry) => T[] | undefined) => {
    const add: { bookId: string; item: T }[] = [];
    const del: string[] = [];
    for (const e of nextEntries) {
      const before = new Map((pick(prev.library[e.book.id] ?? ({} as LibraryEntry)) ?? []).map((x) => [x.id, x]));
      const now = new Map((pick(e) ?? []).map((x) => [x.id, x]));
      for (const [id, item] of now) if (!before.has(id)) add.push({ bookId: e.book.id, item });
      for (const id of before.keys()) if (!now.has(id)) del.push(id);
    }
    for (const id of removed) for (const x of pick(prev.library[id]) ?? []) del.push(x.id);
    return { add, del };
  };

  const q = diffItems((e) => e.quotes);
  const n = diffItems((e) => e.journalNotes);

  if (q.del.length) fail((await sb.from("book_quotes").delete().eq("user_id", uid).in("id", q.del)).error);
  if (n.del.length) fail((await sb.from("book_journal_notes").delete().eq("user_id", uid).in("id", n.del)).error);
  for (const part of chunk(q.add)) {
    const rows = part.map(({ bookId, item }) => ({
      id: item.id,
      user_id: uid,
      book_id: bookId,
      text: clip(item.text, LIMITS.quote),
      page: validPages(item.page) ?? null,
      created_at: iso(item.createdAt),
    }));
    fail((await sb.from("book_quotes").upsert(rows, { onConflict: "id", ignoreDuplicates: true })).error);
  }
  for (const part of chunk(n.add)) {
    const rows = part.map(({ bookId, item }) => ({
      id: item.id,
      user_id: uid,
      book_id: bookId,
      text: clip(item.text, LIMITS.note),
      has_spoilers: Boolean((item as unknown as JournalNote).hasSpoilers),
      created_at: iso(item.createdAt),
    }));
    fail((await sb.from("book_journal_notes").upsert(rows, { onConflict: "id", ignoreDuplicates: true })).error);
  }

  // 4b) Sesiones de lectura: por id
  const prevS = new Set(prev.sessions.map((s) => s.id));
  const nextS = new Set(next.sessions.map((s) => s.id));
  const goneS = prev.sessions.filter((s) => !nextS.has(s.id)).map((s) => s.id);
  if (goneS.length) fail((await sb.from("reading_sessions").delete().eq("user_id", uid).in("id", goneS)).error);
  const newS = next.sessions
    .filter((s) => !prevS.has(s.id))
    .map((s) => ({
      id: s.id,
      user_id: uid,
      book_id: s.bookId,
      date: s.date,
      pages_read: Math.min(LIMITS.pages, Math.max(0, Math.floor(s.pagesRead) || 0)),
      end_page: validPages(s.endPage) ?? null,
      created_at: iso(s.createdAt),
    }));
  for (const part of chunk(newS)) {
    fail((await sb.from("reading_sessions").upsert(part, { onConflict: "id", ignoreDuplicates: true })).error);
  }

  // 5) Libros sacados de la estantería
  for (const part of chunk(removed)) {
    fail((await sb.from("user_books").delete().eq("user_id", uid).in("book_id", part)).error);
  }

  // 6) Listas
  const nextListIds = new Set(next.lists.map((l) => l.id));
  const prevLists = new Map(prev.lists.map((l) => [l.id, l]));
  const goneLists = prev.lists.filter((l) => !nextListIds.has(l.id)).map((l) => l.id);
  if (goneLists.length) fail((await sb.from("lists").delete().eq("user_id", uid).in("id", goneLists)).error);

  for (const l of next.lists) {
    const before = prevLists.get(l.id);
    if (!before || before.name !== l.name) {
      fail((await sb.from("lists").upsert({ id: l.id, user_id: uid, name: clip(l.name, LIMITS.listName) }, { onConflict: "id" })).error);
    }
    const had = new Set(before?.bookIds ?? []);
    const has = new Set(l.bookIds);
    const add = l.bookIds.filter((b) => !had.has(b)).map((b) => ({ list_id: l.id, book_id: b, position: l.bookIds.indexOf(b) }));
    const del = [...had].filter((b) => !has.has(b));
    if (del.length) fail((await sb.from("list_items").delete().eq("list_id", l.id).in("book_id", del)).error);
    if (add.length) fail((await sb.from("list_items").upsert(add, { onConflict: "list_id,book_id" })).error);
  }
}
