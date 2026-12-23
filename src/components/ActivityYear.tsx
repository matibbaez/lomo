"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Cover from "@/components/Cover";
import { activityLevel, isDated, pad2, readingStats, type DayActivity } from "@/lib/stats";
import { useShelf } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { displayTitle, bookHref, dayKey } from "@/lib/types";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const WEEKDAYS = { es: ["L", "M", "M", "J", "V", "S", "D"], en: ["M", "T", "W", "T", "F", "S", "S"] };
/** Punto bajo el número: crece e intensifica con las páginas leídas. */
const DOT = ["", "h-[3px] w-[3px] opacity-50", "h-[4px] w-[4px] opacity-75", "h-[5px] w-[5px]", "h-[6px] w-[6px]"];

type View = "month" | "year";

/** Actividad: KPIs, calendario mensual (o barras por mes) y diario de libros terminados. */
export default function ActivityYear() {
  const { library, sessions, lang } = useShelf();
  const { t } = useT();
  const locale = lang === "es" ? "es-AR" : "en-US";
  const now = new Date();
  const year = now.getFullYear();
  const todayKey = dayKey();

  const entries = useMemo(() => Object.values(library), [library]);
  const stats = useMemo(() => readingStats(entries, sessions, year), [entries, sessions, year]);
  const { days } = stats;

  const [view, setView] = useState<View>("month");
  const [month, setMonth] = useState(now.getMonth());
  const [picked, setPicked] = useState(todayKey);

  const goMonth = (m: number) => {
    const next = Math.min(now.getMonth(), Math.max(0, m));
    setMonth(next);
    setPicked(next === now.getMonth() ? todayKey : `${year}-${pad2(next + 1)}-01`);
  };

  const fmtDay = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return cap(new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }));
  };
  const describe = (d?: DayActivity) => {
    const parts: string[] = [];
    if (d && d.pages > 0) parts.push(t("ac_pages_n", { n: d.pages }));
    if (d?.finished.length) parts.push(`${t("ac_finished")} ${d.finished.map((e) => displayTitle(e.book)).join(", ")}`);
    else if (d?.books.length) parts.push(d.books.map(displayTitle).join(", "));
    return parts.length ? parts.join(" · ") : t("ac_none");
  };

  /* Calendario del mes */
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // lunes primero
  const dim = new Date(year, month + 1, 0).getDate();
  const monthLabel = cap(first.toLocaleDateString(locale, { month: "long", year: "numeric" }));

  /* Totales por mes (vista Año) */
  const perMonth = useMemo(() => {
    const m = Array.from({ length: 12 }, () => ({ pages: 0, books: 0 }));
    for (const [key, d] of days) {
      if (!key.startsWith(`${year}-`)) continue;
      const i = Number(key.slice(5, 7)) - 1;
      m[i].pages += d.pages;
      m[i].books += d.finished.length;
    }
    return m;
  }, [days, year]);
  const maxPages = Math.max(...perMonth.map((m) => m.pages));
  const maxBooks = Math.max(...perMonth.map((m) => m.books));
  const byPages = maxPages > 0;
  const barH = (i: number) => {
    const v = byPages ? perMonth[i].pages / maxPages : maxBooks ? perMonth[i].books / maxBooks : 0;
    return v > 0 ? Math.max(6, Math.round(v * 100)) : 0;
  };

  /* Diario: libros terminados en el mes elegido */
  const monthBooks = entries
    .filter((e) => {
      if (!isDated(e)) return false;
      const d = new Date(e.finishedAt ?? e.addedAt);
      return d.getFullYear() === year && d.getMonth() === month;
    })
    .sort((a, b) => (a.finishedAt ?? a.addedAt) - (b.finishedAt ?? b.addedAt));

  const kpiList = [
    [t("ac_days"), stats.readingDays],
    [t("ac_streak"), stats.streak],
    [t("ac_pages"), stats.pages.toLocaleString(locale)],
    [t("ac_done"), stats.finished.length],
  ] as const;

  const navBtn =
    "p-1 text-muted transition-[color,transform,opacity] hover:text-fg active:scale-[0.98] disabled:opacity-30 disabled:hover:text-muted";

  return (
    <section aria-label={t("ac_title")} className="w-full min-w-0 max-w-full">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="eyebrow">{t("ac_title")}</h2>
        <div className="flex gap-4 text-[11px] uppercase tracking-[0.14em]" role="group">
          {(["month", "year"] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`border-b pb-0.5 transition-colors active:scale-[0.98] ${
                view === v ? "border-accent text-accent" : "border-transparent text-muted hover:text-fg"
              }`}
            >
              {t(v === "month" ? "ac_month" : "ac_year")}
            </button>
          ))}
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 sm:gap-x-8 sm:gap-y-6">
        {kpiList.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dd className="font-serif text-5xl leading-none tabular-nums tracking-[-0.02em]">{value}</dd>
            <dt className="eyebrow mt-2 truncate">{label}</dt>
          </div>
        ))}
      </dl>

      {(stats.undated > 0 || stats.total > stats.finished.length) && (
        <p className="mt-4 text-xs tabular-nums text-muted">
          {[
            stats.undated > 0 ? t("ac_undated", { n: stats.undated }) : null,
            stats.total > stats.finished.length ? t("ac_total", { n: stats.total }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {/* Cabecera del mes: la comparten el calendario, las barras y el diario */}
      <div className="mt-10 flex items-center justify-between gap-4 border-b border-line pb-3">
        <h3 className="font-serif text-2xl leading-none tracking-[-0.02em]">{view === "month" ? monthLabel : year}</h3>
        {view === "month" && (
          <div className="flex items-center gap-2">
            <button onClick={() => goMonth(month - 1)} disabled={month === 0} aria-label={t("ac_prev")} className={navBtn}>
              <ChevronLeft strokeWidth={1.5} className="h-5 w-5" />
            </button>
            <button onClick={() => goMonth(month + 1)} disabled={month >= now.getMonth()} aria-label={t("ac_next")} className={navBtn}>
              <ChevronRight strokeWidth={1.5} className="h-5 w-5" />
            </button>
          </div>
        )}
      </div>

      {view === "month" ? (
        <>
          <div className="mt-4 grid grid-cols-7 text-center" role="grid" aria-label={monthLabel}>
            {WEEKDAYS[lang].map((w, i) => (
              <span key={i} className="eyebrow pb-2 !text-[10px]">
                {w}
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`b${i}`} aria-hidden />
            ))}
            {Array.from({ length: dim }, (_, i) => {
              const key = `${year}-${pad2(month + 1)}-${pad2(i + 1)}`;
              const d = days.get(key);
              const level = activityLevel(d);
              const done = !!d?.finished.length;
              const future = key > todayKey;
              const active = level > 0 || done;
              return (
                <div key={key} className="flex justify-center">
                  <button
                    type="button"
                    disabled={future}
                    onClick={() => setPicked(key)}
                    aria-label={`${fmtDay(key)}: ${describe(d)}`}
                    aria-pressed={picked === key}
                    className={`relative flex h-11 w-11 max-w-full flex-col items-center justify-center rounded-full text-sm tabular-nums transition-[background-color,color,transform] active:scale-[0.96] ${
                      done ? "border border-accent bg-accent/15 font-medium text-fg" : active ? "text-fg" : future ? "text-muted/30" : "text-muted"
                    } ${picked === key && !done ? "bg-white/[0.07]" : ""} ${picked === key && done ? "ring-1 ring-fg/40 ring-offset-2 ring-offset-bg" : ""}`}
                  >
                    {i + 1}
                    {!done && level > 0 && <span aria-hidden className={`absolute bottom-[7px] rounded-full bg-accent ${DOT[level]}`} />}
                  </button>
                </div>
              );
            })}
          </div>

          <p className="mt-4 min-w-0" aria-live="polite">
            <span className="font-serif text-lg">{fmtDay(picked)}</span>
            <span className="ml-3 text-sm tabular-nums text-muted">{describe(days.get(picked))}</span>
          </p>
        </>
      ) : (
        <>
          <ul className="mt-6 grid grid-cols-12 items-end gap-1.5" aria-label={t("ac_title")}>
            {perMonth.map((m, i) => {
              const future = i > now.getMonth();
              const selected = i === month;
              const h = barH(i);
              return (
                <li key={i} className="flex min-w-0 flex-col items-center">
                  <span
                    className={`mb-2 h-4 whitespace-nowrap text-[11px] tabular-nums text-fg transition-opacity duration-200 ${selected ? "opacity-100" : "opacity-0"}`}
                    aria-hidden
                  >
                    {byPages ? m.pages : m.books}
                  </span>
                  <button
                    type="button"
                    disabled={future}
                    onClick={() => goMonth(i)}
                    aria-label={`${cap(new Date(year, i, 1).toLocaleDateString(locale, { month: "long" }))}: ${t("ac_pages_n", { n: m.pages })} · ${pad2(m.books)} ${m.books === 1 ? t("p_book") : t("p_books")}`}
                    aria-pressed={selected}
                    className="flex h-28 w-full items-end justify-center active:scale-[0.97]"
                  >
                    <span
                      className={`w-full max-w-[14px] rounded-t-[1px] transition-[height,background-color] duration-500 ease-out ${
                        selected ? "bg-accent" : h ? "bg-accent/40" : "bg-white/10"
                      }`}
                      style={{ height: h ? `${h}%` : 2 }}
                    />
                  </button>
                  <span className={`mt-2 text-[11px] uppercase ${selected ? "text-fg" : future ? "text-muted/30" : "text-muted"}`}>
                    {new Date(year, i, 1).toLocaleDateString(locale, { month: "narrow" })}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-sm tabular-nums text-muted" aria-live="polite">
            <span className="font-serif text-lg text-fg">{cap(new Date(year, month, 1).toLocaleDateString(locale, { month: "long" }))}</span>
            <span className="ml-3">
              {t("ac_pages_n", { n: perMonth[month].pages })} · {pad2(perMonth[month].books)}{" "}
              {perMonth[month].books === 1 ? t("p_book") : t("p_books")}
            </span>
          </p>
        </>
      )}

      {/* Diario del mes elegido */}
      <div className="mt-12">
        <div className="flex items-center gap-3 border-b border-line pb-3">
          <p className="eyebrow">{t("ac_diary")}</p>
          <span className="font-serif text-lg tracking-[-0.01em]">{cap(first.toLocaleDateString(locale, { month: "long" }))}</span>
          {monthBooks.length > 0 && (
            <span className="tag ml-auto">
              {pad2(monthBooks.length)} {monthBooks.length === 1 ? t("p_book") : t("p_books")}
            </span>
          )}
        </div>
        {monthBooks.length === 0 ? (
          <p className="mt-5 text-sm text-muted">{t("ac_diary_empty")}</p>
        ) : (
          <ul className="mt-5 grid grid-cols-5 gap-3 sm:grid-cols-7 md:grid-cols-9 lg:grid-cols-11">
            {monthBooks.map(({ book, finishedAt, addedAt }) => (
              <li key={book.id} className="min-w-0">
                <Link href={bookHref(book.id)} className="group block">
                  <Cover src={book.coverUrl} alt={displayTitle(book)} title={displayTitle(book)} author={book.author} />
                  <p className="mt-1.5 text-[11px] uppercase tracking-[0.08em] tabular-nums text-muted">
                    {new Date(finishedAt ?? addedAt).toLocaleDateString(locale, { day: "numeric", month: "short" }).replace(".", "")}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
