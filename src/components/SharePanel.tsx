"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Share2, X } from "lucide-react";
import Spinner from "@/components/Spinner";
import { canShareFiles, canvasToBlob, downloadBlob, shareBlob } from "@/lib/shareCard";
import { useT } from "@/lib/i18n";

type Props = {
  open: boolean;
  onClose: () => void;
  /** Dibuja la tarjeta 9:16; se llama cada vez que se abre el panel. */
  build: () => Promise<HTMLCanvasElement>;
  filename: string;
  title: string;
};

/** Vista única (sin modales anidados) con la tarjeta lista para Stories. */
export default function SharePanel({ open, onClose, build, filename, title }: Props) {
  const { t } = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const blob = useRef<Blob | null>(null);
  const sharing = useRef(false); // un doble toque no abre dos veces la hoja de compartir
  const buildRef = useRef(build);
  buildRef.current = build;
  const [canShare, setCanShare] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setFailed(false);
    buildRef
      .current()
      .then(canvasToBlob)
      .then((b) => {
        if (cancelled) return;
        blob.current = b;
        objectUrl = URL.createObjectURL(b);
        setUrl(objectUrl);
        setCanShare(canShareFiles(b, filename));
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, filename]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return mounted ? createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-40 flex flex-col items-center overflow-y-auto bg-bg px-5 pb-8 pt-[max(1rem,env(safe-area-inset-top))]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <div className="flex w-full max-w-sm items-center justify-between">
            <p className="eyebrow">{title}</p>
            <button
              onClick={onClose}
              aria-label={t("close")}
              className="-mr-2 flex h-10 w-10 items-center justify-center text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
            >
              <X strokeWidth={1.5} className="h-5 w-5" />
            </button>
          </div>

          <motion.div
            className="relative mt-3 w-full max-w-[min(24rem,calc((100dvh-12rem)*9/16))] flex-none"
            initial={{ opacity: 0, y: 28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 340, damping: 30 }}
          >
            <div className="aspect-[9/16] w-full overflow-hidden rounded-[4px] bg-surface ring-1 ring-white/10">
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt={title} className="h-full w-full object-cover" />
              ) : failed ? (
                <p className="flex h-full items-center justify-center px-6 text-center text-sm text-muted">{t("share_error")}</p>
              ) : (
                <div aria-busy className="shimmer flex h-full w-full flex-col items-center justify-center gap-3 text-sm text-muted">
                  <Spinner size={22} />
                  {t("share_preparing")}
                </div>
              )}
            </div>
          </motion.div>

          <div className="mt-5 flex w-full max-w-sm gap-2">
            <button
              disabled={!url}
              onClick={() => blob.current && downloadBlob(blob.current, filename)}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[4px] bg-accent text-[15px] font-medium text-bg transition-[filter,transform,opacity] hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
            >
              <Download strokeWidth={1.5} className="h-4 w-4" />
              {t("share_download")}
            </button>
            {canShare && (
              <button
                onClick={async () => {
                  if (!blob.current || sharing.current) return;
                  sharing.current = true;
                  await shareBlob(blob.current, filename, title);
                  sharing.current = false;
                }}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-[4px] border border-white/15 text-[15px] text-fg transition-[border-color,transform] hover:border-white/30 active:scale-[0.98]"
              >
                <Share2 strokeWidth={1.5} className="h-4 w-4" />
                {t("share_send")}
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  ) : null;
}
