"use client";

import { motion, type Variants } from "framer-motion";
import Cover from "@/components/Cover";
import type { Book } from "@/lib/types";
import { displayTitle } from "@/lib/types";

const spring = { type: "spring", stiffness: 260, damping: 24 } as const;

/** Geometría del abanico: rotación en reposo / abierto, desplazamiento X y z-index. */
const SLOTS = {
  left: { rest: { rotate: -6, x: -14, y: 3 }, open: { rotate: -13, x: -34, y: 6 }, z: 1 },
  center: { rest: { rotate: 0, x: 0, y: 0 }, open: { rotate: 0, x: 0, y: -8 }, z: 3 },
  right: { rest: { rotate: 6, x: 14, y: 3 }, open: { rotate: 13, x: 34, y: 6 }, z: 2 },
} as const;

type SlotName = keyof typeof SLOTS;

/** Con menos de 3 libros se usan las posiciones que mantienen el equilibrio. */
const LAYOUT: Record<number, SlotName[]> = {
  0: ["left", "center", "right"],
  1: ["center"],
  2: ["left", "right"],
  3: ["left", "center", "right"],
};

const variantsFor = (name: SlotName): Variants => ({
  rest: { ...SLOTS[name].rest, transition: spring },
  open: { ...SLOTS[name].open, transition: spring },
});

/**
 * Hasta 3 portadas superpuestas en abanico. Debe vivir dentro de un `motion` padre con
 * `initial="rest" animate="rest" whileHover="open"` para que se abra al pasar el mouse.
 */
export default function CoverFan({ books }: { books: Book[] }) {
  const shown = books.slice(0, 3);
  const slots = LAYOUT[shown.length];
  const items: (Book | null)[] = shown.length ? shown : [null, null, null];

  return (
    <div className="relative h-[104px] w-[112px] shrink-0 sm:h-[120px] sm:w-[128px]" aria-hidden={shown.length === 0}>
      {items.map((b, i) => {
        const name = slots[i];
        return (
          <motion.div
            key={b?.id ?? `empty-${i}`}
            variants={variantsFor(name)}
            style={{ zIndex: SLOTS[name].z, originY: 1 }}
            className="absolute bottom-0 left-1/2 w-[58px] -translate-x-1/2 sm:w-[66px]"
          >
            {b ? (
              <Cover src={b.coverUrl} alt={displayTitle(b)} title={displayTitle(b)} author={b.author} />
            ) : (
              <div className="aspect-[2/3] w-full rounded-[3px] border border-dashed border-white/15 bg-white/[0.015]" />
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
