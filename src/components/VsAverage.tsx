"use client";

import { useMemo } from "react";
import { compareToAverage, type Comparison, type Metric } from "@/lib/pace";
import { useShelf } from "@/lib/store";
import { useT, type Key } from "@/lib/i18n";
import type { LibraryEntry } from "@/lib/types";

const LABEL: Record<Metric, Key> = { days: "va_days", speed: "va_speed", rating: "va_rating", pages: "va_pages" };

/** "Contra tu promedio": barra del libro y marca vertical en tu media. */
export default function VsAverage({ entry }: { entry: LibraryEntry }) {
  const { library, sessions } = useShelf();
  const { t, lang } = useT();
  const rows = useMemo(() => compareToAverage(entry, Object.values(library), sessions), [entry, library, sessions]);
  if (!rows.length) return null;

  // Decimales fijos por métrica: "4,0" y "4,5" quedan alineados.
  const num = (n: number, decimals = 0) =>
    n.toLocaleString(lang === "es" ? "es-AR" : "en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const delta = ({ metric, value, average }: Comparison) => {
    // En días, menos es mejor: se dice con palabras, sin signos que se presten a confusión.
    if (metric === "days") {
      const d = Math.round(value - average);
      if (!d) return t("va_same");
      const n = Math.abs(d);
      return t(d < 0 ? (n === 1 ? "va_day_less" : "va_days_less") : n === 1 ? "va_day_more" : "va_days_more", { n });
    }
    const d = metric === "rating" ? Math.round((value - average) * 10) / 10 : Math.round(((value - average) / average) * 100);
    if (!d) return t("va_same");
    const text = metric === "rating" ? num(Math.abs(d), 1) : `${num(Math.abs(d))}%`;
    return `${d > 0 ? "+" : "−"}${text}`;
  };

  return (
    <section className="max-w-md pt-10" aria-label={t("va_title")}>
      <p className="eyebrow">{t("va_title")}</p>
      <ul className="mt-4 space-y-4">
        {rows.map((r) => {
          const decimals = r.metric === "rating" || r.metric === "speed" ? 1 : 0;
          const scale = r.metric === "rating" ? 5 : Math.max(r.value, r.average) * 1.15;
          const faster = r.metric === "days" && Math.round(r.value - r.average) < 0;
          return (
            <li key={r.metric}>
              <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_7rem] items-baseline gap-3 text-sm">
                <span className="text-muted">{t(LABEL[r.metric])}</span>
                <span className="text-right font-serif text-lg tabular-nums">{num(r.value, decimals)}</span>
                <span className="text-right text-xs tabular-nums text-muted">{t("va_avg", { n: num(r.average, 1) })}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                <div aria-hidden className="relative h-[3px] flex-1 bg-line">
                  <div className="h-full bg-accent" style={{ width: `${(r.value / scale) * 100}%` }} />
                  <span className="absolute -top-1 h-[11px] w-px bg-fg/70" style={{ left: `${(r.average / scale) * 100}%` }} />
                </div>
                <span className={`tag w-28 justify-end tabular-nums ${faster ? "!text-fg" : ""}`}>{delta(r)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-muted">{t("va_legend")}</p>
      {!rows.some((r) => r.metric === "days") && <p className="mt-1 text-xs text-muted">{t("va_hint")}</p>}
    </section>
  );
}
