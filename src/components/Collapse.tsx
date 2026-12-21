"use client";

import { AnimatePresence, motion } from "framer-motion";

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Muestra/oculta con altura animada. El espaciado va adentro (padding), no afuera. */
export default function Collapse({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          key="collapse"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
