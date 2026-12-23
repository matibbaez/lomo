import Logo from "@/components/Logo";

/** Indicador chico de espera: el logo respirando. Hereda el color vía `currentColor`. */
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
      className={`inline-flex shrink-0 ${className}`}
    >
      <Logo mono className="breathe w-auto" style={{ height: size }} />
    </span>
  );
}
