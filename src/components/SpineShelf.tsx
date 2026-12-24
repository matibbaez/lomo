"use client";

import { useState } from "react";
import Link from "next/link";
import { spineSize } from "@/lib/pace";
import { useT } from "@/lib/i18n";
import { bookHref, displayTitle, type LibraryEntry } from "@/lib/types";

const TONES = ["bg-[#1a1918]", "bg-[#211f1d]", "bg-[#282522]"];
const FAVORITE_TONE = "bg-[#2b221e]"; // apenas tibio, sin competir con el filete

/** Repisa: canto de 1px y sombra corta hacia abajo, repetida en cada fila (la última también). */
const SHELF =
  "bg-[repeating-linear-gradient(to_bottom,transparent_0_184px,rgba(255,255,255,0.16)_184px_185px,rgba(0,0,0,0.55)_185px,transparent_193px_208px)]";

/** Estantería de lomos: grosor por páginas, filete terracota en los favoritos. */
export default function SpineShelf({ entries, demo }: { entries: LibraryEntry[]; demo: boolean }) {
  const { t } = useT();
  const [hover, setHover] = useState<LibraryEntry | null>(null);
  const shown = hover && entries.includes(hover) ? hover : null;

  return (
    <div className="mt-6">
      {/* Detalle del lomo señalado (mouse o teclado). En celular, tocar abre la ficha. */}
      <p className="hidden h-6 truncate text-sm text-muted md:block">
        {shown ? (
          <>
            <span className="font-serif text-base text-fg">{displayTitle(shown.book)}</span>
            {shown.book.author ? ` · ${shown.book.author}` : ""}
            {shown.book.pages ? ` · ${t("b_pages", { n: shown.book.pages })}` : ""}
          </>
        ) : (
          t("sp_hover")
        )}
      </p>
      {/* Los estantes son el fondo: 184px de lomo + 24px de aire por fila. */}
      <ul className={`mt-3 flex flex-wrap items-end gap-x-[3px] gap-y-6 pb-6 ${SHELF}`}>
        {entries.map((e) => {
          const { width, height, tone } = spineSize(e.book.id, e.book.author, e.book.pages);
          const title = displayTitle(e.book);
          // El padding reserva el aire de los extremos: el título se corta antes de llegar al borde.
          const spine = (
            <span
              style={{ width, height }}
              className={`relative flex items-center justify-center rounded-t-[2px] border border-b-0 border-white/10 py-5 shadow-[inset_1px_0_0_rgba(255,255,255,0.09)] ${e.favorite ? FAVORITE_TONE : TONES[tone]} transition-[transform,border-color,box-shadow] duration-200 ease-out group-hover:-translate-y-1 group-hover:border-accent/40 group-hover:shadow-[inset_1px_0_0_rgba(255,255,255,0.14),0_0_14px_-4px_rgba(217,107,67,0.4)] group-focus-visible:-translate-y-1 group-focus-visible:border-accent/40 group-active:-translate-y-1 group-active:border-accent/40`}
            >
              {e.favorite && <span aria-hidden className="absolute inset-x-1 top-2 h-[2px] bg-accent" />}
              <span className="max-h-full min-h-0 overflow-hidden text-ellipsis whitespace-nowrap font-serif text-[12px] leading-[1.2] text-fg [writing-mode:vertical-rl]">
                {title}
              </span>
              {e.status === "read" && <span aria-hidden className="absolute inset-x-1 bottom-2 h-px bg-white/30" />}
            </span>
          );
          const label = [title, e.book.author, e.favorite ? t("sp_fav") : ""].filter(Boolean).join(", ");
          return (
            <li
              key={e.book.id}
              className="flex h-[184px] items-end"
              onPointerEnter={() => setHover(e)}
              onFocus={() => setHover(e)}
            >
              {demo ? (
                <span role="img" aria-label={label} className="group flex h-full items-end">{spine}</span>
              ) : (
                <Link href={bookHref(e.book.id)} aria-label={label} title={title} className="group flex h-full items-end">
                  {spine}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
