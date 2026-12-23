"use client";

import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import Collapse from "@/components/Collapse";
import Cover from "@/components/Cover";
import Spinner from "@/components/Spinner";
import { coverOptions } from "@/lib/books";
import { useT } from "@/lib/i18n";
import { actions } from "@/lib/store";
import type { Book } from "@/lib/types";
import { LIMITS, safeCoverUrl } from "@/lib/validate";

const field = "bare-input w-full border-0 border-b border-white/15 bg-transparent py-2 focus:border-fg/60";

/** Corregir título, páginas y tapa de la edición que tenés (inline, sin modal). */
export default function EditEdition({ book }: { book: Book }) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [pages, setPages] = useState("");
  const [url, setUrl] = useState("");
  const [picked, setPicked] = useState<string>();
  const [options, setOptions] = useState<string[]>();

  useEffect(() => {
    if (!open) return;
    setTitle(book.title);
    setPages(book.pages ? String(book.pages) : "");
    setUrl("");
    setPicked(undefined);
    setOptions(undefined);
    const ctrl = new AbortController();
    coverOptions(book, lang, ctrl.signal)
      .then((list) => !ctrl.signal.aborted && setOptions(list))
      .catch(() => setOptions([]));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, book.id]);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const typed = url.trim();
    actions.editBook(book, {
      title: title.trim() || undefined,
      pages: parseInt(pages, 10) || undefined,
      coverUrl: safeCoverUrl(typed) ?? picked,
    });
    setOpen(false);
  };

  return (
    <div className="mt-10">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex h-11 items-center gap-2 rounded-[4px] border border-line px-4 text-sm transition-[border-color,transform] hover:border-white/25 active:scale-[0.98]"
      >
        <Pencil strokeWidth={1.5} className="h-4 w-4" />
        {t("ed_button")}
      </button>

      <Collapse show={open}>
        <form onSubmit={save} className="max-w-md space-y-5 pt-5">
          <label className="flex flex-col items-start gap-1">
            <span className="eyebrow">{t("ed_title")}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.title} className={`${field} font-serif text-lg`} />
          </label>
          <label className="flex flex-col items-start gap-1">
            <span className="eyebrow">{t("ed_pages")}</span>
            <input
              value={pages}
              onChange={(e) => setPages(e.target.value.replace(/\D/g, "").slice(0, 5))}
              inputMode="numeric"
              className={`${field} !w-24 font-serif text-lg tabular-nums`}
            />
          </label>
          <div>
            <span className="eyebrow">{t("ed_cover")}</span>
            {!options ? (
              <p className="mt-3 flex items-center gap-2.5 text-sm text-muted">
                <Spinner />
                {t("searching")}
              </p>
            ) : options.length === 0 ? (
              <p className="mt-3 text-sm text-muted">{t("ed_no_covers")}</p>
            ) : (
              <ul className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6">
                {options.map((src) => (
                  <li key={src}>
                    <button type="button" onClick={() => setPicked(src)} aria-pressed={picked === src} aria-label={t("ed_use_cover")} className="block w-full active:scale-[0.98]">
                      <Cover src={src} alt="" selected={picked === src} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" maxLength={LIMITS.url} placeholder={t("ed_url")} aria-label={t("ed_url")} className={`${field} mt-3 text-sm placeholder:text-muted/50`} />
          </div>
          <div className="flex gap-5 text-sm">
            <button type="submit" className="text-accent transition-transform active:scale-[0.98]">
              {t("b_save")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-fg">
              {t("b_cancel")}
            </button>
          </div>
        </form>
      </Collapse>
    </div>
  );
}
