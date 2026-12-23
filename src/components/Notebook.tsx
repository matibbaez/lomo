"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { NotebookPen, Plus, Share2, X } from "lucide-react";
import SharePanel from "@/components/SharePanel";
import Spoiler, { SpoilerToggle } from "@/components/Spoiler";
import { actions } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { renderQuoteCard } from "@/lib/shareCard";
import { pad2 } from "@/lib/stats";
import { LIMITS } from "@/lib/validate";
import { displayTitle, reviewOf, type Book, type JournalNote, type LibraryEntry, type Quote, type ReadStatus } from "@/lib/types";

type Tab = "quotes" | "notes" | "review";
const spring = { type: "spring", stiffness: 340, damping: 34 } as const;

/**
 * Cuaderno de lectura: citas, apuntes y reseña. Cerrado muestra un resumen vivo;
 * abierto es una hoja única (sin modales anidados: compartir cierra la hoja y la reabre al volver).
 */
export default function Notebook({ book, entry, status }: { book: Book; entry?: LibraryEntry; status?: ReadStatus }) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [tab, setTab] = useState<Tab>("quotes");
  const [sharing, setSharing] = useState<Quote | null>(null);
  useEffect(() => setMounted(true), []);

  const quotes = entry?.quotes ?? [];
  const notes = entry?.journalNotes ?? [];
  const review = reviewOf(entry);
  const hasReview = review.trim().length > 0;
  const lastQuote = quotes.length ? quotes.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)) : undefined;
  const empty = quotes.length === 0 && notes.length === 0 && !hasReview;
  const featured = status === "read" && hasReview;

  const closeSheet = useCallback(() => setOpen(false), []);
  const closeShare = useCallback(() => {
    setSharing(null);
    setOpen(true);
  }, []);
  const startShare = (q: Quote) => {
    setOpen(false);
    setSharing(q);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeSheet();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, closeSheet]);

  return (
    <div className="mt-10">
      {empty ? (
        <button
          onClick={() => setOpen(true)}
          className="group flex w-full items-center gap-4 border-y border-line py-4 text-left transition-[border-color,transform] hover:border-white/25 active:scale-[0.99]"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-muted transition-colors group-hover:border-accent group-hover:text-accent">
            <Plus strokeWidth={1.5} className="h-4 w-4" />
          </span>
          <span>
            <span className="block font-serif text-lg leading-tight">{t("nb_title")}</span>
            <span className="mt-0.5 block text-sm text-muted">{status === "want" || !status ? t("nb_add") : t("nb_open_sub")}</span>
          </span>
        </button>
      ) : (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="eyebrow mr-2">{t("nb_title")}</p>
            {quotes.length > 0 && <span className="tag">{t(quotes.length === 1 ? "nb_quotes_one" : "nb_quotes_many", { n: pad2(quotes.length) })}</span>}
            {notes.length > 0 && <span className="tag">{t(notes.length === 1 ? "nb_notes_one" : "nb_notes_many", { n: pad2(notes.length) })}</span>}
          </div>

          {lastQuote && (
            <blockquote className="mt-4 border-l border-accent/50 pl-5">
              <p className="line-clamp-4 font-serif text-lg italic leading-relaxed text-fg/90">{lastQuote.text}</p>
              {lastQuote.page && <p className="mt-1.5 text-xs tabular-nums text-muted">{t("nb_page", { n: lastQuote.page })}</p>}
            </blockquote>
          )}

          {hasReview && (
            <div className={lastQuote ? "mt-6" : "mt-4"}>
              {featured && <p className="eyebrow mb-2 text-fg/70">{t("nb_review_label")}</p>}
              <Spoiler active={!!entry?.hasSpoilers}>
                <p
                  className={`whitespace-pre-line font-serif leading-relaxed ${
                    featured ? "line-clamp-[10] text-xl text-fg" : "line-clamp-4 text-base text-muted"
                  }`}
                >
                  {review}
                </p>
              </Spoiler>
            </div>
          )}

          <button
            onClick={() => setOpen(true)}
            className="mt-5 inline-flex items-center gap-2 text-sm text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
          >
            <NotebookPen strokeWidth={1.5} className="h-4 w-4" />
            {t("nb_edit")}
          </button>
        </div>
      )}

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={t("nb_title")}>
                <motion.button
                  aria-label={t("close")}
                  onClick={closeSheet}
                  className="absolute inset-0 h-full w-full cursor-default bg-black/60"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                />
                <motion.div
                  className="absolute inset-x-0 bottom-0 top-10 flex flex-col border-t border-white/[0.07] bg-[#151413] md:inset-y-0 md:left-auto md:right-0 md:w-[min(40rem,100%)] md:border-l md:border-t-0"
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={spring}
                >
                  <div className="flex items-start justify-between gap-6 px-6 pb-4 pt-6 md:px-10 md:pt-9">
                    <div className="min-w-0">
                      <p className="eyebrow">{t("nb_title")}</p>
                      <h2 className="mt-2 font-serif text-3xl leading-[1.08] tracking-[-0.02em] md:text-4xl">{displayTitle(book)}</h2>
                      <p className="mt-1.5 text-sm text-muted">{book.author}</p>
                    </div>
                    <button
                      onClick={closeSheet}
                      aria-label={t("close")}
                      className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
                    >
                      <X strokeWidth={1.5} className="h-5 w-5" />
                    </button>
                  </div>

                  <LayoutGroup id="nb-tabs">
                    <div role="tablist" className="flex gap-7 border-b border-line px-6 md:px-10">
                      {(
                        [
                          ["quotes", t("nb_tab_quotes"), quotes.length],
                          ["notes", t("nb_tab_notes"), notes.length],
                          ["review", t("nb_tab_review"), 0],
                        ] as const
                      ).map(([key, label, n]) => (
                        <button
                          key={key}
                          role="tab"
                          aria-selected={tab === key}
                          onClick={() => setTab(key)}
                          className={`relative -mb-px pb-3 text-sm transition-colors active:scale-[0.98] ${tab === key ? "text-fg" : "text-muted hover:text-fg"}`}
                        >
                          {label}
                          {n > 0 && <span className={`ml-1.5 tabular-nums ${tab === key ? "text-accent" : "text-muted/70"}`}>{n}</span>}
                          {tab === key && (
                            <motion.span
                              layoutId="nb-tab"
                              transition={{ type: "spring", stiffness: 380, damping: 34 }}
                              className="absolute inset-x-0 -bottom-px h-px bg-accent"
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </LayoutGroup>

                  <div className="flex min-h-0 flex-1 flex-col">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={tab}
                        className="flex min-h-0 flex-1 flex-col"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
                        transition={{ duration: 0.18 }}
                      >
                        {tab === "quotes" && <QuotesTab book={book} quotes={quotes} onShare={startShare} />}
                        {tab === "notes" && <NotesTab book={book} notes={notes} lang={lang} />}
                        {tab === "review" && <ReviewTab book={book} initial={review} spoilers={!!entry?.hasSpoilers} />}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      <SharePanel
        open={!!sharing}
        onClose={closeShare}
        title={t("nb_share_quote")}
        filename={t("nb_quote_file")}
        build={() =>
          renderQuoteCard({
            quote: sharing?.text ?? "",
            page: sharing?.page,
            title: displayTitle(book),
            author: book.author,
            eyebrow: t("nb_quote_eyebrow"),
            pageLabel: lang === "es" ? "p." : "p.",
          })
        }
      />
    </div>
  );
}

const fieldCls =
  "bare-input w-full resize-none border-0 border-b border-white/15 bg-transparent py-2 font-serif text-lg leading-relaxed placeholder:text-muted/40 transition-colors focus:border-fg/60";

function QuotesTab({ book, quotes, onShare }: { book: Book; quotes: Quote[]; onShare: (q: Quote) => void }) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [page, setPage] = useState("");
  const list = [...quotes].sort((a, b) => b.createdAt - a.createdAt);

  const save = () => {
    if (!text.trim()) return;
    actions.addQuote(book, text, parseInt(page, 10) || undefined);
    setText("");
    setPage("");
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 md:px-10">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        maxLength={LIMITS.quote}
        placeholder={t("nb_quote_ph")}
        aria-label={t("nb_quote_ph")}
        className={`${fieldCls} italic`}
      />
      <div className="mt-3 flex items-center gap-4">
        <input
          value={page}
          onChange={(e) => setPage(e.target.value.replace(/\D/g, "").slice(0, 5))}
          inputMode="numeric"
          placeholder={t("nb_page_ph")}
          aria-label={t("nb_page_ph")}
          className="bare-input w-16 border-0 border-b border-white/15 bg-transparent py-1.5 text-sm tabular-nums placeholder:text-muted/40 focus:border-fg/60"
        />
        <button
          onClick={save}
          disabled={!text.trim()}
          className="ml-auto h-10 rounded-[4px] bg-accent px-5 text-sm font-medium text-bg transition-[filter,transform,opacity] hover:brightness-110 active:scale-[0.98] disabled:opacity-30 disabled:active:scale-100"
        >
          {t("nb_save_quote")}
        </button>
      </div>

      {list.length === 0 ? (
        <p className="mt-10 text-sm text-muted">{t("nb_quotes_empty")}</p>
      ) : (
        <ul className="mt-9 space-y-8">
          <AnimatePresence initial={false}>
            {list.map((q) => (
              <motion.li
                key={q.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
              >
                <blockquote className="border-l border-accent/50 pl-5">
                  <p className="whitespace-pre-line font-serif text-xl italic leading-relaxed text-fg/95">{q.text}</p>
                  <div className="mt-3 flex items-center gap-5 text-xs text-muted">
                    {q.page && <span className="tabular-nums">{t("nb_page", { n: q.page })}</span>}
                    <button
                      onClick={() => onShare(q)}
                      className="ml-auto flex items-center gap-1.5 transition-[color,transform] hover:text-fg active:scale-[0.98]"
                    >
                      <Share2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                      {t("nb_share")}
                    </button>
                    <button onClick={() => actions.removeQuote(book, q.id)} className="transition-[color,transform] hover:text-fg active:scale-[0.98]">
                      {t("nb_delete")}
                    </button>
                  </div>
                </blockquote>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function NotesTab({ book, notes, lang }: { book: Book; notes: JournalNote[]; lang: string }) {
  const { t } = useT();
  const [text, setText] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const list = [...notes].sort((a, b) => b.createdAt - a.createdAt);
  const fmt = (ts: number) =>
    new Date(ts).toLocaleDateString(lang === "es" ? "es-AR" : "en-US", { day: "numeric", month: "short" }).replace(".", "");

  const add = () => {
    if (!text.trim()) return;
    actions.addJournalNote(book, text, spoiler);
    setText("");
    setSpoiler(false);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 md:px-10">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add();
        }}
        rows={2}
        maxLength={LIMITS.note}
        placeholder={t("nb_note_ph")}
        aria-label={t("nb_note_ph")}
        className={fieldCls}
      />
      <div className="mt-3 flex items-center justify-between gap-4">
        <SpoilerToggle on={spoiler} onChange={setSpoiler} />
        <button
          onClick={add}
          disabled={!text.trim()}
          className="h-10 rounded-[4px] border border-white/15 px-5 text-sm text-fg transition-[border-color,transform,opacity] hover:border-white/30 active:scale-[0.98] disabled:opacity-30 disabled:active:scale-100"
        >
          {t("nb_add_note")}
        </button>
      </div>

      {list.length === 0 ? (
        <p className="mt-10 text-sm text-muted">{t("nb_notes_empty")}</p>
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line">
          <AnimatePresence initial={false}>
            {list.map((n) => (
              <motion.li
                key={n.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-x-4 py-4"
              >
                <span className="pt-1 text-xs uppercase tracking-[0.12em] tabular-nums text-muted">{fmt(n.createdAt)}</span>
                <Spoiler active={!!n.hasSpoilers}>
                  <p className="whitespace-pre-line leading-relaxed text-fg/90">{n.text}</p>
                </Spoiler>
                <button
                  onClick={() => actions.removeJournalNote(book, n.id)}
                  aria-label={t("nb_delete")}
                  className="self-start p-1 text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
                >
                  <X strokeWidth={1.5} className="h-4 w-4" />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}

function ReviewTab({ book, initial, spoilers }: { book: Book; initial: string; spoilers: boolean }) {
  const { t } = useT();
  const [text, setText] = useState(initial);
  const [flag, setFlag] = useState(spoilers);
  const flagRef = useRef(flag);
  flagRef.current = flag;
  const [saved, setSaved] = useState(false);
  const lastSaved = useRef(initial);
  const area = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef(text);
  textRef.current = text;

  // Autoguardado con debounce.
  useEffect(() => {
    if (text === lastSaved.current) return;
    const timer = setTimeout(() => {
      actions.setReview(book, text, flagRef.current);
      lastSaved.current = text;
      setSaved(true);
    }, 600);
    return () => clearTimeout(timer);
  }, [text, book]);

  // Al salir de la pestaña o cerrar la hoja se guarda lo pendiente.
  useEffect(
    () => () => {
      if (textRef.current !== lastSaved.current) actions.setReview(book, textRef.current, flagRef.current);
    },
    [book],
  );

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 1800);
    return () => clearTimeout(timer);
  }, [saved]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const el = area.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, []);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <>
      <textarea
        ref={area}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={LIMITS.review}
        placeholder={t("nb_review_ph")}
        aria-label={t("nb_tab_review")}
        className="bare-input mx-6 mt-5 min-h-0 flex-1 resize-none border-0 bg-transparent font-serif text-xl leading-[1.7] placeholder:text-muted/40 md:mx-10"
      />
      <div className="flex items-center justify-between px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 text-xs text-muted md:px-10">
        <SpoilerToggle
          on={flag}
          onChange={(v) => {
            setFlag(v);
            actions.setReview(book, textRef.current, v);
            lastSaved.current = textRef.current;
          }}
        />
        <span className="tabular-nums">{t(words === 1 ? "nb_word" : "nb_words", { n: words })}</span>
        <span className={`transition-opacity duration-300 ${saved ? "opacity-100" : "opacity-0"}`}>{t("b_saved")}</span>
      </div>
    </>
  );
}
