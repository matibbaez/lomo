"use client";

import { useCallback, useEffect, useState } from "react";
import { fillMissingCovers, searchBooks } from "./books";
import { useShelf } from "./store";
import type { Book } from "./types";

type State = {
  results: Book[];
  loading: boolean;
  error: boolean;
  /** Query a la que corresponden los resultados */
  settled: string;
};

/** Consultas recientes: borrar una letra o volver atrás no repite la búsqueda. */
const recent = new Map<string, Book[]>();
const remember = (key: string, results: Book[]) => {
  recent.delete(key);
  recent.set(key, results);
  if (recent.size > 30) recent.delete(recent.keys().next().value!);
};

/** Búsqueda instantánea (debounce) en el idioma activo + fallback de portadas. */
export function useBookSearch(query: string, delay = 300) {
  const { lang } = useShelf();
  const [state, setState] = useState<State>({ results: [], loading: false, error: false, settled: "" });
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const q = query.trim();
  const key = `${lang}:${q.toLowerCase()}`;

  useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const cached = recent.get(key);
    if (cached) {
      setState({ results: cached, loading: false, error: false, settled: key });
      return;
    }
    const t = setTimeout(async () => {
      setState((s) => ({ ...s, loading: true, error: false }));
      try {
        const results = await searchBooks(q, lang, ctrl.signal);
        remember(key, results);
        setState({ results, loading: false, error: false, settled: key });
        fillMissingCovers(
          results,
          (id, coverUrl) =>
            setState((s) => ({
              ...s,
              results: s.results.map((b) => (b.id === id ? { ...b, coverUrl } : b)),
            })),
          ctrl.signal,
        );
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        setState({ results: [], loading: false, error: true, settled: key });
      }
    }, delay);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, lang, key, delay, nonce]);

  if (q.length < 2) return { results: [], loading: false, error: false, searched: false, retry };
  return { ...state, searched: state.settled === key, retry };
}
