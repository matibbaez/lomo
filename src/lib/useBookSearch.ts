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

/** Búsqueda instantánea (debounce) en el idioma activo + fallback de portadas. */
export function useBookSearch(query: string, delay = 350) {
  const { lang } = useShelf();
  const [state, setState] = useState<State>({ results: [], loading: false, error: false, settled: "" });
  const [nonce, setNonce] = useState(0);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const q = query.trim();
  const key = `${lang}:${q}`;

  useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState((s) => ({ ...s, loading: true, error: false }));
      try {
        const results = await searchBooks(q, lang, ctrl.signal);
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
