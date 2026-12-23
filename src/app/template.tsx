"use client";

import { motion } from "framer-motion";

/** Entrada suave en cada cambio de ruta (el template se vuelve a montar al navegar). */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
