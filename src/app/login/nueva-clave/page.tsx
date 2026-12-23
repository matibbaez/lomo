"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FieldError, PasswordField, PasswordRules, isStrongPassword } from "@/components/AuthFields";
import { Wordmark } from "@/components/Logo";
import Spinner from "@/components/Spinner";
import { useT, type Key } from "@/lib/i18n";
import { actions } from "@/lib/store";
import { getSupabase } from "@/lib/supabase/client";

/** Destino del enlace de recuperación: `/auth/callback` ya dejó la sesión abierta. */
export default function NewPasswordPage() {
  const router = useRouter();
  const { t } = useT();
  const [session, setSession] = useState<"checking" | "ok" | "none">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: Key; confirm?: Key; form?: Key }>({});
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return setSession("none");
    sb.auth
      .getUser()
      .then(({ data }) => setSession(data.user ? "ok" : "none"))
      .catch(() => setSession("none"));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || sending.current) return;
    const found: typeof errors = {};
    if (!isStrongPassword(password)) found.password = "lg_err_weak";
    if (confirm !== password || !confirm) found.confirm = "lg_err_match";
    setErrors(found);
    if (Object.keys(found).length) return;
    sending.current = true;
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password });
    if (error) {
      sending.current = false;
      setBusy(false);
      setErrors({ form: /different|same/i.test(error.message) ? "lg_new_same" : "lg_err_generic" });
      return;
    }
    await actions.refreshSession();
    router.replace("/");
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg px-6 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mx-auto flex h-12 w-full max-w-6xl items-center md:px-4">
        <Link href="/">
          <Wordmark />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
        <p className="eyebrow">{t("lg_eyebrow")}</p>
        <h1 className="mt-3 font-serif text-5xl leading-[1.08] tracking-[-0.02em]">{t("lg_new_title")}</h1>

        {session === "checking" && <Spinner size={22} label={t("loading")} className="mt-10 text-accent" />}

        {session === "none" && (
          <>
            <p className="mt-10 border-l border-accent/60 pl-4 leading-relaxed text-muted">{t("lg_new_expired")}</p>
            <Link href="/login?mode=forgot" className="mt-6 text-sm underline decoration-white/25 underline-offset-4 hover:decoration-fg">
              {t("lg_forgot")}
            </Link>
          </>
        )}

        {session === "ok" && (
          <form onSubmit={submit} noValidate className="mt-8 grid gap-5">
            <PasswordField
              id="np-password-error"
              label={t("lg_new_password")}
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              error={errors.password && t(errors.password)}
            />
            <PasswordRules password={password} />
            <PasswordField
              id="np-confirm-error"
              label={t("lg_confirm")}
              value={confirm}
              onChange={setConfirm}
              autoComplete="new-password"
              error={errors.confirm && t(errors.confirm)}
            />
            <FieldError id="np-form-error">{errors.form && t(errors.form)}</FieldError>
            <button
              type="submit"
              disabled={busy}
              className="h-12 w-full rounded-[4px] bg-accent text-[15px] font-medium text-bg transition-[filter,transform,opacity] hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
            >
              <span className="inline-flex items-center justify-center gap-2.5">
                {busy && <Spinner size={14} className="text-bg" />}
                {busy ? t("lg_working") : t("lg_new_save")}
              </span>
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
