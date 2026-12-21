"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ScanLine } from "lucide-react";
import Cover from "@/components/Cover";
import { findByIsbn } from "@/lib/books";
import { actions, useShelf } from "@/lib/store";
import { bookHref, type Book } from "@/lib/types";
import { useT } from "@/lib/i18n";

type Phase = "idle" | "scanning" | "looking" | "found" | "notfound" | "denied" | "error";

const REGION = "isbn-scanner";

export default function Scanner({ onText }: { onText: () => void }) {
  const { t } = useT();
  const [phase, setPhase] = useState<Phase>("idle");
  const [book, setBook] = useState<Book | null>(null);
  const [code, setCode] = useState("");
  const [runKey, setRunKey] = useState(0);
  const [touch, setTouch] = useState(false);
  const { library } = useShelf();
  const auto = useRef(false);

  const start = useCallback(() => {
    setBook(null);
    setPhase("scanning");
    setRunKey((k) => k + 1);
  }, []);

  // En celular arranca solo; en desktop espera un toque.
  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    setTouch(coarse);
    if (coarse && !auto.current) {
      auto.current = true;
      start();
    }
  }, [start]);

  useEffect(() => {
    if (runKey === 0) return;
    let cancelled = false;
    const ctrl = new AbortController();
    let scanner: import("html5-qrcode").Html5Qrcode | null = null;
    let started: Promise<unknown> = Promise.resolve();

    const onDecoded = async (text: string) => {
      if (cancelled || !/^(978|979)\d{10}$/.test(text)) return; // EAN-13 de libro
      cancelled = true;
      navigator.vibrate?.(50);
      setCode(text);
      setPhase("looking");
      try {
        await scanner?.stop();
      } catch {
        /* ya detenido */
      }
      try {
        const found = await findByIsbn(text, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setBook(found);
        setPhase(found ? "found" : "notfound");
      } catch {
        if (!ctrl.signal.aborted) setPhase("error");
      }
    };

    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (cancelled) return;
      scanner = new Html5Qrcode(REGION, {
        formatsToSupport: [Html5QrcodeSupportedFormats.EAN_13],
        useBarCodeDetectorIfSupported: true,
        verbose: false,
      });
      started = scanner
        .start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 280, height: 130 } },
          onDecoded,
          undefined,
        )
        .catch(() => {
          if (!cancelled) setPhase("denied");
        });
    })();

    return () => {
      cancelled = true;
      ctrl.abort();
      started.then(async () => {
        try {
          if (scanner?.isScanning) await scanner.stop();
          scanner?.clear();
        } catch {
          /* nada que detener */
        }
      });
    };
  }, [runKey]);

  const status = book ? library[book.id]?.status : undefined;
  const viewing = phase === "scanning" || phase === "looking";

  return (
    <div className="mt-8">
      {phase === "idle" && (
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-[3px] border border-line bg-surface px-6 text-center">
          <ScanLine strokeWidth={1.5} className="h-8 w-8 text-muted" />
          <p className="mt-3 max-w-xs text-sm text-muted">
            {t("sc_hint")}
          </p>
          <button
            onClick={start}
            className="mt-5 h-10 rounded-[4px] bg-accent px-5 text-[13px] font-medium text-bg transition-transform active:scale-[0.98]"
          >
            {t("sc_activate")}
          </button>
        </div>
      )}

      {viewing && (
        <>
          <div className="relative overflow-hidden rounded-[3px] border border-line bg-surface">
            <div id={REGION} className="aspect-[4/3] w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
            {phase === "looking" && (
              <div className="absolute inset-0 flex items-center justify-center bg-bg/70 text-sm">
                {t("sc_looking", { code })}
              </div>
            )}
          </div>
          <p className="mt-4 text-sm text-muted">{t("sc_keep")}</p>
        </>
      )}

      {phase === "found" && book && (
        <div className="flex flex-col items-center sm:flex-row sm:items-start sm:gap-8">
          <div className="w-40 shrink-0 sm:w-44">
            <Cover src={book.coverUrl} alt={book.title} title={book.title} author={book.author} />
          </div>
          <div className="mt-6 w-full min-w-0 sm:mt-0">
            <p className="font-serif text-3xl leading-tight">{book.title}</p>
            <p className="mt-1 text-muted">
              {book.author}
              {book.year ? ` · ${book.year}` : ""}
            </p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <BigButton active={status === "want"} label={t("st_want")} onClick={() => actions.setStatus(book, "want")} />
              <BigButton active={status === "read"} label={t("st_read")} onClick={() => actions.setStatus(book, "read")} />
            </div>
            <div className="mt-5 flex items-center gap-6 text-sm">
              <Link href={bookHref(book.id)} className="text-muted underline decoration-white/25 underline-offset-4 hover:text-fg">
                {t("sc_sheet")}
              </Link>
              <button onClick={start} className="text-muted transition-colors hover:text-fg">
                {t("sc_another")}
              </button>
            </div>
          </div>
        </div>
      )}

      {(phase === "notfound" || phase === "error" || phase === "denied") && (
        <div className="rounded-[3px] border border-line bg-surface px-6 py-10 text-center">
          <p className="font-serif text-2xl">
            {phase === "denied" ? t("sc_denied") : phase === "error" ? t("sc_error") : t("sc_notfound")}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
            {phase === "denied" ? t("sc_denied_d") : phase === "notfound" ? t("sc_notfound_d", { code }) : t("sc_error_d")}
          </p>
          <div className="mt-6 flex justify-center gap-6 text-sm">
            {phase !== "denied" && (
              <button onClick={start} className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg">
                {t("sc_another")}
              </button>
            )}
            {phase === "denied" && (
              <button onClick={start} className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg">
                {t("sc_retry")}
              </button>
            )}
            <button onClick={onText} className="text-muted transition-colors hover:text-fg">
              {t("sc_by_text")}
            </button>
          </div>
        </div>
      )}

      {!touch && phase !== "found" && (
        <p className="mt-4 text-sm text-muted">
          {t("sc_desktop_a")}{" "}
          <button onClick={onText} className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg">
            {t("sc_desktop_b")}
          </button>
          {t("sc_desktop_c")}
        </p>
      )}
    </div>
  );
}

function BigButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-14 items-center justify-center gap-2 rounded-[4px] border text-[15px] transition-[color,border-color,background-color,transform] active:scale-[0.98] ${
        active ? "border-accent text-accent" : "border-white/15 text-fg hover:border-white/30"
      }`}
    >
      {active ? <Check strokeWidth={1.5} className="h-4 w-4" /> : <span aria-hidden>+</span>}
      {label}
    </button>
  );
}
