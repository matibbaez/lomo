import { cleanTitle, type Book, type Lang } from "./types";

/* ---------- Red: timeout + reintentos ---------- */

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

/**
 * fetch con timeout propio y reintentos con espera creciente para errores de red,
 * 429 y 5xx. Si el `signal` del llamador aborta, corta de inmediato.
 */
async function fetchRetry(url: string, signal?: AbortSignal, opts: { timeout?: number; retries?: number } = {}) {
  const { timeout = 12000, retries = 2 } = opts;
  let lastErr: unknown = new Error("fetch");
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    signal?.addEventListener("abort", onAbort);
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok || (res.status < 500 && res.status !== 429)) return res;
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      if (signal?.aborted) throw e; // lo canceló el usuario, no es un fallo
      lastErr = e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
    if (attempt < retries) await sleep(600 * (attempt + 1), signal);
  }
  throw lastErr;
}

/* ---------- Open Library ---------- */

type OLDoc = {
  key: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  isbn?: string[];
  number_of_pages_median?: number;
};

const OL_FIELDS = "key,title,author_name,first_publish_year,cover_i,isbn,number_of_pages_median";

function mapDoc(d: OLDoc): Book | null {
  if (!d.title) return null;
  return {
    id: d.key,
    title: cleanTitle(d.title),
    author: d.author_name?.[0] ?? "Autor desconocido",
    year: d.first_publish_year,
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
    isbn: d.isbn?.[0],
    pages: d.number_of_pages_median,
  };
}

async function olSearch(query: string, limit: number, signal?: AbortSignal): Promise<Book[]> {
  const make = (q: string) =>
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${OL_FIELDS}`;
  let res = await fetchRetry(make(query), signal, { timeout: 12000, retries: 2 });
  // 422: consultas muy cortas o de puras stopwords ("it"). Se reintenta acotando al título.
  if (res.status === 422) res = await fetchRetry(make(`title:"${query.replace(/"/g, "")}"`), signal, { timeout: 12000, retries: 2 });
  if (!res.ok) throw new Error("Open Library no respondió");
  const data = (await res.json()) as { docs: OLDoc[] };
  const seen = new Set<string>();
  return data.docs
    .map(mapDoc)
    .filter((b): b is Book => b !== null)
    .filter((b) => !seen.has(b.id) && !!seen.add(b.id)); // Open Library repite works
}

/* ---------- Google Books ---------- */

type GVolume = {
  id: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
};

const GB = "https://www.googleapis.com/books/v1/volumes";
const GB_KEY = process.env.NEXT_PUBLIC_GOOGLE_BOOKS_API_KEY;

/** GET a Google Books con la key opcional (evita los 429 de la cuota anónima). */
async function gbJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  const full = GB_KEY ? `${url}${url.includes("?") ? "&" : "?"}key=${GB_KEY}` : url;
  // Sin reintentos: ante un 429 o un corte se cae enseguida al siguiente servicio.
  try {
    const res = await fetchRetry(full, signal, { timeout: 7000, retries: 0 });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (e) {
    if ((e as Error).name === "AbortError" && signal?.aborted) throw e;
    return null;
  }
}

/** true si el texto usa solo alfabeto latino (más números y signos). */
export const isLatin = (s: string) => /^[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]+$/u.test(s);

const httpsThumb = (link?: string) => link?.replace("http://", "https://").replace("&edge=curl", "");
const stripHtml = (s?: string) =>
  s
    ?.replace(/<br\s*\/?>|<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim() || undefined;

function mapVolume(v: GVolume): Book | null {
  const i = v.volumeInfo;
  if (!i?.title) return null;
  const isbn13 = i.industryIdentifiers?.find((x) => x.type === "ISBN_13")?.identifier;
  return {
    id: `g:${v.id}`,
    title: cleanTitle(i.title),
    author: i.authors?.[0] ?? "Autor desconocido",
    year: parseInt(i.publishedDate ?? "", 10) || undefined,
    coverUrl: httpsThumb(i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail),
    isbn: isbn13,
    pages: i.pageCount || undefined,
    description: stripHtml(i.description),
  };
}

async function gbSearch(query: string, lang: Lang, limit: number, signal?: AbortSignal): Promise<Book[]> {
  const url = `${GB}?q=${encodeURIComponent(query)}&langRestrict=${lang}&printType=books&maxResults=${Math.min(limit, 40)}`;
  const data = await gbJson<{ items?: GVolume[] }>(url, signal);
  if (!data) throw new Error("Google Books no respondió");
  const seen = new Set<string>();
  const out: Book[] = [];
  for (const v of data.items ?? []) {
    const b = mapVolume(v);
    if (!b) continue;
    const key = `${b.title.toLowerCase()}|${b.author.toLowerCase()}`;
    if (seen.has(key)) continue; // ediciones repetidas
    seen.add(key);
    out.push(b);
  }
  return out;
}

const coverCache = new Map<string, Promise<string | undefined>>();

/** Portada de respaldo desde Google Books (con caché, para no repetir consultas). */
export function googleCover(title: string, author?: string): Promise<string | undefined> {
  const key = `${title}|${author ?? ""}`;
  let p = coverCache.get(key);
  if (!p) {
    p = (async () => {
      try {
        const q = `intitle:${title}${author && author !== "Autor desconocido" ? `+inauthor:${author}` : ""}`;
        const url = `${GB}?q=${encodeURIComponent(q).replace(/%2B/g, "+")}&maxResults=3&fields=items(volumeInfo/imageLinks)`;
        const data = await gbJson<{ items?: { volumeInfo?: { imageLinks?: { thumbnail?: string; smallThumbnail?: string } } }[] }>(url);
        for (const it of data?.items ?? []) {
          const l = it.volumeInfo?.imageLinks;
          const link = httpsThumb(l?.thumbnail ?? l?.smallThumbnail);
          if (link) return link;
        }
      } catch {
        /* sin red o cuota agotada */
      }
      return undefined;
    })();
    coverCache.set(key, p);
  }
  return p;
}

/** Completa portadas faltantes con Google Books, sin bloquear el render inicial. */
export async function fillMissingCovers(
  books: Book[],
  onUpdate: (id: string, coverUrl: string) => void,
  signal?: AbortSignal,
) {
  const missing = books.filter((b) => !b.coverUrl).slice(0, 10);
  await Promise.all(
    missing.map(async (b) => {
      const url = await googleCover(b.title, b.author);
      if (url && !signal?.aborted) onUpdate(b.id, url);
    }),
  );
}

/* ---------- API pública ---------- */

/* ---------- Títulos en alfabeto latino ---------- */

const LANG_KEY: Record<Lang, string> = { es: "/languages/spa", en: "/languages/eng" };

/**
 * Si el título viene en cirílico, japonés, árabe, etc., busca uno latino:
 * ediciones del work (preferí el idioma activo) → Google Books → texto buscado.
 */
export async function latinTitle(book: Book, lang: Lang, hint?: string, signal?: AbortSignal): Promise<string> {
  if (isLatin(book.title)) return book.title;

  if (book.id.startsWith("/works/")) {
    try {
      const res = await fetch(`https://openlibrary.org${book.id}/editions.json?limit=50`, { signal });
      if (res.ok) {
        const entries = ((await res.json()).entries ?? []) as { title?: string; languages?: { key: string }[] }[];
        const latin = entries.filter((e) => e.title && isLatin(e.title));
        const best = latin.find((e) => e.languages?.some((l) => l.key === LANG_KEY[lang])) ?? latin[0];
        if (best?.title) return cleanTitle(best.title);
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
    }
  }

  try {
    const q = book.isbn ? `isbn:${book.isbn}` : `inauthor:${book.author}${hint ? `+intitle:${hint}` : ""}`;
    const data = await gbJson<{ items?: GVolume[] }>(
      `${GB}?q=${encodeURIComponent(q).replace(/%2B/g, "+")}&langRestrict=${lang}&maxResults=5`,
      signal,
    );
    const hit = data?.items?.map(mapVolume).find((b) => b && isLatin(b.title));
    if (hit) return hit.title;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
  }

  if (hint && isLatin(hint)) return cleanTitle(hint.replace(/\b\w/g, (c) => c.toUpperCase()));
  return book.title;
}

async function fixTitles(books: Book[], lang: Lang, hint?: string, signal?: AbortSignal): Promise<Book[]> {
  return Promise.all(
    books.map(async (b) => (isLatin(b.title) ? b : { ...b, title: await latinTitle(b, lang, hint, signal) })),
  );
}

/* ---------- Un resultado por obra ---------- */

const UNKNOWN_AUTHOR = "Autor desconocido";
const EDITION_NOISE =
  /\b(bilingual|bilingue|spanish|english|espanol|ingles|annotated|anotado|unabridged|abridged|illustrated|ilustrado|complete|completo|edition|edicion|ed|vol|volume|volumen|classics?|clasicos?)\b/g;
const LEADING_ARTICLE = /^(el|la|los|las|un|una|the|a|an)\s+/;
const JUNK_TITLE = /bilingual|summary|study guide|sparknotes|workbook/i;

const stripAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Clave de obra: sin tildes, puntuación, ediciones ni artículo inicial. */
function workKey(title: string): string {
  // "Título - Estuche", "Título – bilingual edition": lo que va después del guion es de la edición.
  const t = stripAccents(cleanTitle(title).split(/\s[-–—]\s/)[0].toLowerCase())
    .replace(EDITION_NOISE, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(LEADING_ARTICLE, "");
  return t || stripAccents(title.toLowerCase()).trim();
}

const authorTokens = (a: string) =>
  stripAccents(a.toLowerCase())
    .split(/[^\p{L}]+/u)
    .filter((t) => t.length >= 3);

/** ¿Comparten una palabra larga (6+ letras) en la clave? Sirve para títulos traducidos. */
function sharesDistinctiveWord(a: string, b: string): boolean {
  const wa = new Set(a.split(" ").filter((w) => w.length >= 6));
  return b.split(" ").some((w) => w.length >= 6 && wa.has(w));
}

/**
 * ¿Pueden ser el mismo autor? Si alguno es desconocido o no latino, sí (no hay forma de compararlos).
 * Entre autores latinos se pide un apellido/nombre parecido ("Dostoievski" ~ "Dostoevsky").
 */
function sameAuthor(a: string, b: string): boolean {
  if (a === UNKNOWN_AUTHOR || b === UNKNOWN_AUTHOR || !isLatin(a) || !isLatin(b)) return true;
  const ta = authorTokens(a);
  const tb = authorTokens(b);
  return ta.some((x) => tb.some((y) => x === y || (x.length >= 4 && y.length >= 4 && x.slice(0, 4) === y.slice(0, 4))));
}

const hasKnownLatinAuthor = (b: Book) => b.author !== UNKNOWN_AUTHOR && isLatin(b.author);

function scoreBook(b: Book): number {
  let n = 0;
  if (b.coverUrl) n += 10;
  if (hasKnownLatinAuthor(b)) n += 5;
  if (isLatin(b.title)) n += 4;
  if (b.description) n += 3;
  if (b.pages && b.year && b.year > 1400 && b.year <= new Date().getFullYear() + 1) n += 2;
  if (JUNK_TITLE.test(b.title)) n -= 10;
  return n;
}

/**
 * Colapsa ediciones repetidas en un único resultado por obra: agrupa por título normalizado
 * (y autor compatible), elige la mejor versión por puntaje y le hereda un autor en alfabeto latino.
 */
export function dedupeSearchResults(books: Book[]): Book[] {
  type Group = { key: string; items: Book[] };
  const groups: Group[] = [];
  const hasLatin = (g: Group) => g.items.some(hasKnownLatinAuthor);

  // 1) Libros con autor latino conocido: misma clave de título y autor parecido.
  for (const b of books.filter(hasKnownLatinAuthor)) {
    const key = workKey(b.title);
    const g = groups.find((x) => x.key === key && x.items.some((o) => sameAuthor(o.author, b.author)));
    if (g) g.items.push(b);
    else groups.push({ key, items: [b] });
  }

  // 2) Autor cirílico/árabe/desconocido: no se puede comparar, se suma a la misma obra.
  //    Primero por título igual; si no, por una palabra distintiva ("The Brothers Karamazov" ~ "Los hermanos Karamazov").
  for (const b of books.filter((x) => !hasKnownLatinAuthor(x))) {
    const key = workKey(b.title);
    const g =
      groups.find((x) => x.key === key && hasLatin(x)) ??
      groups.find((x) => x.key === key) ??
      groups.find((x) => hasLatin(x) && sharesDistinctiveWord(x.key, key)) ??
      groups.find((x) => sharesDistinctiveWord(x.key, key));
    if (g) g.items.push(b);
    else groups.push({ key, items: [b] });
  }

  // Se respeta el orden de relevancia del servicio: cada grupo aparece donde apareció su primer libro.
  const order = new Map(books.map((b, i) => [b.id, i]));
  groups.sort((x, y) => Math.min(...x.items.map((b) => order.get(b.id)!)) - Math.min(...y.items.map((b) => order.get(b.id)!)));

  return groups.map(({ items }) => {
    const best = items.reduce((acc, cur) => (scoreBook(cur) > scoreBook(acc) ? cur : acc), items[0]);
    if (hasKnownLatinAuthor(best)) return best;
    const latin = items.find(hasKnownLatinAuthor);
    return latin ? { ...best, author: latin.author } : best;
  });
}

/* ---------- API pública ---------- */

/** Google Books primero (títulos y sinopsis en el idioma activo); Open Library de respaldo. */
export async function searchBooks(query: string, lang: Lang, signal?: AbortSignal, limit = 24): Promise<Book[]> {
  return dedupeSearchResults(await searchRaw(query, lang, signal, limit));
}

async function searchRaw(query: string, lang: Lang, signal: AbortSignal | undefined, limit: number): Promise<Book[]> {
  const q = query.trim();
  try {
    const results = await gbSearch(q, lang, limit, signal);
    if (results.length) return fixTitles(results, lang, q, signal);
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
  }
  try {
    return await fixTitles(await olSearch(q, limit, signal), lang, q, signal);
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    // Último recurso: Google Books sin filtro de idioma (cubre búsquedas como "it").
    const url = `${GB}?q=${encodeURIComponent(q)}&printType=books&maxResults=${Math.min(limit, 40)}`;
    const data = await gbJson<{ items?: GVolume[] }>(url, signal);
    if (!data) throw e;
    const out = (data.items ?? []).map(mapVolume).filter((b): b is Book => b !== null);
    return fixTitles(out, lang, q, signal);
  }
}

/** Busca por ISBN en Open Library y, si no está, en Google Books. */
export async function findByIsbn(isbn: string, signal?: AbortSignal): Promise<Book | null> {
  const clean = isbn.replace(/[^0-9Xx]/g, "");
  try {
    const [first] = await olSearch(`isbn:${clean}`, 1, signal);
    if (first) {
      const book = { ...first, isbn: clean };
      if (!book.coverUrl) book.coverUrl = `https://covers.openlibrary.org/b/isbn/${clean}-M.jpg?default=false`;
      return book;
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
  }
  try {
    const data = await gbJson<{ items?: GVolume[] }>(`${GB}?q=isbn:${clean}&maxResults=1`, signal);
    const v = data?.items?.[0];
    const b = v ? mapVolume(v) : null;
    return b ? { ...b, id: `isbn:${clean}`, isbn: clean } : null;
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    return null;
  }
}

/** Resuelve un libro a partir del slug de la URL (/libro/[id]). */
export async function getBookBySlug(slug: string, lang: Lang, signal?: AbortSignal): Promise<Book | null> {
  if (slug.startsWith("isbn:")) return findByIsbn(slug.slice(5), signal);
  if (slug.startsWith("g:")) {
    const v = await gbJson<GVolume>(`${GB}/${slug.slice(2)}`, signal);
    return v ? mapVolume(v) : null;
  }
  const [book] = await olSearch(`key:/works/${slug}`, 1, signal);
  if (!book) return null;
  return { ...book, title: await latinTitle(book, lang, undefined, signal) };
}

/** Saca URLs, créditos y restos de markdown antes de mostrar o traducir. */
export function cleanSynopsis(text: string): string {
  return text
    .replace(/\r/g, "")
    .split(/\n-{5,}/)[0]
    .replace(/^\s*\[\d+\]:.*$/gm, "") // referencias [1]: http://…
    .replace(/\(\s*\[(?:source|fuente)[^\]]*\](?:\[\d+\]|\([^)]*\))?\s*\)/gi, "")
    .replace(/[(\[]\s*(?:\[\s*)?(?:source|fuente|from)\b[^\n]*?(?:\)|\](?!\s*[(\[])|$)/gim, "")
    .replace(/^\s*(?:—|-|–)?\s*(?:source|fuente|sinopsis de|texto de contraportada de)\s*:.*$/gim, "")
    .replace(/\b(?:source|fuente)\s*:\s*\S*(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\[([^\]]+)\]\((?:https?:)?[^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\[\d+\]/g, "$1")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\*\*?|__/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Tapas alternativas para elegir a mano (ediciones de Open Library y Google Books). */
export async function coverOptions(book: Book, signal?: AbortSignal): Promise<string[]> {
  const fromOl = async () => {
    if (!book.id.startsWith("/works/")) return [];
    try {
      const res = await fetch(`https://openlibrary.org${book.id}/editions.json?limit=50`, { signal });
      if (!res.ok) return [];
      const entries = ((await res.json()).entries ?? []) as { covers?: number[]; languages?: { key: string }[] }[];
      const spa = (e: (typeof entries)[number]) => (e.languages?.some((l) => l.key === "/languages/spa") ? 0 : 1);
      return entries
        .sort((a, b) => spa(a) - spa(b))
        .flatMap((e) => (e.covers?.[0] && e.covers[0] > 0 ? [`https://covers.openlibrary.org/b/id/${e.covers[0]}-M.jpg`] : []));
    } catch {
      return [];
    }
  };
  const fromGoogle = async () => {
    const q = encodeURIComponent(`intitle:${book.title}+inauthor:${book.author}`).replace(/%2B/g, "+");
    const data = await gbJson<{ items?: { volumeInfo?: { imageLinks?: { thumbnail?: string } } }[] }>(
      `${GB}?q=${q}&maxResults=12&fields=items(volumeInfo/imageLinks)`,
      signal,
    ).catch(() => null);
    return (data?.items ?? []).map((i) => httpsThumb(i.volumeInfo?.imageLinks?.thumbnail)).filter((u): u is string => !!u);
  };
  const [ol, gb] = await Promise.all([fromOl(), fromGoogle()]);
  return [...new Set([...ol.slice(0, 12), ...gb])].slice(0, 18);
}

export type Description = { text: string; /** true si ya está en el idioma activo */ native: boolean };

/**
 * Sinopsis en el idioma activo. Orden: volumen propio de Google → Google por ISBN y por
 * título (langRestrict) → Open Library → la guardada. Si solo hay una en otro idioma
 * se devuelve con native=false (la UI ofrece traducirla).
 */
export async function getDescription(book: Book, lang: Lang, signal?: AbortSignal): Promise<Description | undefined> {
  const d = await rawDescription(book, lang, signal);
  const text = d && cleanSynopsis(d.text);
  return d && text ? { ...d, text } : undefined;
}

async function rawDescription(book: Book, lang: Lang, signal?: AbortSignal): Promise<Description | undefined> {
  let fallback: string | undefined;

  if (book.id.startsWith("g:")) {
    const v = await gbJson<GVolume & { volumeInfo?: { language?: string } }>(`${GB}/${book.id.slice(2)}`, signal).catch(() => null);
    const d = stripHtml(v?.volumeInfo?.description);
    if (d) {
      if (v?.volumeInfo?.language === lang) return { text: d, native: true };
      fallback = d;
    }
  }

  // Primero por ISBN (misma edición); si no hay en ese idioma, por título y autor.
  const queries = [
    ...(book.isbn ? [`isbn:${book.isbn}`] : []),
    `intitle:${book.title}+inauthor:${book.author}`,
  ];
  for (const q of queries) {
    try {
      const url = `${GB}?q=${encodeURIComponent(q).replace(/%2B/g, "+")}&langRestrict=${lang}&maxResults=3&fields=items(volumeInfo/description)`;
      const data = await gbJson<{ items?: { volumeInfo?: { description?: string } }[] }>(url, signal);
      const d = stripHtml(data?.items?.find((i) => i.volumeInfo?.description)?.volumeInfo?.description);
      if (d) return { text: d, native: true };
    } catch (e) {
      if ((e as Error).name === "AbortError") return undefined;
    }
  }

  if (book.id.startsWith("/works/")) {
    try {
      const res = await fetch(`https://openlibrary.org${book.id}.json`, { signal });
      if (res.ok) {
        const d = (await res.json()).description;
        const text: string | undefined = typeof d === "string" ? d : d?.value;
        const clean = text?.split(/\r?\n-{5,}/)[0].trim();
        if (clean) return { text: clean, native: lang === "en" };
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return undefined;
    }
  }

  const text = fallback ?? book.description;
  return text ? { text, native: false } : undefined;
}

/* ---------- Traducción on-demand (MyMemory, gratis, sin key) ---------- */

const MAX_TRANSLATE_CHARS = 2400; // cuota diaria chica: limitamos lo que traducimos
const CHUNK = 450; // MyMemory acepta ~500 bytes por consulta

/** Traduce al español. Lanza error si la API falla o se agotó la cuota. */
export async function translateToSpanish(text: string, signal?: AbortSignal): Promise<string> {
  const sentences = cleanSynopsis(text).slice(0, MAX_TRANSLATE_CHARS).split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (cur && cur.length + s.length + 1 > CHUNK) {
      chunks.push(cur);
      cur = "";
    }
    cur = cur ? `${cur} ${s}` : s;
    while (cur.length > CHUNK) {
      chunks.push(cur.slice(0, CHUNK));
      cur = cur.slice(CHUNK);
    }
  }
  if (cur) chunks.push(cur);

  const out: string[] = [];
  for (const c of chunks) {
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(c)}&langpair=en|es`,
      { signal },
    );
    const data = res.ok ? await res.json() : null;
    const t: string | undefined = data?.responseData?.translatedText;
    if (!t || data.responseStatus !== 200 || /MYMEMORY WARNING/i.test(t)) throw new Error("translate");
    out.push(t);
  }
  return out.join(" ");
}
