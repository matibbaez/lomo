"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ScanLine } from "lucide-react";
import Cover from "@/components/Cover";
import { findByIsbn } from "@/lib/books";
import { SCAN_BOX, createEanDecoder, cropFor } from "@/lib/barcode";
import ShelfButtons from "./ShelfButtons";
import { useShelf } from "@/lib/store";
import { bookHref, displayTitle, type Book } from "@/lib/types";
import { useT } from "@/lib/i18n";

type Phase = "idle" | "scanning" | "looking" | "found" | "notfound" | "denied" | "error";

/** Lo que se muestra debajo del recuadro: confirma que el lector está corriendo. */
type Status = { frames: number; size: string; read?: string };

const SCAN_EVERY_MS = 120;

export default function Scanner({ onText }: { onText: () => void }) {
  const { t } = useT();
  const [phase, setPhase] = useState<Phase>("idle");
  const [book, setBook] = useState<Book | null>(null);
  const [code, setCode] = useState("");
  const [runKey, setRunKey] = useState(0);
  const [touch, setTouch] = useState(false);
  const { library } = useShelf();
  const auto = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status | null>(null);

  const start = useCallback(() => {
    setBook(null);
    setStatus(null);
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | null = null;
    const ctrl = new AbortController();
    const stopCamera = () => {
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };

    const lookUp = async (text: string) => {
      navigator.vibrate?.(50);
      setCode(text);
      setPhase("looking");
      stopCamera();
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
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const video = videoRef.current;
        if (cancelled || !video) return media.getTracks().forEach((track) => track.stop());
        stream = media;
        video.srcObject = media;
        await video.play();
      } catch {
        if (!cancelled) setPhase("denied");
        return;
      }

      let decode: Awaited<ReturnType<typeof createEanDecoder>>;
      try {
        decode = await createEanDecoder();
      } catch {
        if (!cancelled) setPhase("error");
        return;
      }

      const canvas = document.createElement("canvas");
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      let frames = 0;
      let read: string | undefined;

      const tick = async () => {
        const video = videoRef.current;
        if (cancelled || !video || !pen) return;
        const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = video;
        if (vw && vh && cw && ch) {
          frames += 1;
          // Cada tres cuadros se mira todo el visor, por si el código quedó fuera del recuadro.
          const crop = cropFor(vw, vh, cw, ch, frames % 3 ? SCAN_BOX : { width: 1, height: 1 });
          canvas.width = crop.width;
          canvas.height = crop.height;
          pen.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
          const text = await decode(canvas);
          if (cancelled) return;
          if (text) read = text;
          setStatus({ frames, size: `${vw}×${vh}`, read });
          if (text && /^(978|979)\d{10}$/.test(text)) return void lookUp(text); // EAN-13 de libro
        }
        timer = setTimeout(tick, SCAN_EVERY_MS);
      };
      void tick();
    })();

    return () => {
      cancelled = true;
      ctrl.abort();
      stopCamera();
    };
  }, [runKey]);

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
            <video ref={videoRef} autoPlay muted playsInline className="block aspect-[4/3] w-full object-cover" />
            <div
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[3px] border border-fg/80 shadow-[0_0_0_999px_rgba(17,17,16,0.45)]"
              style={{ width: `${SCAN_BOX.width * 100}%`, height: `${SCAN_BOX.height * 100}%` }}
            />
            {phase === "looking" && (
              <div className="absolute inset-0 flex items-center justify-center bg-bg/70 text-sm">
                {t("sc_looking", { code })}
              </div>
            )}
          </div>
          <p role="status" className="mt-3 text-xs tabular-nums text-muted">
            {!status
              ? t("sc_opening")
              : status.read
                ? t(/^(978|979)\d{10}$/.test(status.read) ? "sc_read" : "sc_read_other", { code: status.read })
                : t("sc_searching", { frames: status.frames, size: status.size })}
          </p>
          <p className="mt-2 text-sm text-muted">{t("sc_keep")}</p>
        </>
      )}

      {phase === "found" && book && (
        <div className="flex flex-col items-center sm:flex-row sm:items-start sm:gap-8">
          <div className="w-40 shrink-0 sm:w-44">
            <Cover src={book.coverUrl} alt={displayTitle(book)} title={displayTitle(book)} author={book.author} />
          </div>
          <div className="mt-6 w-full min-w-0 sm:mt-0">
            <p className="font-serif text-3xl leading-tight">{displayTitle(book)}</p>
            <p className="mt-1 text-muted">
              {book.author}
              {book.year ? ` · ${book.year}` : ""}
            </p>
            <ShelfButtons big book={book} entry={library[book.id]} t={t} />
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

