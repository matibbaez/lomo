"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import Collapse, { EASE } from "@/components/Collapse";
import { actions } from "@/lib/store";
import { useT } from "@/lib/i18n";
import type { Book, LibraryEntry } from "@/lib/types";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, 5);
const field =
  "bare-input w-24 border-0 border-b border-white/15 bg-transparent py-1.5 font-serif text-2xl tabular-nums placeholder:text-muted/40 focus:border-fg/60";

/** Progreso de lectura del libro en curso: barra, página actual y control rápido. */
export default function Progress({ book, entry }: { book: Book; entry: LibraryEntry }) {
  const { t } = useT();
  const pages = book.pages;
  const current = entry.currentPage ?? 0;
  const pct = pages ? Math.min(100, Math.round((current / pages) * 100)) : 0;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(current));
  const [total, setTotal] = useState("");
  const [from, setFrom] = useState("");

  const target = Math.min(parseInt(draft, 10) || 0, pages || Infinity);
  // Primer registro de un libro ya empezado: preguntamos por dónde venía.
  const askStart = current === 0 && target > 40;
  const start = askStart ? Math.min(parseInt(from, 10) || 0, target) : current;
  const gain = Math.max(0, target - start);
  const add = (n: number) => setDraft(String(Math.min((parseInt(draft, 10) || current) + n, pages || 99999)));

  const save = () => {
    const tot = !pages ? parseInt(total, 10) || undefined : undefined;
    actions.setProgress(book, target, tot, askStart ? start : undefined);
    setFrom("");
    setOpen(false);
  };

  return (
    <div className="pt-10">
      <p className="eyebrow">{t("pr_title")}</p>

      <div className="mt-3 h-[2px] w-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <motion.div
          className="h-full bg-accent"
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: EASE }}
        />
      </div>
      <p className="mt-3 text-[15px] tabular-nums text-muted">
        {pages ? t("pr_of", { page: current, pages, pct }) : current > 0 ? t("pr_page_only", { page: current }) : "—"}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        <button
          onClick={() => {
            setDraft(String(current));
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          className="h-11 rounded-[4px] border border-white/15 px-5 text-[13px] text-fg transition-[border-color,transform] hover:border-white/30 active:scale-[0.98]"
        >
          {t("pr_update")}
        </button>
        {pages && current >= pages ? (
          <button
            onClick={() => actions.setStatus(book, "read")}
            className="flex items-center gap-1.5 text-sm text-muted underline decoration-white/25 underline-offset-4 transition-[color,transform] hover:text-fg active:scale-[0.98]"
          >
            <Check strokeWidth={1.5} className="h-4 w-4" />
            {t("pr_mark_read")}
          </button>
        ) : null}
      </div>
      {pages && current >= pages ? <p className="mt-3 text-sm text-muted">{t("pr_done")}</p> : null}

      <Collapse show={open}>
        <div className="pt-5">
          {!pages && (
            <label className="mb-5 block">
              <span className="text-sm text-muted">{t("pr_total_q")}</span>
              <input
                value={total}
                onChange={(e) => setTotal(digits(e.target.value))}
                inputMode="numeric"
                placeholder={t("pr_total_ph")}
                aria-label={t("pr_total_q")}
                className={`${field} mt-1 block`}
              />
            </label>
          )}

          <div className="flex items-end gap-4">
            <input
              value={draft}
              onChange={(e) => setDraft(digits(e.target.value))}
              onKeyDown={(e) => e.key === "Enter" && save()}
              inputMode="numeric"
              placeholder={t("pr_page_ph")}
              aria-label={t("pr_page_ph")}
              className={field}
            />
            {[10, 25].map((n) => (
              <button
                key={n}
                onClick={() => add(n)}
                className="h-11 rounded-[4px] border border-white/15 px-3 text-sm tabular-nums text-muted transition-[color,border-color,transform] hover:border-white/30 hover:text-fg active:scale-[0.98]"
              >
                +{n}
              </button>
            ))}
          </div>

          {pages ? (
            <input
              type="range"
              min={0}
              max={pages}
              value={Math.min(parseInt(draft, 10) || 0, pages)}
              onChange={(e) => setDraft(e.target.value)}
              aria-label={t("pr_page_ph")}
              className="mt-5 block w-full max-w-sm cursor-pointer accent-[#D96B43]"
            />
          ) : null}

          {askStart && (
            <div className="mt-5">
              <label className="block text-sm text-muted" htmlFor="pr-from">
                {t("pr_from_q")}
              </label>
              <div className="mt-1 flex flex-wrap items-end gap-x-4 gap-y-2">
                <input
                  id="pr-from"
                  value={from}
                  onChange={(e) => setFrom(digits(e.target.value))}
                  inputMode="numeric"
                  placeholder="0"
                  className={field}
                />
                <button
                  type="button"
                  onClick={() => setFrom(String(target))}
                  className="pb-2 text-sm text-muted underline decoration-white/25 underline-offset-4 hover:text-fg"
                >
                  {t("pr_from_all")}
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-center gap-5">
            <button
              onClick={save}
              className="h-11 rounded-[4px] bg-accent px-5 text-sm font-medium text-bg transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
            >
              {t("b_save")}
            </button>
            {gain > 0 && <span className="text-xs tabular-nums text-muted">{t("pr_today", { n: gain })}</span>}
          </div>
        </div>
      </Collapse>
    </div>
  );
}
