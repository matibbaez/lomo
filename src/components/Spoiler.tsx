"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";

/** Interruptor mínimo "Contiene spoilers". */
export function SpoilerToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  const { t } = useT();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex items-center gap-2.5 text-xs text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
    >
      <span
        className={`relative h-[14px] w-[26px] rounded-full border transition-colors duration-200 ${
          on ? "border-accent/60 bg-accent/20" : "border-white/20"
        }`}
      >
        <span
          className={`absolute top-1/2 h-[8px] w-[8px] -translate-y-1/2 rounded-full transition-[left,background-color] duration-200 ${
            on ? "left-[14px] bg-accent" : "left-[3px] bg-muted"
          }`}
        />
      </span>
      {t("sp_toggle")}
    </button>
  );
}

/** Difumina el contenido hasta que se toca "Ver spoiler". Sin `active`, lo muestra tal cual. */
export default function Spoiler({ active, children }: { active: boolean; children: React.ReactNode }) {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  const hidden = active && !shown;
  return (
    <div className="relative">
      <div aria-hidden={hidden} className={`transition-[filter] duration-300 ${hidden ? "pointer-events-none select-none blur-sm" : ""}`}>
        {children}
      </div>
      {hidden && (
        <button
          type="button"
          onClick={() => setShown(true)}
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="tag bg-[#111110]/80 text-fg transition-[border-color,transform] hover:border-white/30 active:scale-[0.98]">
            {t("sp_show")}
          </span>
        </button>
      )}
    </div>
  );
}
