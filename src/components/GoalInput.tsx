"use client";

/**
 * Campo de meta anual: solo entran dígitos (hasta 3). Signos, decimales, "e" y pegados
 * raros se frenan antes de escribirse.
 */
export default function GoalInput({
  value,
  onChange,
  label,
  invalid,
  describedBy,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={1}
      max={365}
      step={1}
      value={value}
      onKeyDown={(e) => ["e", "E", "+", "-", ".", ","].includes(e.key) && e.preventDefault()}
      onPaste={(e) => !/^\d{1,3}$/.test(e.clipboardData.getData("text").trim()) && e.preventDefault()}
      onChange={(e) => /^\d{0,3}$/.test(e.target.value) && onChange(e.target.value)}
      onWheel={(e) => e.currentTarget.blur()} // la rueda del mouse no cambia el número sin querer
      aria-label={label}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      className={`[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${className ?? ""}`}
    />
  );
}
