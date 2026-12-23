/** Alturas del logo, relativas a la más alta. */
const BARS = [0.76, 1, 0.86, 0.68];

/** Indicador chico de espera: los lomos del logo en ola. Hereda el color vía `currentColor`. */
export default function Spinner({
  size = 16,
  className = "text-accent",
  label,
}: {
  size?: number;
  className?: string;
  label?: string;
}) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ height: size, gap: Math.max(1.5, size * 0.11) }}
      className={`inline-flex shrink-0 items-end ${className}`}
    >
      {BARS.map((h, i) => (
        <span
          key={i}
          className="ld-mini block rounded-[0.5px] bg-current"
          style={{ "--i": i, height: `${h * 100}%`, width: Math.max(2, size * 0.19) } as React.CSSProperties}
        />
      ))}
    </span>
  );
}
