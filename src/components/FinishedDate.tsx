"use client";

import { useT } from "@/lib/i18n";
import { actions } from "@/lib/store";
import { dayKey, type LibraryEntry } from "@/lib/types";

/** Cuándo lo terminaste. Sin fecha exacta cuenta en el total, pero no en el calendario ni en la racha. */
export default function FinishedDate({ entry }: { entry: LibraryEntry }) {
  const { t } = useT();
  const exact = entry.exactDate !== false;
  const value = exact && entry.finishedAt ? dayKey(entry.finishedAt) : "";
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
      <label className="flex items-center gap-3">
        {t("fd_label")}
        <input
          type="date"
          value={value}
          max={dayKey()}
          onChange={(e) => e.target.value && actions.setFinishedDate(entry.book.id, new Date(`${e.target.value}T12:00:00`).getTime())}
          className="bare-input border-0 border-b border-white/15 bg-transparent py-1 tabular-nums text-fg [color-scheme:dark] focus:border-fg/60"
        />
      </label>
      {exact ? (
        <button onClick={() => actions.setFinishedDate(entry.book.id, null)} className="underline decoration-white/25 underline-offset-4 hover:text-fg">
          {t("fd_unknown")}
        </button>
      ) : (
        <span className="tag">{t("fd_none")}</span>
      )}
    </div>
  );
}
