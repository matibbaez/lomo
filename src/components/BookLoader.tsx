"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const SOFT = [0.22, 1, 0.36, 1] as const; // entrada
const EDITORIAL = [0.65, 0, 0.35, 1] as const; // regla

const HIDDEN = { opacity: 0, y: 6, scaleY: 0.7 };
const SHOWN = { opacity: 1, y: 0, scaleY: 1 };

/**
 * Loader editorial de Lomo: tres lomos que se elevan en cascada y respiran,
 * wordmark en Newsreader y una regla terracota que se desliza.
 * Solo usa transform/opacity para no trabarse nunca.
 */
export default function BookLoader({
  label,
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  // El servidor no conoce la preferencia: se anima recién montado, así no hay desajuste de hidratación.
  const [go, setGo] = useState(false);
  useEffect(() => setGo(true), []);
  const reduce = go && !!prefersReduced;
  // Con "reducir movimiento" solo cambia la opacidad: nada se desplaza ni escala.
  const move = (delay: number, duration: number) =>
    reduce ? { opacity: { duration, delay }, default: { duration: 0 } } : { duration, delay, ease: SOFT };

  return (
    <div
      role="status"
      aria-label={label ?? "Cargando"}
      className={`flex flex-col items-center justify-center ${className}`}
    >
      {/* Lomos: entran uno tras otro y después respiran apenas */}
      <div className="mb-5 flex items-end gap-[5px]" aria-hidden>
        {[22, 30, 25].map((h, i) => (
          <motion.span
            key={i}
            style={{ height: h, transformOrigin: "bottom" }}
            className="block w-[5px]"
            initial={HIDDEN}
            animate={go ? SHOWN : HIDDEN}
            transition={move(i * 0.08, 0.55)}
          >
            <motion.span
              className="block h-full w-full rounded-[1px] bg-[#D96B43]"
              style={{ transformOrigin: "bottom" }}
              animate={go ? (reduce ? { opacity: [1, 0.6, 1] } : { opacity: [1, 0.62, 1], scaleY: [1, 0.94, 1] }) : undefined}
              transition={{ duration: 2.4, delay: 0.7 + i * 0.16, repeat: Infinity, ease: "easeInOut" }}
            />
          </motion.span>
        ))}
      </div>

      {/* Wordmark */}
      <motion.span
        className="font-serif text-[22px] tracking-[-0.02em] text-[#F2EFE9]"
        style={{ fontFamily: "var(--font-newsreader), Newsreader, Georgia, serif" }}
        initial={{ opacity: 0, y: 4 }}
        animate={go ? { opacity: 1, y: 0 } : { opacity: 0, y: 4 }}
        transition={move(0.3, 0.5)}
      >
        Lomo
      </motion.span>

      {/* Regla fina tipo marcapáginas */}
      <motion.div
        className="relative mt-4 h-[1.5px] w-24 overflow-hidden bg-[#262421]"
        initial={{ opacity: 0 }}
        animate={{ opacity: go ? 1 : 0 }}
        transition={{ duration: 0.4, delay: 0.4 }}
      >
        <motion.div
          className="absolute inset-y-0 left-0 w-1/2 bg-[#D96B43]"
          initial={{ x: "-100%" }}
          animate={go ? (reduce ? { x: "50%", opacity: [0.3, 0.9, 0.3] } : { x: "200%" }) : { x: "-100%" }}
          transition={{ duration: 1.5, delay: 0.4, repeat: Infinity, ease: EDITORIAL }}
        />
      </motion.div>

      {label && (
        <motion.p
          className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#9E9A93]"
          initial={{ opacity: 0 }}
          animate={{ opacity: go ? 1 : 0 }}
          transition={{ duration: 0.4, delay: 0.55 }}
        >
          {label}
        </motion.p>
      )}
    </div>
  );
}
