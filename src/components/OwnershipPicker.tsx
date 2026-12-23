"use client";

import { useT, type Key } from "@/lib/i18n";
import { actions } from "@/lib/store";
import type { Book, LibraryEntry, Ownership } from "@/lib/types";

const OPTIONS: { key: Ownership; label: Key }[] = [
  { key: "own", label: "ow_own" },
  { key: "borrowed", label: "ow_borrowed" },
  { key: "wish", label: "ow_wish" },
];

export default function OwnershipPicker({ book, entry }: { book: Book; entry?: LibraryEntry }) {
  const { t } = useT();
  const value = entry ? (entry.ownership ?? "own") : undefined;
  return (
    <div className="mt-4">
      <div className="flex gap-5 text-sm" role="group" aria-label={t("ow_label")}>
        {OPTIONS.map((o) => (
          <button
            key={o.key}
            onClick={() => actions.setOwnership(book, o.key)}
            aria-pressed={value === o.key}
            className={`border-b pb-1 transition-[color,border-color,transform] active:scale-[0.98] ${
              value === o.key ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg"
            }`}
          >
            {t(o.label)}
          </button>
        ))}
      </div>
      {value === "borrowed" && (
        <input
          key={book.id}
          defaultValue={entry?.lentBy ?? ""}
          onBlur={(e) => actions.setOwnership(book, "borrowed", e.target.value.trim())}
          maxLength={60}
          aria-label={t("ow_lender")}
          placeholder={t("ow_lender")}
          className="bare-input mt-3 w-full max-w-xs border-0 border-b border-white/15 bg-transparent py-2 text-sm placeholder:text-muted/50 focus:border-fg/60"
        />
      )}
    </div>
  );
}
