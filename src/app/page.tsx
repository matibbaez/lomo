"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LayoutGroup, motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Cover from "@/components/Cover";
import Landing from "@/components/Landing";
import Projection from "@/components/Projection";
import SpineShelf from "@/components/SpineShelf";
import WeekStrip from "@/components/WeekStrip";
import { useShelf } from "@/lib/store";
import { useT, type Key } from "@/lib/i18n";
import { MOCK_LIBRARY } from "@/lib/mock";
import { displayTitle, bookHref, type ReadStatus } from "@/lib/types";

const TABS: { key: ReadStatus; label: Key }[] = [
  { key: "reading", label: "tab_reading" },
  { key: "want", label: "tab_want" },
  { key: "read", label: "tab_read" },
];

const spring = { type: "spring", stiffness: 300, damping: 32 } as const;

const PAGE = 30; // tarjetas por tanda
// Memoria de la sesión: al volver de una ficha quedás en la misma pestaña y con lo ya dibujado.
const memory: { tab: ReadStatus | null; wish: boolean; spines: boolean; limits: Record<string, number> } = { tab: null, wish: false, spines: false, limits: {} };

function greetingKey(): Key {
  const h = new Date().getHours();
  if (h < 6) return "hello_night";
  if (h < 13) return "hello_morning";
  if (h < 20) return "hello_afternoon";
  return "hello_night";
}

/** "/" muestra la landing hasta completar el onboarding; después, la estantería. */
export default function HomePage() {
  const { onboardingCompleted, userId } = useShelf();
  // Con sesión nunca se muestra la landing (AppShell manda a /onboarding si falta).
  return onboardingCompleted || userId ? <ShelfPage /> : <Landing />;
}

function ShelfPage() {
  const { name, library } = useShelf();
  const { t } = useT();
  const [chosenTab, setTabState] = useState(memory.tab);
  const [wishView, setWishState] = useState(memory.wish); // dentro de Pendientes: pila o compras
  const [spines, setSpinesState] = useState(memory.spines); // vista: tapas o lomos
  const setSpines = (v: boolean) => setSpinesState((memory.spines = v));
  const setTab = (v: ReadStatus) => setTabState((memory.tab = v));
  const setWishView = (v: boolean) => setWishState((memory.wish = v));
  const real = useMemo(() => Object.values(library), [library]);
  const demo = real.length === 0;
  const entries = demo ? MOCK_LIBRARY : real;

  const counts = useMemo(() => {
    const c: Record<ReadStatus, number> = { reading: 0, want: 0, read: 0 };
    // La lista de compras no es parte de la pila de pendientes.
    entries.forEach((e) => {
      if (!(e.status === "want" && e.ownership === "wish")) c[e.status] += 1;
    });
    return c;
  }, [entries]);

  // Sin elección explícita: abre en la primera pestaña que tenga libros.
  const tab = chosenTab ?? TABS.find((x) => counts[x.key] > 0)?.key ?? "reading";

  const wishCount = entries.filter((e) => e.status === "want" && e.ownership === "wish").length;
  const wishing = tab === "want" && wishView && wishCount > 0;
  const visible = useMemo(
    () =>
      entries
        .filter((e) => e.status === tab && (tab !== "want" || (e.ownership === "wish") === wishing))
        .sort((a, b) => b.addedAt - a.addedAt),
    [entries, tab, wishing],
  );

  // Render progresivo: otra tanda cuando el final de la grilla se acerca a la pantalla.
  const view = wishing ? "wish" : tab;
  const [, redraw] = useState(0);
  const limit = memory.limits[view] ?? PAGE;
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([hit]) => {
        if (!hit.isIntersecting) return;
        memory.limits[view] = limit + PAGE;
        redraw((n) => n + 1);
      },
      { rootMargin: "800px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [view, limit, visible.length, spines]);

  return (
    <div>
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="eyebrow">{t(greetingKey())}</p>
          <h1 className="mt-2 font-serif text-4xl tracking-[-0.02em] leading-[1.08] md:text-5xl">{name || t("reader")}</h1>
        </div>
        {!demo && (counts.reading > 0 || counts.read > 0) && (
          <p className="flex gap-2" aria-label={`${t("h_reading", { n: counts.reading })}, ${t(counts.read === 1 ? "h_read_one" : "h_read_many", { n: counts.read })}`}>
            {counts.reading > 0 && <span className="tag tag-accent">{t("h_reading", { n: counts.reading })}</span>}
            {counts.read > 0 && <span className="tag">{t(counts.read === 1 ? "h_read_one" : "h_read_many", { n: counts.read })}</span>}
          </p>
        )}
      </header>

      {!demo && <WeekStrip />}

      <LayoutGroup id="shelf-tabs">
      <div role="tablist" className="mt-7 flex gap-7 border-b border-line">
        {TABS.map((tb) => {
          const active = tab === tb.key;
          return (
            <button
              key={tb.key}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(tb.key)}
              className={`relative -mb-px min-h-11 pb-3 pt-3 text-sm transition-[color,transform] duration-150 active:scale-[0.98] ${
                active ? "text-fg" : "text-muted hover:text-fg"
              }`}
            >
              {t(tb.label)}
              <span className={`ml-1.5 tabular-nums transition-colors duration-150 ${active ? "text-accent" : "text-muted"}`}>
                {counts[tb.key]}
              </span>
              {active && (
                <motion.span
                  layoutId="shelf-tab"
                  transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  className="absolute inset-x-0 -bottom-px h-px bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>
      </LayoutGroup>

      {tab === "want" && wishCount > 0 && (
        <div className="mt-5 flex gap-2" role="group">
          {[false, true].map((w) => (
            <button key={String(w)} onClick={() => setWishView(w)} aria-pressed={wishing === w} className={`tag hit !py-2 ${wishing === w ? "tag-accent" : ""}`}>
              {w ? t("h_wish", { n: wishCount }) : t("h_pile", { n: counts.want })}
            </button>
          ))}
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-4">
        <div role="group" aria-label={t("sp_view")} className="flex gap-2">
          {[false, true].map((s) => (
            <button key={String(s)} onClick={() => setSpines(s)} aria-pressed={spines === s} className={`tag hit !px-3 !py-2 ${spines === s ? "tag-accent" : ""}`}>
              {t(s ? "sp_spines" : "sp_covers")}
            </button>
          ))}
        </div>
        {!demo && counts.read > 0 && (
          <Link href="/ranking" className="flex min-h-11 items-center gap-1.5 text-sm text-muted transition-[color,transform] duration-150 hover:text-fg active:scale-[0.98]">
            {t("rk_title")}
            <ArrowRight strokeWidth={1.5} className="h-4 w-4" />
          </Link>
        )}
      </div>

      {demo && (
        <p className="mt-5 text-sm text-muted">
          {t("demo_a")}{" "}
          <Link href="/buscar" className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg">
            {t("demo_b")}
          </Link>
          .
        </p>
      )}

      {visible.length === 0 ? (
        <div key={`empty-${view}`} className="fade-in py-24 text-center">
          <p className="font-serif text-2xl text-fg">{t("empty_title")}</p>
          <p className="mt-2 text-sm text-muted">
            {tab === "reading" ? t("empty_reading") : t("empty_other")}
          </p>
          <Link
            href="/buscar"
            className="group mt-7 inline-flex h-10 items-center gap-2 rounded-[4px] border border-white/15 px-5 text-[13px] text-fg transition-[color,border-color,transform] hover:border-accent hover:text-accent active:scale-[0.98]"
          >
            {t("search_books")}
            <ArrowRight strokeWidth={1.5} className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      ) : spines ? (
        <SpineShelf key={view} entries={visible} demo={demo} />
      ) : tab === "reading" ? (
        <ul key={view} className="fade-in mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visible.slice(0, limit).map((entry) => {
            const { book, ownership, lentBy } = entry;
            const card = (
              <div className="flex gap-4">
                <div className="w-24 shrink-0">
                  <Cover src={book.coverUrl} alt={displayTitle(book)} title={displayTitle(book)} author={book.author} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="line-clamp-2 break-words font-serif text-lg leading-snug">{displayTitle(book)}</p>
                  <p className="mt-0.5 truncate text-xs text-muted">{book.author}</p>
                  {/* Al pie: la proyección queda alineada con la base de la tapa en todas las tarjetas. */}
                  <div className="mt-auto pt-2">
                    <Projection entry={entry} compact />
                    {ownership === "borrowed" && (
                      <p className="mt-1 truncate text-[11px] text-muted">{lentBy ? t("ow_return", { name: lentBy }) : t("ow_borrowed")}</p>
                    )}
                  </div>
                </div>
              </div>
            );
            return (
              <li key={book.id} className="min-w-0">
                {demo ? card : (
                  <Link href={bookHref(book.id)} className="group block transition-transform active:scale-[0.98]">
                    {card}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <ul key={view} className="fade-in mt-8 grid grid-cols-3 gap-4 sm:grid-cols-4 sm:gap-6 md:grid-cols-5 lg:grid-cols-6">
          {visible.slice(0, limit).map(({ book, ownership, lentBy }) => {
            const inner = (
              <>
                <Cover src={book.coverUrl} alt={displayTitle(book)} title={displayTitle(book)} author={book.author} />
                <p className="mt-2.5 line-clamp-2 break-words font-serif text-[15px] leading-snug">{displayTitle(book)}</p>
                <p className="mt-0.5 truncate text-xs text-muted">{book.author}</p>
                {ownership === "borrowed" && (
                  <p className="mt-0.5 truncate text-[11px] text-muted">{lentBy ? t("ow_return", { name: lentBy }) : t("ow_borrowed")}</p>
                )}
              </>
            );
            return (
              <li key={book.id} className="shelf-card min-w-0">
                {demo ? (
                  <div>{inner}</div>
                ) : (
                  <Link href={bookHref(book.id)} className="group block transition-transform active:scale-[0.98]">
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!spines && visible.length > limit && <div ref={more} aria-hidden className="h-px" />}
    </div>
  );
}
