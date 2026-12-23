"use client";

import { Check } from "lucide-react";
import { actions } from "@/lib/store";
import type { TFn } from "@/lib/i18n";
import type { Book, LibraryEntry } from "@/lib/types";

/** Los tres destinos de un resultado: pila de pendientes, lista de compras o leído. */
export default function ShelfButtons({ book, entry, t, big }: { book: Book; entry?: LibraryEntry; t: TFn; big?: boolean }) {
  const wish = entry?.ownership === "wish";
  const options = [
    {
      label: t("st_want"),
      active: entry?.status === "want" && !wish,
      pick: () => {
        actions.setStatus(book, "want");
        if (wish) actions.setOwnership(book, "own");
      },
    },
    { label: t("ow_wish"), active: wish, pick: () => actions.addWish(book) },
    { label: t("st_read"), active: entry?.status === "read", pick: () => actions.setStatus(book, "read") },
  ];
  return (
    <div className={big ? "mt-6 grid grid-cols-3 gap-2" : "mt-auto flex flex-wrap gap-1.5 pt-3"}>
      {options.map((o) => (
        <button
          key={o.label}
          onClick={o.pick}
          aria-pressed={o.active}
          className={`flex items-center justify-center rounded-[4px] border transition-[color,border-color,transform] active:scale-[0.98] ${
            big ? "h-14 gap-1.5 text-sm" : "h-9 gap-1 px-2.5 text-[13px]"
          } ${o.active ? "border-accent text-accent" : big ? "border-white/15 text-fg hover:border-white/30" : "border-line text-muted hover:border-white/25 hover:text-fg"}`}
        >
          {o.active ? <Check strokeWidth={1.5} className="h-3.5 w-3.5 shrink-0" /> : <span aria-hidden>+</span>}
          {o.label}
        </button>
      ))}
    </div>
  );
}
