"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Check, ListPlus, Plus, RefreshCw, Share2, Star } from "lucide-react";
import Notebook from "@/components/Notebook";
import Progress from "@/components/Progress";
import Projection from "@/components/Projection";
import VsAverage from "@/components/VsAverage";
import SharePanel from "@/components/SharePanel";
import Spinner from "@/components/Spinner";
import { renderBookCard } from "@/lib/shareCard";
import Collapse, { EASE } from "@/components/Collapse";
import EditEdition from "@/components/EditEdition";
import FinishedDate from "@/components/FinishedDate";
import OwnershipPicker from "@/components/OwnershipPicker";
import SynopsisSection from "@/components/SynopsisSection";
import Cover from "@/components/Cover";
import { getBookBySlug, isLatin, recallBook } from "@/lib/books";
import { actions, useShelf } from "@/lib/store";
import { displayTitle, bookSlug, reviewOf, type Book, type ReadStatus } from "@/lib/types";
import { useT, type Key } from "@/lib/i18n";

/** Una URL mal escrita ("%") no puede tirar la pantalla abajo. */
function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const STATUSES: { key: ReadStatus; label: Key }[] = [
  { key: "want", label: "st_want" },
  { key: "reading", label: "st_reading" },
  { key: "read", label: "st_read" },
];

export default function BookPage() {
  const params = useParams<{ id: string }>();
  const slug = safeDecode(params.id);
  const router = useRouter();
  const { library, lists } = useShelf();
  const { t, lang } = useT();

  const entry = Object.values(library).find((e) => bookSlug(e.book.id) === slug);
  const [fetched, setFetched] = useState<Book | null>(null);
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [descNonce, setDescNonce] = useState(0);
  const [sharing, setSharing] = useState(false);
  const closeShare = useCallback(() => setSharing(false), []);

  const book = entry?.book ?? fetched;

  useEffect(() => {
    if (entry) return;
    const hit = recallBook(slug);
    if (hit) return setFetched(hit);
    const ctrl = new AbortController();
    getBookBySlug(slug, lang, ctrl.signal)
      .then((b) => (b ? setFetched(b) : setMissing(true)))
      .catch((e) => e.name !== "AbortError" && setMissing(true));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, !!entry, attempt]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const fresh = await getBookBySlug(slug, lang);
      if (fresh) {
        if (entry) {
          const old = entry.book;
          actions.updateBook(old.id, {
            title: fresh.title, // updateBook respeta lo que hayas corregido a mano
            author: fresh.author !== "Autor desconocido" ? fresh.author : old.author,
            year: fresh.year ?? old.year,
            pages: fresh.pages ?? old.pages,
            isbn: fresh.isbn ?? old.isbn,
            coverUrl: old.coverUrl ?? fresh.coverUrl,
            description: undefined,
          });
        } else setFetched(fresh);
        window.localStorage.removeItem(`shelf:tr:${fresh.id}`);
        actions.setSynopsisEs(fresh.id, undefined);
        setDescNonce((n) => n + 1);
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

  if (!book) {
    if (!missing) {
      return (
        <div aria-busy className="mt-14 grid gap-10 md:grid-cols-[260px_minmax(0,1fr)] md:gap-14">
          <div className="mx-auto w-44 md:w-full">
            {/* El mismo loader que "Compartir resumen" */}
            <div className="shimmer flex aspect-[2/3] flex-col items-center justify-center gap-3 rounded-[3px] text-sm text-muted">
              <Spinner size={22} />
              {t("loading")}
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
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{t("conn_error")}</p>
        <div className="mt-5 flex justify-center gap-6 text-sm">
          <button
            onClick={() => {
              setMissing(false);
              setAttempt((n) => n + 1);
            }}
            className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg"
          >
            {t("retry")}
          </button>
          <button onClick={() => router.back()} className="text-muted underline underline-offset-4 hover:text-fg">
            {t("back")}
          </button>
        </div>
      </div>
    );
  }

  const cover = book.coverUrl?.replace("-M.jpg", "-L.jpg");
  const showRating = entry?.status === "reading" || entry?.status === "read";
  return (
    <div className="relative">
      {cover && <Ambient key={cover} src={cover} />}

      <div className="relative z-10">
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            aria-label={t("back")}
            className="-ml-2 flex h-11 w-11 items-center justify-center text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
          >
            <ArrowLeft strokeWidth={1.5} className="h-5 w-5" />
          </button>
          <button
            onClick={() => setSharing(true)}
            className="-mr-2 flex h-11 items-center gap-2 px-2 text-sm text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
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
              title: displayTitle(book),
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
            <Cover src={cover} alt={displayTitle(book)} title={displayTitle(book)} author={book.author} depth="deep" />
          </div>

          <div className="min-w-0 max-w-2xl">
            <h1 className="font-serif text-4xl tracking-[-0.02em] leading-[1.08] md:text-5xl">{displayTitle(book)}</h1>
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

            <OwnershipPicker book={book} entry={entry} />
            {entry?.status === "read" && <FinishedDate entry={entry} />}

            {/* Progreso: solo mientras lo está leyendo */}
            <Collapse show={entry?.status === "reading"}>
              {entry && <Progress key={book.id} book={book} entry={entry} />}
              {entry?.status === "reading" && <Projection entry={entry} />}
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

            {entry?.status === "read" && <VsAverage entry={entry} />}

            <SynopsisSection key={`synopsis-${book.id}-${descNonce}`} book={book} entry={entry} />

            {book.title && <EditEdition key={`edit-${book.id}`} book={book} />}

            {/* Nota */}
            <Notebook key={`note-${book.id}`} book={book} entry={entry} status={entry?.status} />

            {/* Listas */}
            <ListPicker book={book} lists={lists} />

            <div className="mt-11 flex items-center gap-8 text-sm text-muted">
              <button
                onClick={refresh}
                disabled={refreshing}
                className="flex min-h-11 items-center gap-2 transition-[color,transform] hover:text-fg active:scale-[0.98] disabled:opacity-60"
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
                  className="min-h-11 transition-[color,transform] hover:text-fg active:scale-[0.98]"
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
        // Se difumina una miniatura y se agranda: el mismo efecto, mucho menos trabajo para el celular.
        className={`absolute left-1/2 top-1/2 h-1/4 w-1/4 -translate-x-1/2 -translate-y-1/2 scale-[5] object-cover blur-[12px] transition-opacity duration-700 ${
          ready ? "opacity-20" : "opacity-0"
        }`}
      />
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
