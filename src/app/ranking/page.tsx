"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Star } from "lucide-react";
import Cover from "@/components/Cover";
import { ranking, readYear } from "@/lib/pace";
import { pad2 } from "@/lib/stats";
import { useShelf } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { bookHref, displayTitle } from "@/lib/types";

export default function RankingPage() {
  const { library } = useShelf();
  const { t, lang } = useT();
  const [chosen, setYear] = useState<number | undefined>(undefined);
  const entries = useMemo(() => Object.values(library), [library]);
  const years = useMemo(
    () => [...new Set(entries.filter((e) => e.status === "read").map(readYear))].sort((a, b) => b - a),
    [entries],
  );
  const year = chosen !== undefined && years.includes(chosen) ? chosen : undefined;
  const rows = useMemo(() => ranking(entries, year), [entries, year]);
  const rated = rows.filter((e) => e.rating).length;
  const count =
    year === undefined
      ? t(rated === 1 ? "rk_rated_one" : "rk_rated_many", { n: rated })
      : t(rows.length === 1 ? "rk_in_one" : "rk_in_many", { n: rows.length, year });

  return (
    <div className="max-w-3xl">
      <Link href="/" className="-ml-1 -mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-muted transition-colors hover:text-fg">
        <ArrowLeft strokeWidth={1.5} className="h-4 w-4" />
        {t("nav_shelf")}
      </Link>
      <h1 className="mt-1 font-serif text-4xl tracking-[-0.02em] leading-[1.08] md:text-5xl">{t("rk_title")}</h1>

      {rows.length > 0 && <p className="eyebrow mt-3 tabular-nums">{count}</p>}

      {years.length > 0 && (
        <div role="group" aria-label={t("rk_year")} className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 py-2">
          {[undefined, ...years].map((y) => (
            <button
              key={y ?? "all"}
              onClick={() => setYear(y)}
              aria-pressed={year === y}
              className={`tag hit !px-3 !py-2 ${year === y ? "tag-accent" : ""}`}
            >
              {y ?? t("rk_all")}
            </button>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="mt-16 text-sm text-muted">{t("rk_empty")}</p>
      ) : (
        <ol key={year ?? "all"} className="fade-in -mx-2 mt-4 divide-y divide-line border-y border-line">
          {rows.map((e, i) => {
            const top = i < 3;
            return (
              <li key={e.book.id} className="shelf-card !m-0 !p-0 [contain-intrinsic-size:auto_96px]">
                <Link
                  href={bookHref(e.book.id)}
                  className={`group flex items-center gap-4 px-2 transition-colors duration-150 hover:bg-white/[0.02] active:bg-white/[0.03] ${top ? "py-4" : "py-3"}`}
                >
                  <span className={`w-9 shrink-0 font-serif tabular-nums ${top ? "text-[26px] text-accent" : "text-lg text-muted"}`}>{pad2(i + 1)}</span>
                  <span className="w-12 shrink-0">
                    <Cover src={e.book.coverUrl} alt="" title={displayTitle(e.book)} author={e.book.author} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`line-clamp-2 break-words font-serif leading-snug ${top ? "text-[19px]" : "text-[17px]"}`}>{displayTitle(e.book)}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {[e.book.author, readYear(e)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex min-w-12 shrink-0 items-center justify-end gap-1.5 font-serif text-lg tabular-nums">
                    {e.rating ? (
                      <>
                        <Star strokeWidth={1.5} aria-hidden className="h-3.5 w-3.5 fill-accent text-accent" />
                        {e.rating.toLocaleString(lang === "es" ? "es-AR" : "en-US", { minimumFractionDigits: 1 })}
                      </>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
