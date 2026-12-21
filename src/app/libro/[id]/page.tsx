"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Check, ListPlus, Plus, RefreshCw, Share2, Star } from "lucide-react";
import Notebook from "@/components/Notebook";
import Progress from "@/components/Progress";
import SharePanel from "@/components/SharePanel";
import Spinner from "@/components/Spinner";
import { renderBookCard } from "@/lib/shareCard";
import Collapse, { EASE } from "@/components/Collapse";
import Cover from "@/components/Cover";
import {
  getBookBySlug,
  getDescription,
  isLatin,
  translateToSpanish,
  type Description,
} from "@/lib/books";
import { actions, useShelf } from "@/lib/store";
import { bookSlug, reviewOf, type Book, type ReadStatus } from "@/lib/types";
import { useT, type Key } from "@/lib/i18n";

const STATUSES: { key: ReadStatus; label: Key }[] = [
  { key: "want", label: "st_want" },
  { key: "reading", label: "st_reading" },
  { key: "read", label: "st_read" },
];

const trKey = (id: string) => `shelf:tr:${id}`;
const COLLAPSED_PX = 156; // 6 líneas de leading-relaxed

export default function BookPage() {
  const params = useParams<{ id: string }>();
  const slug = decodeURIComponent(params.id);
  const router = useRouter();
  const { library, lists } = useShelf();
  const { t, lang } = useT();

  const entry = Object.values(library).find((e) => bookSlug(e.book.id) === slug);
  const [fetched, setFetched] = useState<Book | null>(null);
  const [missing, setMissing] = useState(false);
  const [description, setDescription] = useState<Description | undefined>();
  const [translated, setTranslated] = useState<string | null>(null);
  const [trState, setTrState] = useState<"idle" | "loading" | "error">("idle");
  const [refreshing, setRefreshing] = useState(false);
  const [descState, setDescState] = useState<"loading" | "done">("loading");
  const [descNonce, setDescNonce] = useState(0);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [sharing, setSharing] = useState(false);
  const closeShare = useCallback(() => setSharing(false), []);

  const book = entry?.book ?? fetched;
  const bookId = book?.id;
  const title = book?.title;

  useEffect(() => {
    if (entry) return;
    const ctrl = new AbortController();
    getBookBySlug(slug, lang, ctrl.signal)
      .then((b) => (b ? setFetched(b) : setMissing(true)))
      .catch((e) => e.name !== "AbortError" && setMissing(true));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, !!entry]);

  // Sinopsis en el idioma activo (+ traducción cacheada si ya existe).
  useEffect(() => {
    if (!book) return;
    const ctrl = new AbortController();
    setTranslated(lang === "es" ? window.localStorage.getItem(trKey(book.id)) : null);
    setTrState("idle");
    setDescState("loading");
    // Tope de 8 s: si los servicios no responden (429, red lenta) no se queda colgado.
    const cap = setTimeout(() => {
      if (ctrl.signal.aborted) return;
      setDescState("done");
      ctrl.abort();
    }, 8000);
    getDescription(book, lang, ctrl.signal).then((d) => {
      clearTimeout(cap);
      if (ctrl.signal.aborted) return;
      setDescription(d);
      setDescState("done");
    });
    return () => {
      clearTimeout(cap);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, title, lang, descNonce]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const fresh = await getBookBySlug(slug, lang);
      if (fresh) {
        if (entry) {
          const old = entry.book;
          actions.updateBook(old.id, {
            title: fresh.title,
            author: fresh.author !== "Autor desconocido" ? fresh.author : old.author,
            year: fresh.year ?? old.year,
            pages: fresh.pages ?? old.pages,
            isbn: fresh.isbn ?? old.isbn,
            coverUrl: old.coverUrl ?? fresh.coverUrl,
            description: undefined,
          });
        } else setFetched(fresh);
        window.localStorage.removeItem(trKey(fresh.id));
        setTranslated(null);
        setDescription(await getDescription(entry?.book ?? fresh, lang));
      }
    } catch {
      /* sin red: dejamos todo como estaba */
    } finally {
      setRefreshing(false);
    }
  }, [slug, lang, entry]);

  // Libros guardados con título no latino (ej. cirílico): se corrigen solos, una vez.
  const autoFixed = useRef(false);
  useEffect(() => {
    if (entry && !autoFixed.current && !isLatin(entry.book.title)) {
      autoFixed.current = true;
      refresh();
    }
  }, [entry, refresh]);

  const translate = async () => {
    if (!description || !book) return;
    setTrState("loading");
    try {
      const text = await translateToSpanish(description.text);
      window.localStorage.setItem(trKey(book.id), text);
      setTranslated(text);
      setTrState("idle");
    } catch {
      setTrState("error");
    }
  };

  if (!book) {
    if (!missing) {
      return (
        <div aria-busy aria-label={t("loading")} className="mt-14 grid gap-10 md:grid-cols-[260px_minmax(0,1fr)] md:gap-14">
          <div className="mx-auto w-44 md:w-full">
            <div className="shimmer flex aspect-[2/3] items-center justify-center rounded-[3px]">
              <Spinner size={22} className="text-muted/70" />
            </div>
          </div>
          <div className="space-y-4">
            <div className="shimmer h-12 w-3/4 rounded-[3px]" />
            <div className="shimmer h-5 w-1/3 rounded-[3px]" />
            <div className="shimmer !mt-10 h-12 rounded-[3px]" />
            <div className="shimmer h-24 rounded-[3px]" />
          </div>
        </div>
      );
    }
    return (
      <div className="py-24 text-center">
        <p className="font-serif text-2xl">{t("b_notfound")}</p>
        <button onClick={() => router.back()} className="mt-4 text-sm text-muted underline underline-offset-4 hover:text-fg">
          {t("back")}
        </button>
      </div>
    );
  }

  const cover = book.coverUrl?.replace("-M.jpg", "-L.jpg");
  const showRating = entry?.status === "reading" || entry?.status === "read";
  const synopsis = book.customSynopsis ?? translated ?? description?.text;
  const canTranslate = lang === "es" && !!description && !description.native && !translated && !book.customSynopsis;
  const saveSynopsis = () => {
    const text = draft.trim();
    actions.ensure(book);
    actions.updateBook(book.id, { customSynopsis: text || undefined });
    setWriting(false);
  };

  return (
    <div className="relative">
      {cover && <Ambient key={cover} src={cover} />}

      <div className="relative z-10">
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            aria-label={t("back")}
            className="-ml-2 flex h-10 w-10 items-center justify-center text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
          >
            <ArrowLeft strokeWidth={1.5} className="h-5 w-5" />
          </button>
          <button
            onClick={() => setSharing(true)}
            className="-mr-2 flex h-10 items-center gap-2 px-2 text-sm text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
          >
            <Share2 strokeWidth={1.5} className="h-4 w-4" />
            {t("b_share")}
          </button>
        </div>
        <SharePanel
          open={sharing}
          onClose={closeShare}
          title={t("b_share_title")}
          filename={t("b_file")}
          build={() =>
            renderBookCard({
              title: book.title,
              author: book.author,
              coverUrl: cover,
              rating: entry?.rating,
              note: entry?.hasSpoilers ? "" : reviewOf(entry), // una reseña con spoilers no sale en la tarjeta
              eyebrow: t("b_share_eyebrow"),
            })
          }
        />

        <div className="mt-4 grid gap-10 md:grid-cols-[260px_minmax(0,1fr)] md:gap-14 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="mx-auto w-44 md:sticky md:top-24 md:mx-0 md:w-full md:self-start">
            <Cover src={cover} alt={book.title} title={book.title} author={book.author} depth="deep" />
          </div>

          <div className="min-w-0 max-w-2xl">
            <h1 className="font-serif text-4xl tracking-[-0.02em] leading-[1.08] md:text-5xl">{book.title}</h1>
            <p className="mt-3 text-lg text-muted">{book.author}</p>
            <p className="mt-1 text-sm text-muted">
              {[book.year, book.pages ? t("b_pages", { n: book.pages }) : null].filter(Boolean).join(" · ")}
            </p>

            {/* Estado */}
            <div className="mt-8 grid grid-cols-3 gap-2" role="group" aria-label={t("b_state")}>
              {STATUSES.map((s) => {
                const active = entry?.status === s.key;
                return (
                  <button
                    key={s.key}
                    onClick={() => actions.setStatus(book, s.key)}
                    aria-pressed={active}
                    className={`relative flex h-12 items-center justify-center rounded-[4px] border border-line text-sm transition-[color,border-color,transform] active:scale-[0.98] ${
                      active ? "text-accent" : "text-muted hover:border-white/25 hover:text-fg"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="status-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute -inset-px rounded-[4px] border border-accent bg-accent/10"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      {active && <Check strokeWidth={1.5} className="h-4 w-4" />}
                      {t(s.label)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Progreso: solo mientras lo está leyendo */}
            <Collapse show={entry?.status === "reading"}>
              {entry && <Progress key={book.id} book={book} entry={entry} />}
            </Collapse>

            {/* Puntuación: solo si ya empezó el libro */}
            <Collapse show={showRating}>
              <div className="pt-10">
                <p className="eyebrow">
                  {entry?.status === "read" ? t("b_rating_final") : t("b_rating_so_far")}
                </p>
                <div className="mt-2 flex items-center gap-4">
                  <Stars value={entry?.rating ?? 0} onChange={(v) => actions.setRating(book, v)} />
                  {entry?.rating ? (
                    <motion.span
                      key={entry.rating}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, ease: EASE }}
                      className="font-serif text-2xl tabular-nums"
                    >
                      {String(entry.rating).replace(".", ",")}
                    </motion.span>
                  ) : null}
                </div>
              </div>
            </Collapse>

            {/* Sinopsis */}
            {!synopsis && descState === "loading" && (
              <p className="mt-10 flex items-center gap-2.5 text-sm text-muted">
                <Spinner label={t("loading")} />
                {t("loading")}
              </p>
            )}
            {!synopsis && descState === "done" && !writing && (
              <div className="mt-10">
                <h2 className="eyebrow">{t("b_synopsis")}</h2>
                <p className="mt-3 text-sm text-muted">{t("b_no_synopsis")}</p>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <button
                    onClick={() => setDescNonce((n) => n + 1)}
                    className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg"
                  >
                    {t("retry")}
                  </button>
                  <button
                    onClick={() => {
                      setDraft("");
                      setWriting(true);
                    }}
                    className="text-muted underline decoration-white/25 underline-offset-4 hover:text-fg"
                  >
                    {t("b_write_synopsis")}
                  </button>
                </div>
              </div>
            )}
            {writing && (
              <div className="mt-10">
                <h2 className="eyebrow">{t("b_synopsis")}</h2>
                <textarea
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={5}
                  placeholder={t("b_synopsis_ph")}
                  className="bare-input mt-3 w-full resize-y border-0 border-l border-white/20 bg-transparent py-1 pl-4 leading-relaxed placeholder:text-muted/50"
                />
                <div className="mt-3 flex gap-5 text-sm">
                  <button onClick={saveSynopsis} className="text-accent transition-transform active:scale-[0.98]">
                    {t("b_save")}
                  </button>
                  <button onClick={() => setWriting(false)} className="text-muted hover:text-fg">
                    {t("b_cancel")}
                  </button>
                </div>
              </div>
            )}
            {synopsis && (
              <Synopsis
                key={`synopsis-${bookId}`}
                text={synopsis}
                title={t("b_synopsis")}
                more={t("b_more")}
                less={t("b_less")}
                note={book.customSynopsis ? t("b_own_synopsis") : translated ? t("b_translated") : null}
              />
            )}
            {book.customSynopsis && !writing && (
              <button
                onClick={() => {
                  setDraft(book.customSynopsis ?? "");
                  setWriting(true);
                }}
                className="mt-2 text-sm text-muted underline decoration-white/25 underline-offset-4 hover:text-fg"
              >
                {t("b_edit_synopsis")}
              </button>
            )}
            {canTranslate && (
              <button
                onClick={translate}
                disabled={trState === "loading"}
                className="mt-3 inline-flex items-center gap-2 text-sm text-muted underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg disabled:opacity-60"
              >
                {trState === "loading" && <Spinner size={13} />}
                {trState === "loading" ? t("b_translating") : t("b_translate")}
              </button>
            )}
            {trState === "error" && <p className="mt-2 text-sm text-muted">{t("b_translate_err")}</p>}

            {/* Nota */}
            <Notebook key={`note-${book.id}`} book={book} entry={entry} status={entry?.status} />

            {/* Listas */}
            <ListPicker book={book} lists={lists} />

            <div className="mt-14 flex items-center gap-8 text-sm text-muted">
              <button
                onClick={refresh}
                disabled={refreshing}
                className="flex items-center gap-2 transition-colors hover:text-fg disabled:opacity-60"
              >
                <RefreshCw strokeWidth={1.5} className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? t("b_refreshing") : t("b_refresh")}
              </button>
              {entry && (
                <button
                  onClick={() => {
                    actions.remove(book.id);
                    router.back();
                  }}
                  className="transition-colors hover:text-fg"
                >
                  {t("b_remove")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Fondo ambiental: la portada, muy difuminada ---------- */

function Ambient({ src }: { src: string }) {
  const [ready, setReady] = useState(false);
  const [bad, setBad] = useState(false);
  if (bad) return null;
  // Elipse que se desvanece hacia los costados y hacia abajo: sin bordes visibles.
  const mask = "radial-gradient(ellipse 70% 100% at 50% 0%, black 20%, transparent 100%)";
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -inset-x-6 -top-24 z-0 h-[34rem] overflow-hidden md:-inset-x-8"
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        onLoad={(e) => (e.currentTarget.naturalWidth < 10 ? setBad(true) : setReady(true))}
        onError={() => setBad(true)}
        className={`h-full w-full scale-125 object-cover blur-3xl transition-opacity duration-1000 ${
          ready ? "opacity-20" : "opacity-0"
        }`}
      />
    </div>
  );
}

/* ---------- Sinopsis con "Leer más" animado ---------- */

function Synopsis({
  text,
  title,
  more,
  less,
  note,
}: {
  text: string;
  title: string;
  more: string;
  less: string;
  note: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const [full, setFull] = useState(0);
  const ref = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const measure = () => setFull(ref.current?.scrollHeight ?? 0);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [text]);

  const collapsible = full > COLLAPSED_PX + 8;

  return (
    <div className="mt-10">
      <h2 className="eyebrow">{title}</h2>
      <motion.div
        initial={false}
        animate={{ maxHeight: collapsible && !expanded ? COLLAPSED_PX : full || 9999 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="relative mt-3 overflow-hidden"
      >
        <p ref={ref} className="whitespace-pre-line leading-relaxed text-muted">
          {text}
        </p>
        <motion.div
          aria-hidden
          initial={false}
          animate={{ opacity: collapsible && !expanded ? 1 : 0 }}
          transition={{ duration: 0.3 }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-bg to-transparent"
        />
      </motion.div>
      {collapsible && (
        <button
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          className="mt-2 text-sm text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg"
        >
          {expanded ? less : more}
        </button>
      )}
      {note && <p className="mt-2 text-xs text-muted">{note}</p>}
    </div>
  );
}

/* ---------- Estrellas con medias ---------- */

function Stars({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t } = useT();
  const pick = (v: number) => onChange(v === value ? 0 : v);
  return (
    <div className="flex gap-1" role="group" aria-label={t("b_rating_group")}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.min(1, Math.max(0, value - (i - 1)));
        return (
          <motion.div key={i} whileTap={{ scale: 0.88 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} className="relative h-9 w-9">
            <Star strokeWidth={1.5} className="absolute inset-0 h-full w-full text-white/20" />
            <motion.div
              className="absolute inset-0 overflow-hidden"
              initial={false}
              animate={{ width: `${fill * 100}%` }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
            >
              <Star strokeWidth={1.5} className="h-9 w-9 max-w-none fill-accent text-accent" />
            </motion.div>
            <button
              onClick={() => pick(i - 0.5)}
              aria-label={t("b_stars", { n: String(i - 0.5).replace(".", ",") })}
              className="absolute inset-y-0 left-0 w-1/2"
            />
            <button onClick={() => pick(i)} aria-label={t("b_stars", { n: i })} className="absolute inset-y-0 right-0 w-1/2" />
          </motion.div>
        );
      })}
    </div>
  );
}

/* ---------- Sumar a lista (inline, sin modal) ---------- */

function ListPicker({ book, lists }: { book: Book; lists: { id: string; name: string; bookIds: string[] }[] }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const toggle = (listId: string) => {
    actions.ensure(book);
    actions.toggleInList(listId, book.id);
  };

  return (
    <div className="mt-10">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-[4px] border border-line px-4 text-sm transition-[border-color,transform] hover:border-white/25 active:scale-[0.98]"
      >
        <ListPlus strokeWidth={1.5} className="h-[18px] w-[18px]" />
        {t("b_add_list")}
      </button>

      <Collapse show={open}>
        <div className="max-w-sm pt-4">
          <ul className="divide-y divide-line border-y border-line">
            {lists.map((l) => {
              const on = l.bookIds.includes(book.id);
              return (
                <li key={l.id}>
                  <button
                    onClick={() => toggle(l.id)}
                    aria-pressed={on}
                    className="flex w-full items-center justify-between py-3 text-left transition-colors hover:text-fg"
                  >
                    <span className={on ? "text-fg" : "text-muted"}>{l.name}</span>
                    {on && <Check strokeWidth={1.5} className="h-4 w-4 text-accent" />}
                  </button>
                </li>
              );
            })}
          </ul>
          {lists.length === 0 && <p className="mb-3 text-sm text-muted">{t("b_no_lists")}</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const id = actions.createList(name);
              if (id) toggle(id);
              setName("");
            }}
            className="flex items-center gap-3 border-b border-white/15 focus-within:border-fg/60"
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              aria-label={t("b_new_list")}
              placeholder={t("b_new_list")}
              className="bare-input flex-1 bg-transparent py-3 placeholder:text-muted/50"
            />
            <button
              type="submit"
              disabled={!name.trim()}
              aria-label={t("b_create_list")}
              className="text-muted transition-[color,opacity] hover:text-fg disabled:opacity-30"
            >
              <Plus strokeWidth={1.5} className="h-5 w-5" />
            </button>
          </form>
        </div>
      </Collapse>
    </div>
  );
}
