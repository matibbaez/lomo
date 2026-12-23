/** El logo de Lomo (el mismo del ícono de la app): cuatro lomos, uno en terracota. */
export default function Logo({ className, style, mono }: { className?: string; style?: React.CSSProperties; mono?: boolean }) {
  const bar = mono ? "currentColor" : "#F2EFE9";
  return (
    <svg viewBox="0 0 292 250" className={className} style={style} aria-hidden focusable="false">
      <rect x="0" y="60" width="52" height="190" fill={bar} />
      <rect x="80" y="0" width="52" height="250" fill={bar} />
      <rect x="160" y="35" width="52" height="215" fill={mono ? "currentColor" : "#D96B43"} />
      <rect x="240" y="80" width="52" height="170" fill={bar} />
    </svg>
  );
}

/** Logo + nombre: "Lomo" nunca va solo. Los lomos apoyan en la línea de base de la palabra. */
export function Wordmark() {
  return (
    <span className="flex items-end gap-2.5 font-serif text-2xl leading-none tracking-[-0.02em]">
      <Logo className="mb-[3px] h-[18px] w-auto shrink-0" />
      Lomo
    </span>
  );
}
