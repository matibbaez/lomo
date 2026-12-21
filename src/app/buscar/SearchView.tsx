"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LayoutGroup, motion } from "framer-motion";
import { Check, ScanLine, Search } from "lucide-react";
import Link from "next/link";
import Cover from "@/components/Cover";
import Spinner from "@/components/Spinner";
import Scanner from "./Scanner";
import { actions, useShelf } from "@/lib/store";
import { useBookSearch } from "@/lib/useBookSearch";
import { useT, type TFn } from "@/lib/i18n";
import { bookHref, type Book, type ReadStatus } from "@/lib/types";

type Mode = "texto" | "escanear";

export default function SearchView() {
  const params = useSearchParams();
  const { t } = useT();
  const [mode, setMode] = useState<Mode>(params.get("modo") === "escanear" ? "escanear" : "texto");
  const [q, setQ] = useState("");
  const { results, loading, error, searched, retry } = useBookSearch(q);
  const { library } = useShelf();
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
            {searched && !loading && !error && results.length === 0 && (
              <p className="text-sm text-muted">{t("no_results")}</p>
            )}
            <ul className="grid gap-x-14 md:grid-cols-2">
              {results.map((b, i) => (
                <ResultRow key={b.id} book={b} index={i} status={library[b.id]?.status} t={t} />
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

function ResultRow({ book, status, t, index }: { book: Book; status?: ReadStatus; t: TFn; index: number }) {
  return (
    <motion.li
      className="flex gap-4 border-b border-line py-4"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, 10) * 0.03 }}
    >
      <Link href={bookHref(book.id)} className="group w-14 shrink-0 transition-transform active:scale-[0.97] sm:w-16">
        <Cover src={book.coverUrl} alt={book.title} title={book.title} author={book.author} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={bookHref(book.id)} className="line-clamp-2 font-serif text-lg leading-snug decoration-white/25 underline-offset-4 hover:underline">
          {book.title}
        </Link>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted">
          {book.author}
          {book.year ? ` · ${book.year}` : ""}
        </p>
        <div className="mt-auto flex gap-2 pt-3">
          <AddButton active={status === "want"} label={t("st_want")} onClick={() => actions.setStatus(book, "want")} />
          <AddButton active={status === "read"} label={t("st_read")} onClick={() => actions.setStatus(book, "read")} />
        </div>
      </div>
    </motion.li>
  );
}

function AddButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-9 items-center gap-1.5 rounded-[4px] border px-3 text-[13px] transition-[color,border-color,transform] active:scale-[0.98] ${
        active ? "border-accent text-accent" : "border-line text-muted hover:border-white/25 hover:text-fg"
      }`}
    >
      {active ? <Check strokeWidth={1.5} className="h-3.5 w-3.5" /> : <span aria-hidden>+</span>}
      {label}
    </button>
  );
}
