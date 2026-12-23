"use client";

import Cover from "@/components/Cover";
import Logo from "@/components/Logo";
import { useT } from "@/lib/i18n";
import { fmtNum, pad2 } from "@/lib/stats";
import type { Book } from "@/lib/types";
import { displayTitle } from "@/lib/types";

export type PosterItem = { book: Book; rating?: number };

type Props = {
  year: number;
  count: number;
  pages: number;
  best?: PosterItem;
  top: PosterItem[];
  /** Inclinación sutil del póster (landing). */
  tilt?: number;
  className?: string;
};

/** Póster editorial del año: número grande, mejor puntuado y top numerado. Solo presentación. */
export default function YearPoster({ year, count, pages, best, top, tilt = 0, className = "" }: Props) {
  const { t, lang } = useT();
  const list = top.slice(0, 3);

  return (
    <article
      aria-label={t("y_title", { year })}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
      className={`relative overflow-hidden rounded-[4px] border border-white/[0.07] bg-[#1A1918]/60 p-6 md:p-9 ${className}`}
    >
      <div className="flex items-start justify-between">
        <p className="eyebrow">{t("y_title", { year })}</p>
        <span className="tag inline-flex items-center gap-1.5">
          <Logo className="h-2 w-auto" />
          Lomo
        </span>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-6">
        <div>
          <p className="flex items-baseline gap-3 font-serif leading-none">
            <span className="text-[clamp(5.5rem,22vw,9rem)] tracking-[-0.04em] tabular-nums md:text-[9rem]">{count}</span>
            <span className="font-serif text-2xl italic text-muted">{count === 1 ? t("p_book") : t("p_books")}</span>
          </p>
          <p className="mt-4 font-serif leading-none">
            <span className="text-3xl tabular-nums md:text-4xl">{fmtNum(pages, lang)}</span>
            <span className="ml-2 text-lg italic text-muted">{t("y_pages")}</span>
          </p>
        </div>

        {best && (
          <div className="w-[88px] shrink-0 md:w-[112px]">
            <div className="-rotate-3">
              <Cover src={best.book.coverUrl} alt={displayTitle(best.book)} title={displayTitle(best.book)} author={best.book.author} />
            </div>
          </div>
        )}
      </div>

      {best && (
        <div className="mt-6">
          <span className="tag tag-accent">{t("y_best")}</span>
          <p className="mt-3 font-serif text-xl leading-[1.15] tracking-[-0.01em]">{displayTitle(best.book)}</p>
          <p className="mt-0.5 text-sm text-muted">
            {best.book.author}
            {best.rating ? <span className="ml-2 tabular-nums text-accent">{String(best.rating).replace(".", ",")}</span> : null}
          </p>
        </div>
      )}

      {list.length > 0 && (
        <ol className="mt-7 border-t border-white/[0.08]">
          {list.map((it, i) => (
            <li key={it.book.id} className="flex items-baseline gap-4 border-b border-white/[0.06] py-3">
              <span className="font-serif text-sm tabular-nums text-muted">{pad2(i + 1)}</span>
              <span className="min-w-0 flex-1 truncate font-serif text-[17px]">{displayTitle(it.book)}</span>
              <span className="hidden truncate text-xs text-muted sm:block sm:max-w-[40%]">{it.book.author}</span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
