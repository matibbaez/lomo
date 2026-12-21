/** Círculo fino que gira. Hereda el color vía `currentColor` (por defecto, terracota). */
export default function Spinner({
  size = 16,
  className = "text-accent",
  label,
}: {
  size?: number | string;
  className?: string;
  label?: string;
}) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 animate-spin rounded-full border border-current border-t-transparent ${className}`}
    />
  );
}
