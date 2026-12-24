"use client";

import { fmtNum } from "@/lib/stats";
import { useShelf } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { projection } from "@/lib/pace";
import type { LibraryEntry } from "@/lib/types";

/** "~24 pág/día · Estimado: 4 de enero". `compact` es la versión para la tarjeta de Inicio. */
export default function Projection({ entry, compact = false }: { entry: LibraryEntry; compact?: boolean }) {
  const { sessions } = useShelf();
  const { t, lang } = useT();
  const { remaining, pct, estimate } = projection(entry, sessions);
  if (estimate.kind === "done") return null;

  let line = t(estimate.kind === "one-day" ? "pj_one_day" : "pj_empty");
  if (estimate.kind === "ok") {
    const pace = fmtNum(Math.max(1, Math.round(estimate.pace)), lang);
    const sameYear = estimate.date.getFullYear() === new Date().getFullYear();
    const date = estimate.date.toLocaleDateString(lang === "es" ? "es-AR" : "en-US", {
      day: "numeric",
      month: "long",
      ...(sameYear ? {} : { year: "numeric" }),
    });
    line = `${t("pj_pace", { n: pace })} · ${
      estimate.days === 1 ? t("pj_in_one") : estimate.days <= 14 ? t("pj_in", { n: estimate.days }) : t("pj_date", { date })
    }`;
  }

  return (
    <div className={compact ? "" : "mt-2 max-w-md"}>
      {compact && entry.book.pages ? (
        <p className="text-xs tabular-nums text-muted">
          {pct}% · {t("pj_left", { n: fmtNum(remaining, lang) })}
        </p>
      ) : null}
      {!compact && entry.book.pages ? <p className="text-sm tabular-nums text-muted">{t("pj_left", { n: fmtNum(remaining, lang) })}</p> : null}
      <p className={`tabular-nums ${compact ? "mt-1.5 border-t border-line pt-1.5 text-[12.5px] leading-snug" : "mt-1 text-sm"} ${estimate.kind === "ok" ? "text-fg" : "text-muted"}`}>{line}</p>
    </div>
  );
}
