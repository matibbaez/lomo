"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { bestStreak, weekOf } from "@/lib/pace";
import { fmtNum, readingStats } from "@/lib/stats";
import { useShelf } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { dayKey } from "@/lib/types";

/** Semana actual, rachas y páginas de hoy (con meta opcional). */
export default function WeekStrip() {
  const { library, sessions, dailyPageGoal } = useShelf();
  const { t, lang } = useT();
  const stats = useMemo(() => readingStats(Object.values(library), sessions), [library, sessions]);
  const active = (key: string) => {
    const d = stats.days.get(key);
    return !!d && (d.pages > 0 || d.finished.length > 0);
  };
  const best = useMemo(
    () => bestStreak([...stats.days].filter(([, d]) => d.pages > 0 || d.finished.length > 0).map(([k]) => k)),
    [stats],
  );
  const today = dayKey();
  const pagesToday = stats.days.get(today)?.pages ?? 0;
  const letters = t("wk_letters").split(",");
  const goalMet = dailyPageGoal > 0 && pagesToday >= dailyPageGoal;

  return (
    <section aria-label={t("wk_title")} className="mt-8 grid gap-5 rounded-[3px] border border-line bg-surface p-4 md:grid-cols-[auto_1fr] md:items-center md:gap-10 md:p-5">
      <ol className="grid grid-cols-7 gap-1.5 md:gap-2.5">
        {weekOf().map((date, i) => {
          const key = dayKey(date.getTime());
          const on = active(key);
          return (
            <li key={key} className="flex flex-col items-center gap-1.5">
              <span className={`text-[11px] ${key === today ? "font-semibold text-fg" : "text-muted"}`}>{letters[i]}</span>
              <span
                role="img"
                aria-label={`${date.toLocaleDateString(lang === "es" ? "es-AR" : "en-US", { weekday: "long" })}: ${t(on ? "wk_read" : "ac_none")}`}
                aria-current={key === today ? "date" : undefined}
                className={`h-7 w-7 rounded-full border transition-colors duration-200 ${on ? "border-accent bg-accent" : "border-white/10"} ${
                  key === today ? "ring-1 ring-fg/50 ring-offset-2 ring-offset-surface" : ""
                }`}
              />
            </li>
          );
        })}
      </ol>
      <div className="min-w-0">
        <div className="flex gap-8">
          {[
            [t("ac_streak"), stats.streak],
            [t("wk_best"), best],
          ].map(([label, n]) => (
            <p key={label}>
              <span className="font-serif text-2xl tabular-nums">{n}</span>
              <span className="eyebrow ml-2">{label}</span>
            </p>
          ))}
        </div>
        <p className="mt-2 text-sm tabular-nums text-muted">
          {dailyPageGoal > 0
            ? t("wk_goal", { n: fmtNum(pagesToday, lang), goal: fmtNum(dailyPageGoal, lang) })
            : pagesToday > 0
              ? t("wk_today", { n: fmtNum(pagesToday, lang) })
              : t("wk_none")}
        </p>
        {dailyPageGoal > 0 && (
          <div
            role="progressbar"
            aria-valuenow={Math.min(pagesToday, dailyPageGoal)}
            aria-valuemin={0}
            aria-valuemax={dailyPageGoal}
            className="mt-2 h-[2px] w-full max-w-sm bg-line"
          >
            <motion.div
              className="h-full bg-accent"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, (pagesToday / dailyPageGoal) * 100)}%` }}
              transition={{ type: "spring", stiffness: 140, damping: 26 }}
            />
          </div>
        )}
        {goalMet && (
          <p className="fade-in mt-2 flex items-center gap-1.5 text-xs text-accent/90">
            <Check strokeWidth={1.5} aria-hidden className="h-3.5 w-3.5" />
            {t("wk_goal_done")}
          </p>
        )}
      </div>
    </section>
  );
}
