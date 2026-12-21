"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import { googleCover } from "@/lib/books";
import Spinner from "@/components/Spinner";

type Props = {
  src?: string;
  alt: string;
  /** Con título (y autor) se habilita el respaldo de Google Books y el placeholder editorial. */
  title?: string;
  author?: string;
  selected?: boolean;
  /** "deep": sombra más marcada para la portada protagonista (ficha). */
  depth?: "base" | "deep";
  className?: string;
};

type Stage = "primary" | "google" | "none";

const SLOW_MS = 3000;

/** Portadas locales (/public/covers): ya están en el servidor, no necesitan skeleton ni spinner. */
const isLocal = (s?: string) => !!s && s.startsWith("/covers/");

/**
 * Portada 2/3: skeleton + fade-in. Si la imagen falla, tarda demasiado o llega
 * vacía (naturalWidth < 10), prueba Google Books y por último un placeholder editorial.
 */
export default function Cover({ src, alt, title, author, selected, depth = "base", className = "" }: Props) {
  const [cur, setCur] = useState<string | undefined>(src);
  const [stage, setStage] = useState<Stage>(src ? "primary" : "none");
  const [loaded, setLoaded] = useState(isLocal(src));
  const token = useRef(0);

  const fallback = useCallback(
    (from: Stage, failed?: string) => {
      const mine = ++token.current;
      if (from !== "primary" || !title) {
        setStage("none");
        return;
      }
      setStage("google");
      setLoaded(false);
      googleCover(title, author).then((url) => {
        if (token.current !== mine) return;
        if (url && url !== failed) setCur(url);
        else setStage("none");
      });
    },
    [title, author],
  );

  // Cambió la portada que llega por props (p. ej. la completó Google Books).
  useEffect(() => {
    token.current++;
    setLoaded(isLocal(src));
    setCur(src);
    if (src) setStage("primary");
    else if (title) fallback("primary");
    else setStage("none");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  // Imagen lenta: no esperamos indefinidamente.
  useEffect(() => {
    if (loaded || stage === "none") return;
    const t = setTimeout(() => fallback(stage, cur), SLOW_MS);
    return () => clearTimeout(t);
  }, [loaded, stage, cur, fallback]);

  return (
    <div
      className={`relative aspect-[2/3] w-full overflow-hidden rounded-[3px] bg-surface [container-type:inline-size] transition-[transform,box-shadow] duration-300 ease-out ${
        depth === "deep"
          ? "shadow-[0_28px_60px_-18px_rgba(0,0,0,0.9)]"
          : "shadow-[0_10px_28px_-8px_rgba(0,0,0,0.65)] group-hover:-translate-y-0.5 group-hover:shadow-[0_14px_24px_-8px_rgba(0,0,0,0.8)]"
      } ${selected ? "ring-2 ring-accent" : ""} ${className}`}
    >
      {stage !== "none" && cur && (
        <>
          {!loaded && <Loading />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={cur}
            src={cur}
            alt={alt}
            draggable={false}
            loading={isLocal(cur) ? "eager" : undefined}
            decoding="async"
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              if (w < 10 || h < 10) fallback(stage, cur);
              else setLoaded(true);
            }}
            onError={() => fallback(stage, cur)}
            className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          />
        </>
      )}

      {stage === "google" && !cur && <Loading />}

      {stage === "none" &&
        (title ? (
          <div className="flex h-full w-full flex-col justify-between p-[10cqw]" role="img" aria-label={alt}>
            <p className="line-clamp-5 font-serif text-[13cqw] leading-[1.15] text-fg">{title}</p>
            {author && <p className="line-clamp-2 font-sans text-[8cqw] leading-tight text-muted">{author}</p>}
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted/50">
            <BookOpen strokeWidth={1.5} className="h-6 w-6" aria-hidden />
          </div>
        ))}

      {/* Borde interno + lomo: van por encima de la imagen */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[3px] ring-1 ring-inset ring-white/10 transition-shadow duration-300 group-hover:ring-white/25"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-[6px] bg-gradient-to-r from-white/10 via-transparent to-transparent"
      />
    </div>
  );
}

/** Skeleton + spinner fino centrado; el tamaño sigue al ancho de la portada. */
function Loading() {
  return (
    <div aria-hidden className="absolute inset-0 flex items-center justify-center shimmer">
      <Spinner size="clamp(12px, 14cqw, 22px)" className="text-muted/70" />
    </div>
  );
}
