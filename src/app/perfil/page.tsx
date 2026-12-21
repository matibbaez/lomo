"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { animate, motion } from "framer-motion";
import { Plus, Share2, X } from "lucide-react";
import ActivityYear from "@/components/ActivityYear";
import Cover from "@/components/Cover";
import CoverFan from "@/components/CoverFan";
import SharePanel from "@/components/SharePanel";
import YearPoster from "@/components/YearPoster";
import { renderYearCard } from "@/lib/shareCard";
import { pad2, yearSummary } from "@/lib/stats";
import { actions, localImportSummary, useShelf, type ImportSummary } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useT } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export default function PerfilPage() {
  const router = useRouter();
  const { name, yearlyGoal, library, lists, lang, userId, email, sync } = useShelf();
  const { t } = useT();
  const [picking, setPicking] = useState(false);
  const [newList, setNewList] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pending, setPending] = useState<ImportSummary | null>(null);
  const [importState, setImportState] = useState<"idle" | "busy" | "done" | "error">("idle");

  // Qué hay en este dispositivo que todavía no está en la cuenta (solo existe en el cliente).
  useEffect(() => {
    setPending(userId ? localImportSummary() : null);
  }, [userId, library, lists]);

  const importLocal = async () => {
    setImportState("busy");
    setImportState((await actions.importLocal()) ? "done" : "error");
  };
  const signOut = async () => {
    await actions.signOut();
    router.replace("/");
    router.refresh();
  };

  const entries = Object.values(library);
  const favorites = entries.filter((e) => e.favorite).slice(0, 4);
  const year = new Date().getFullYear();
  const readThisYear = entries.filter(
    (e) => e.status === "read" && new Date(e.finishedAt ?? e.addedAt).getFullYear() === year,
  ).length;
  const summary = yearSummary(entries, year);
  const closeShare = useCallback(() => setSharing(false), []);
  const buildCard = useCallback(
    () =>
      renderYearCard({
        year,
        name: name.trim() || undefined,
        count: summary.count,
        pages: summary.pages,
        top: summary.top.map((e) => ({ ...e.book, rating: e.rating })),
        labels: { eyebrow: t("y_eyebrow"), books: summary.count === 1 ? t("p_book") : t("p_books"), pages: t("y_pages"), top: t("y_top") },
        numLocale: lang === "es" ? "es-AR" : "en-US",
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sharing],
  );
  const pct = Math.min(100, Math.round((readThisYear / yearlyGoal) * 100));

  // El contador sube junto con la barra al entrar.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const c = animate(0, readThisYear, {
      duration: 1,
      ease: [0.22, 1, 0.36, 1],
      delay: 0.25,
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => c.stop();
  }, [readThisYear]);

  return (
    <div className="grid min-w-0 grid-cols-1 gap-x-12 gap-y-14 overflow-x-clip lg:grid-cols-12 lg:items-start">
      <div className="min-w-0 lg:col-span-5">
      <header>
        <p className="eyebrow">{t("p_profile")}</p>
        <h1 className="mt-2 font-serif text-4xl tracking-[-0.02em] leading-[1.08] md:text-5xl">{name || t("p_reader")}</h1>
      </header>

      {/* Progreso anual */}
      <section className="mt-12" aria-label="Progreso anual">
        <p className="eyebrow">{t("p_goal", { year })}</p>
        <p className="mt-2 font-serif leading-none">
          <span className="text-7xl tabular-nums md:text-8xl">{shown}</span>
          <span className="ml-2 text-3xl text-muted md:text-4xl">/ {yearlyGoal}</span>
        </p>
        <div className="mt-5 h-[2px] w-full bg-line" role="progressbar" aria-valuenow={readThisYear} aria-valuemax={yearlyGoal}>
          <motion.div
            className="h-full bg-accent"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.25 }}
          />
        </div>
        <p className="mt-3 text-sm text-muted">
          {readThisYear >= yearlyGoal
            ? t("p_goal_done")
            : t("p_left", { n: yearlyGoal - readThisYear })}
        </p>
      </section>

      {/* Resumen del año */}
      <section className="mt-14" aria-label={t("y_title", { year })}>
        {summary.count > 0 ? (
          <>
            <YearPoster
              year={year}
              count={summary.count}
              pages={summary.pages}
              best={summary.best && { book: summary.best.book, rating: summary.best.rating }}
              top={summary.top.map((e) => ({ book: e.book, rating: e.rating }))}
            />
            <button
              onClick={() => setSharing(true)}
              className="mt-4 inline-flex items-center gap-2 text-sm text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
            >
              <Share2 strokeWidth={1.5} className="h-4 w-4" />
              {t("y_share")}
            </button>
          </>
        ) : (
          <>
            <h2 className="eyebrow">{t("y_title", { year })}</h2>
            <p className="mt-3 text-sm text-muted">{t("y_empty")}</p>
          </>
        )}
      </section>

      <SharePanel open={sharing} onClose={closeShare} build={buildCard} filename={t("y_file", { year })} title={t("y_share")} />

      </div>

      <div className="min-w-0 lg:col-span-7">
      {/* Top 4 */}
      <section className="mt-0" aria-label="Favoritos">
        <div className="flex items-baseline justify-between">
          <h2 className="eyebrow">{t("p_favs")}</h2>
          {entries.length > 0 && (
            <button
              onClick={() => setPicking((p) => !p)}
              className="text-sm text-muted transition-colors hover:text-fg"
            >
              {picking ? t("p_finish") : t("p_edit")}
            </button>
          )}
        </div>
        <ul className="mt-5 grid grid-cols-4 gap-3 lg:max-w-[30rem] lg:grid-cols-2 lg:gap-6">
          {Array.from({ length: 4 }, (_, i) => {
            const fav = favorites[i];
            return (
              <li key={fav?.book.id ?? `empty-${i}`}>
                {fav ? (
                  <div className="group"><Cover src={fav.book.coverUrl} alt={fav.book.title} title={fav.book.title} author={fav.book.author} /></div>
                ) : (
                  <button
                    onClick={() => entries.length && setPicking(true)}
                    aria-label={t("p_pick_fav")}
                    className="group flex aspect-[2/3] w-full items-center justify-center rounded-[3px] border border-white/[0.08] bg-white/[0.015] text-muted/50 transition-[color,border-color,background-color,transform] duration-300 hover:border-white/20 hover:bg-white/[0.035] hover:text-fg active:scale-[0.98]"
                  >
                    <Plus strokeWidth={1.5} className="h-5 w-5 transition-transform duration-300 group-hover:scale-110" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        {picking && (
          <div className="mt-6">
            <p className="mb-3 text-sm text-muted">{t("p_pick_hint")}</p>
            <ul className="grid grid-cols-4 gap-3 lg:grid-cols-5 md:grid-cols-6 md:gap-4">
              {entries.map(({ book, favorite }) => (
                <li key={book.id}>
                  <button
                    onClick={() => actions.toggleFavorite(book.id)}
                    aria-pressed={favorite}
                    className="block w-full transition-transform active:scale-[0.98]"
                  >
                    <Cover src={book.coverUrl} alt={book.title} title={book.title} author={book.author} selected={favorite} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Listas */}
      <section className="mt-14" aria-label="Listas">
        <h2 className="eyebrow">{t("p_lists")}</h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            actions.createList(newList);
            setNewList("");
          }}
          className="mt-5 flex items-center gap-3 border-b border-white/15 focus-within:border-fg/60"
        >
          <input
            value={newList}
            onChange={(e) => setNewList(e.target.value)}
            maxLength={40}
            aria-label={t("b_new_list")}
            placeholder={t("b_new_list")}
            className="bare-input flex-1 bg-transparent py-3 placeholder:text-muted/50"
          />
          <button
            type="submit"
            disabled={!newList.trim()}
            aria-label={t("p_create")}
            className="text-muted transition-[color,opacity] hover:text-fg disabled:opacity-30"
          >
            <Plus strokeWidth={1.5} className="h-5 w-5" />
          </button>
        </form>

        {lists.length === 0 ? (
          <p className="mt-5 text-sm text-muted">{t("p_lists_empty")}</p>
        ) : (
          <ul className="mt-5 grid gap-3">
            {lists.map((l) => {
              const books = l.bookIds.map((id) => library[id]?.book).filter((b): b is NonNullable<typeof b> => !!b);
              return (
                <motion.li
                  key={l.id}
                  initial="rest"
                  animate="rest"
                  whileHover="open"
                  className="flex items-center gap-5 rounded-[4px] border border-white/[0.07] bg-[#1A1918]/50 p-4 pr-3"
                >
                  <CoverFan books={books} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif text-xl leading-[1.15] tracking-[-0.01em]">{l.name}</p>
                    <span className="tag mt-3">
                      {pad2(books.length)} {books.length === 1 ? t("p_book") : t("p_books")}
                    </span>
                  </div>
                  <button
                    onClick={() => actions.deleteList(l.id)}
                    aria-label={t("p_delete_list", { name: l.name })}
                    className="self-start p-1 text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
                  >
                    <X strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Idioma */}
      <section className="mt-14" aria-label={t("p_language")}>
        <h2 className="eyebrow">{t("p_language")}</h2>
        <div className="mt-4 flex gap-5 text-sm" role="group">
          {(["es", "en"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => actions.setLang(l)}
              aria-pressed={lang === l}
              className={`border-b pb-1 uppercase tracking-wider transition-colors active:scale-[0.98] ${
                lang === l ? "border-accent text-accent" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </section>

      {/* Cuenta */}
      {(userId || isSupabaseConfigured) && (
        <section className="mt-14" aria-label={t("p_account")}>
          <h2 className="eyebrow">{t("p_account")}</h2>
          {userId ? (
            <div className="mt-4">
              <p className="truncate text-sm text-muted">{email}</p>
              {sync === "error" && <p className="mt-3 border-l border-accent/60 pl-3 text-sm text-fg">{t("p_sync_error")}</p>}
              {(pending || importState === "done" || importState === "error") && (
                <div className="mt-5">
                  {pending && importState !== "done" && <p className="mb-3 text-sm text-muted">{t("p_import_hint")}</p>}
                  {importState === "done" && <p className="text-sm text-fg">{t("p_import_done")}</p>}
                  {importState === "error" && <p className="mb-3 text-sm text-fg">{t("p_import_err")}</p>}
                  {pending && importState !== "done" && (
                    <button
                      onClick={importLocal}
                      disabled={importState === "busy"}
                      className="inline-flex h-10 items-center rounded-[4px] border border-white/15 px-5 text-[13px] text-fg transition-[border-color,transform,opacity] hover:border-white/30 active:scale-[0.98] disabled:opacity-40"
                    >
                      {importState === "busy" ? t("p_importing") : t("p_import")}
                    </button>
                  )}
                </div>
              )}
              <button
                onClick={signOut}
                className="mt-5 block text-sm text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
              >
                {t("p_signout")}
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="mt-4 inline-block text-sm text-muted underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
            >
              {t("p_signin_cta")}
            </Link>
          )}
        </section>
      )}

      {/* Reinicio */}
      <div className="mt-20 border-t border-line pt-6">
        <button
          onClick={() => {
            if (!confirmReset) return setConfirmReset(true);
            actions.resetOnboarding();
            router.replace("/onboarding");
          }}
          onBlur={() => setConfirmReset(false)}
          className="text-sm text-muted transition-colors hover:text-fg"
        >
          {confirmReset ? t("p_reset_confirm") : t("p_reset")}
        </button>
      </div>
      </div>

      <div className="min-w-0 lg:col-span-12">
        <ActivityYear />
      </div>
    </div>
  );
}
