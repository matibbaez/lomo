"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import { googleCover } from "@/lib/books";
import { safeCoverUrl } from "@/lib/validate";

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

const TIMEOUT_MS = 2500;

/** Portadas locales (/public/covers): ya están en el servidor, no necesitan skeleton. */
const isLocal = (s?: string) => !!s && s.startsWith("/covers/");

// Memoria de la sesión: al cambiar de pestaña no se vuelve a arrancar de cero.
const ready = new Set<string>();
const broken = new Set<string>();

/**
 * Portada 2/3. Espera como mucho 2,5 s con un skeleton; si no llegó, muestra la tarjeta
 * tipográfica (y si la imagen aparece después, entra con fade). Si falla, prueba Google Books.
 */
export default function Cover(props: Props) {
  const src = safeCoverUrl(props.src);
  return <CoverImage key={src ?? "sin-portada"} {...props} src={src} />;
}

function CoverImage({ src, alt, title, author, selected, depth = "base", className = "" }: Props) {
  const [cur, setCur] = useState(src && !broken.has(src) ? src : undefined);
  const [loaded, setLoaded] = useState(() => !!cur && (isLocal(cur) || ready.has(cur)));
  const [gaveUp, setGaveUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tried = useRef(false);

  const tryGoogle = useCallback(() => {
    setCur(undefined);
    if (tried.current || !title) return setGaveUp(true);
    tried.current = true;
    googleCover(title, author).then((url) => {
      if (url && url !== src && !broken.has(url)) setCur(url);
      else setGaveUp(true);
    });
  }, [src, title, author]);

  useEffect(() => {
    if (!cur && !tried.current) tryGoogle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // El reloj corre recién cuando la portada está en pantalla (las de más abajo cargan lazy).
  useEffect(() => {
    const el = root.current;
    if (!el || loaded || gaveUp) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([hit]) => {
      if (hit.isIntersecting && !timer) timer = setTimeout(() => setGaveUp(true), TIMEOUT_MS);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, [loaded, gaveUp]);

  const done = (img: HTMLImageElement) => {
    const url = img.getAttribute("src")!;
    if (img.naturalWidth < 10 || img.naturalHeight < 10) {
      broken.add(url);
      tryGoogle();
    } else {
      ready.add(url);
      setLoaded(true);
    }
  };

  return (
    <div
      ref={root}
      className={`relative aspect-[2/3] w-full overflow-hidden rounded-[3px] bg-surface [container-type:inline-size] transition-[transform,box-shadow] duration-300 ease-out ${
        depth === "deep"
          ? "shadow-[0_28px_60px_-18px_rgba(0,0,0,0.9)]"
          : "shadow-[0_10px_28px_-8px_rgba(0,0,0,0.65)] group-hover:-translate-y-0.5 group-hover:shadow-[0_14px_24px_-8px_rgba(0,0,0,0.8)]"
      } ${selected ? "ring-2 ring-accent" : ""} ${className}`}
    >
      {/* Respaldo tipográfico: queda debajo hasta que la imagen llega */}
      {!loaded &&
        (title ? (
          // En miniatura (ranking) va centrado y con cuerpo mínimo, para que se pueda leer.
          <div className="absolute inset-0 flex flex-col justify-between p-[10cqw] @max-[64px]:items-center @max-[64px]:justify-center @max-[64px]:gap-1 @max-[64px]:text-center" role="img" aria-label={alt}>
            <p className="line-clamp-5 max-w-full break-words font-serif text-[13cqw] leading-[1.15] text-fg @max-[64px]:line-clamp-4 @max-[64px]:text-[8px]">{title}</p>
            {author && <p className="line-clamp-2 max-w-full break-words font-sans text-[8cqw] leading-tight text-muted @max-[64px]:line-clamp-1 @max-[64px]:text-[7px]">{author}</p>}
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted/50">
            <BookOpen strokeWidth={1.5} className="h-6 w-6" aria-hidden />
          </div>
        ))}

      {!loaded && !gaveUp && cur && <div aria-hidden className="absolute inset-0 bg-surface"><div className="shimmer h-full w-full" /></div>}

      {cur && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={cur}
          ref={(img) => {
            // Ya estaba en caché del navegador (o cargó antes de hidratar).
            if (img && !loaded && img.complete && img.naturalWidth >= 10) done(img);
          }}
          src={cur}
          alt={alt}
          draggable={false}
          loading={isLocal(cur) ? "eager" : "lazy"}
          decoding="async"
          onLoad={(e) => done(e.currentTarget)}
          onError={() => {
            broken.add(cur);
            tryGoogle();
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      )}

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
