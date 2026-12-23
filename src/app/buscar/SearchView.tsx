"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LayoutGroup, motion } from "framer-motion";
import { ScanLine, Search } from "lucide-react";
import Link from "next/link";
import Cover from "@/components/Cover";
import Spinner from "@/components/Spinner";
import Scanner from "./Scanner";
import ShelfButtons from "./ShelfButtons";
import { matchScore, sameWork } from "@/lib/books";
import { LIMITS } from "@/lib/validate";
import { useShelf } from "@/lib/store";
import { useBookSearch } from "@/lib/useBookSearch";
import { useT, type TFn } from "@/lib/i18n";
import { bookHref, displayTitle, type Book, type LibraryEntry } from "@/lib/types";

type Mode = "texto" | "escanear";

export default function SearchView() {
  const params = useSearchParams();
  const { t } = useT();
  const [mode, setMode] = useState<Mode>(params.get("modo") === "escanear" ? "escanear" : "texto");
  const [q, setQ] = useState("");
  const { results, loading, error, searched, retry } = useBookSearch(q);
  const { library } = useShelf();
  // Lo tuyo primero: sale al instante, sin esperar a la red.
  const mine =
    q.trim().length < 2
      ? []
      : Object.values(library)
          .map((e) => ({ book: e.book, score: matchScore({ title: displayTitle(e.book), author: e.book.author }, q) }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 8)
          .map((x) => x.book);
  const others = results.filter((r) => !mine.some((m) => m.id === r.id || sameWork(m, r)));
  const [touch, setTouch] = useState(true);

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  useEffect(() => {
    setMode(params.get("modo") === "escanear" ? "escanear" : "texto");
  }, [params]);

  return (
    <div>
      <h1 className="font-serif text-4xl tracking-[-0.02em] leading-[1.08] md:text-5xl">{t("s_title")}</h1>

      <LayoutGroup id="search-tabs">
      <div className="mt-8 flex gap-6 border-b border-line">
        {(
          [
            ["texto", t("s_text"), Search],
            ["escanear", t("s_scan"), ScanLine],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setMode(key)}
            aria-pressed={mode === key}
            className={`relative -mb-px flex items-center gap-2 pb-3 text-sm transition-colors active:scale-[0.98] ${
              mode === key ? "text-fg" : "text-muted hover:text-fg"
            }`}
          >
            <Icon strokeWidth={1.5} className="h-4 w-4" />
            {label}
            {mode === key && (
              <motion.span
                layoutId="search-tab"
                transition={{ type: "spring", stiffness: 380, damping: 34 }}
                className="absolute inset-x-0 -bottom-px h-px bg-accent"
              />
            )}
          </button>
        ))}
      </div>
      </LayoutGroup>

      {mode === "texto" ? (
        <>
          <div className="relative mt-8 max-w-3xl">
            <Search strokeWidth={1.5} className="pointer-events-none absolute left-0 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoFocus={touch === false}
              type="search"
              maxLength={LIMITS.search}
              aria-label={t("search_books")}
              placeholder={t("s_ph")}
              className="bare-input w-full border-b border-white/15 bg-transparent py-3 pl-8 pr-8 text-xl placeholder:text-muted/50 transition-colors focus:border-fg/60"
            />
            {loading && (
              <span className="absolute right-0 top-1/2 -translate-y-1/2">
                <Spinner label={t("searching")} />
              </span>
            )}
          </div>

          <div className="mt-6">
            {q.trim().length < 2 && <p className="text-sm text-muted">{t("s_hint")}</p>}
            {error && (
              <p className="text-sm text-muted">
                {t("conn_error")}{" "}
                <button onClick={retry} className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg">
                  {t("retry")}
                </button>
              </p>
            )}
            {loading && !results.length && (
              <p className="flex items-center gap-2.5 text-sm text-muted">
                <Spinner label={t("searching")} />
                {t("searching")}
              </p>
            )}
            {searched && !loading && !error && results.length === 0 && mine.length === 0 && (
              <p className="text-sm text-muted">{t("no_results")}</p>
            )}
            {mine.length > 0 && (
              <section className="mb-8" aria-label={t("s_in_library")}>
                <h2 className="eyebrow">{t("s_in_library")}</h2>
                <ul className="grid gap-x-14 md:grid-cols-2">
                  {mine.map((b, i) => (
                    <ResultRow key={b.id} book={b} index={i} entry={library[b.id]} t={t} />
                  ))}
                </ul>
                {others.length > 0 && <h2 className="eyebrow mt-8">{t("s_results")}</h2>}
              </section>
            )}
            <ul className="grid gap-x-14 md:grid-cols-2">
              {others.map((b, i) => (
                // Si ya es tuyo, se muestra con tu título y tu tapa.
                <ResultRow key={b.id} book={library[b.id]?.book ?? b} index={i} entry={library[b.id]} t={t} />
              ))}
            </ul>
          </div>
        </>
      ) : (
        <Scanner onText={() => setMode("texto")} />
      )}
    </div>
  );
}

function ResultRow({ book, entry, t, index }: { book: Book; entry?: LibraryEntry; t: TFn; index: number }) {
  const title = displayTitle(book);
  return (
    <motion.li
      className="flex gap-4 border-b border-line py-4"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, 10) * 0.03 }}
    >
      <Link href={bookHref(book.id)} className="group w-14 shrink-0 transition-transform active:scale-[0.97] sm:w-16">
        <Cover src={book.coverUrl} alt={title} title={title} author={book.author} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={bookHref(book.id)} className="line-clamp-2 font-serif text-lg leading-snug decoration-white/25 underline-offset-4 hover:underline">
          {title}
        </Link>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted">
          {book.author}
          {book.year ? ` · ${book.year}` : ""}
        </p>
        <ShelfButtons book={book} entry={entry} t={t} />
      </div>
    </motion.li>
  );
}
