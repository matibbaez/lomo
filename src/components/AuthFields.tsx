"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useT } from "@/lib/i18n";

export const authInput =
  "bare-input w-full border-b border-white/15 bg-transparent py-3 text-base text-fg placeholder:text-muted/50 transition-colors focus:border-fg/60";

export const PASSWORD_RULES = [
  { key: "lg_rule_len", test: (p: string) => p.length >= 8 },
  { key: "lg_rule_upper", test: (p: string) => /\p{Lu}/u.test(p) },
  { key: "lg_rule_num", test: (p: string) => /\d/.test(p) },
] as const;

export const isStrongPassword = (p: string) => PASSWORD_RULES.every((r) => r.test(p));

/** Mensaje debajo de un campo. */
export function FieldError({ id, children }: { id: string; children?: string | null }) {
  return children ? (
    <p id={id} role="alert" className="mt-2 border-l border-accent/60 pl-3 text-sm text-fg">
      {children}
    </p>
  ) : null;
}

/** Contraseña con ojito para verla. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  error?: string | null;
}) {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div>
      <div className="relative">
        <input
          type={shown ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          maxLength={72}
          placeholder={label}
          aria-label={label}
          aria-invalid={!!error}
          aria-describedby={error ? id : undefined}
          className={`${authInput} pr-10`}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? t("lg_hide") : t("lg_show")}
          aria-pressed={shown}
          className="absolute right-0 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-end text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
        >
          <Icon strokeWidth={1.5} className="h-[18px] w-[18px]" />
        </button>
      </div>
      <FieldError id={id}>{error}</FieldError>
    </div>
  );
}

export function PasswordRules({ password }: { password: string }) {
  const { t } = useT();
  return (
    <ul className="-mt-2 grid gap-1.5" aria-label={t("lg_rules")}>
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password);
        return (
          <li key={r.key} className={`flex items-center gap-2 text-xs transition-colors ${ok ? "text-fg" : "text-muted"}`}>
            <span aria-hidden className={`h-1.5 w-1.5 rounded-full transition-colors duration-200 ${ok ? "bg-accent" : "bg-white/20"}`} />
            {t(r.key)}
          </li>
        );
      })}
    </ul>
  );
}
