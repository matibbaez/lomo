"use client";

import { useEffect, useState } from "react";
import Collapse from "@/components/Collapse";
import Spinner from "@/components/Spinner";
import { cleanSynopsis, getDescription, translateToSpanish, type Description } from "@/lib/books";
import { useT } from "@/lib/i18n";
import { actions, useShelf } from "@/lib/store";
import type { Book, LibraryEntry } from "@/lib/types";
import { LIMITS } from "@/lib/validate";

const trKey = (id: string) => `shelf:tr:${id}`;
const link = "text-sm text-muted underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg";

/**
 * Sinopsis cerrada por defecto y con aviso de spoilers. Recién al abrirla se busca; lo que se
 * encuentra o traduce en español queda guardado en la biblioteca para la próxima visita.
 */
export default function SynopsisSection({ book, entry }: { book: Book; entry?: LibraryEntry }) {
  const { t, lang } = useT();
  const { hideSynopsis } = useShelf();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Description | null | undefined>(); // undefined = buscando
  const [nonce, setNonce] = useState(0);
  const [trState, setTrState] = useState<"idle" | "loading" | "error">("idle");
  const [translated, setTranslated] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");

  // Traducción hecha antes de que el libro estuviera en la biblioteca.
  useEffect(() => {
    const local = window.localStorage.getItem(trKey(book.id));
    setTranslated(local);
    if (local && entry && !entry.synopsisEs) actions.setSynopsisEs(book.id, cleanSynopsis(local));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, !!entry]);

  const saved = lang === "es" ? (entry?.synopsisEs ?? translated) : null;
  const known = book.customSynopsis ?? saved;

  useEffect(() => {
    if (!open || known) return;
    const ctrl = new AbortController();
    setFound(undefined);
    // Tope de 8 s: si los servicios no responden no se queda colgado.
    const cap = setTimeout(() => {
      setFound(null);
      ctrl.abort();
    }, 8000);
    getDescription(book, lang, ctrl.signal).catch(() => undefined).then((d) => {
      clearTimeout(cap);
      if (ctrl.signal.aborted) return;
      setFound(d ?? null);
      if (d?.native && lang === "es") actions.setSynopsisEs(book.id, d.text);
    });
    return () => {
      clearTimeout(cap);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, book.id, book.title, lang, nonce, !!known]);

  const translate = async () => {
    if (!found) return;
    setTrState("loading");
    try {
      const text = await translateToSpanish(found.text);
      window.localStorage.setItem(trKey(book.id), text);
      actions.setSynopsisEs(book.id, text);
      setTranslated(text);
      setTrState("idle");
    } catch {
      setTrState("error");
    }
  };

  const save = () => {
    actions.ensure(book);
    actions.updateBook(book.id, { customSynopsis: draft.trim() || undefined });
    setWriting(false);
  };
  const edit = () => {
    setDraft(book.customSynopsis ?? "");
    setWriting(true);
  };

  if (hideSynopsis) {
    return (
      <p className="mt-10 text-sm text-muted">
        {t("sy_hidden")}{" "}
        <button onClick={() => actions.setHideSynopsis(false)} className={link}>
          {t("sy_unhide")}
        </button>
      </p>
    );
  }

  const text = known ? cleanSynopsis(known) : found?.text;

  return (
    <section className="mt-10">
      <h2 className="eyebrow">{t("b_synopsis")}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="text-sm text-fg underline decoration-white/25 underline-offset-4 transition-transform hover:decoration-fg active:scale-[0.98]"
        >
          {open ? t("sy_close") : t("sy_open")}
        </button>
        {!open && <span className="tag">{t("sy_warning")}</span>}
      </div>

      <Collapse show={open}>
        <div className="pt-4">
          {writing ? (
            <>
              <textarea
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={5}
                maxLength={LIMITS.synopsis}
                placeholder={t("b_synopsis_ph")}
                className="bare-input w-full resize-y border-0 border-l border-white/20 bg-transparent py-1 pl-4 leading-relaxed placeholder:text-muted/50"
              />
              <div className="mt-3 flex gap-5 text-sm">
                <button onClick={save} className="text-accent transition-transform active:scale-[0.98]">
                  {t("b_save")}
                </button>
                <button onClick={() => setWriting(false)} className="text-muted hover:text-fg">
                  {t("b_cancel")}
                </button>
              </div>
            </>
          ) : text ? (
            <>
              <p className="whitespace-pre-line leading-relaxed text-muted">{text}</p>
              {(book.customSynopsis || (saved && translated)) && (
                <p className="mt-2 text-xs text-muted">{book.customSynopsis ? t("b_own_synopsis") : t("b_translated")}</p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
                {lang === "es" && !known && found && !found.native && (
                  <button onClick={translate} disabled={trState === "loading"} className={`${link} inline-flex items-center gap-2 disabled:opacity-60`}>
                    {trState === "loading" && <Spinner size={13} />}
                    {trState === "loading" ? t("b_translating") : t("b_translate")}
                  </button>
                )}
                {book.customSynopsis && (
                  <button onClick={edit} className={link}>
                    {t("b_edit_synopsis")}
                  </button>
                )}
              </div>
              {trState === "error" && <p className="mt-2 text-sm text-muted">{t("b_translate_err")}</p>}
            </>
          ) : found === undefined ? (
            <p className="py-2">
              <Spinner size={20} label={t("loading")} />
            </p>
          ) : (
            <>
              <p className="text-sm text-muted">{t("b_no_synopsis")}</p>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <button onClick={() => setNonce((n) => n + 1)} className={link}>
                  {t("retry")}
                </button>
                <button onClick={edit} className={link}>
                  {t("b_write_synopsis")}
                </button>
              </div>
            </>
          )}
          <button onClick={() => actions.setHideSynopsis(true)} className="mt-4 block text-xs text-muted/70 transition-colors hover:text-fg">
            {t("sy_hide")}
          </button>
        </div>
      </Collapse>
    </section>
  );
}
