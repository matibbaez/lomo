"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGroup, motion } from "framer-motion";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Spinner from "@/components/Spinner";
import { Wordmark } from "@/components/Logo";
import { actions } from "@/lib/store";
import { FieldError, PasswordField, PasswordRules, authInput, isStrongPassword } from "@/components/AuthFields";
import { LIMITS, isEmail } from "@/lib/validate";
import { useT, type Key } from "@/lib/i18n";

type Mode = "in" | "up" | "forgot";
type Errors = { email?: Key; password?: Key; confirm?: Key };

export default function LoginPage() {
  const router = useRouter();
  const { t } = useT();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busyWith, setBusyWith] = useState<"google" | "email" | null>(null);
  const [reason, setReason] = useState<string | null>(null); // código técnico del fallo
  const [info, setInfo] = useState<Key | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const sending = useRef(false); // frena el doble envío antes de que React repinte

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("mode") === "signup") setMode("up");
    if (q.get("mode") === "forgot") setMode("forgot");
    // Supabase a veces informa el error en el fragmento (#error_code=…) y no en la query.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const failed = q.get("error") ?? hash.get("error_code") ?? hash.get("error");
    if (failed) {
      setError(failed === "browser" ? "lg_err_browser" : /expired|access_denied/.test(failed) ? "lg_err_expired" : "lg_err_auth");
      const why = q.get("reason") ?? hash.get("error_code");
      if (why && /^[a-z0-9_]{1,60}$/.test(why)) setReason(why);
    }
  }, []);

  const go = (next: Mode) => {
    setMode(next);
    setError(null);
    setReason(null);
    setErrors({});
    setInfo(null);
    setSentTo(null);
    setConfirm("");
  };

  const start = (withWhat: "google" | "email") => {
    sending.current = true;
    setBusy(true);
    setBusyWith(withWhat);
    setError(null);
    setReason(null);
    setInfo(null);
  };
  const stop = () => {
    sending.current = false;
    setBusy(false);
    setBusyWith(null);
  };

  const google = async () => {
    const sb = getSupabase();
    if (!sb || sending.current) return;
    start("google");
    const { error: err } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (err) {
      setError("lg_err_generic");
      stop();
    }
  };

  const validate = (): Errors => {
    const found: Errors = {};
    if (!email.trim()) found.email = "lg_err_email_required";
    else if (!isEmail(email)) found.email = "lg_err_email";
    if (mode !== "forgot" && !password) found.password = "lg_err_password_required";
    if (mode === "up") {
      if (password && !isStrongPassword(password)) found.password = "lg_err_weak";
      if (confirm !== password || !confirm) found.confirm = "lg_err_match";
    }
    return found;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || sending.current) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    start("email");
    const address = email.trim();
    try {
      if (mode === "forgot") {
        const { error: err } = await sb.auth.resetPasswordForEmail(address, {
          redirectTo: `${window.location.origin}/auth/callback?next=/login/nueva-clave`,
        });
        stop();
        // No se distingue si el email existe o no.
        if (err) setError("lg_err_generic");
        else setSentTo(address);
        return;
      }
      if (mode === "in") {
        const { error: err } = await sb.auth.signInWithPassword({ email: address, password });
        if (err) {
          setError(err.status === 400 ? "lg_err_creds" : "lg_err_generic");
          stop();
          return;
        }
        await actions.refreshSession(); // el store ya conoce al usuario antes de navegar
        // El proxy decide: Estantería si terminó el onboarding, /onboarding si no.
        router.replace("/");
        router.refresh();
        return;
      }
      const { data, error: err } = await sb.auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (err) {
        stop();
        setError(/password/i.test(err.message) ? "lg_err_weak" : /registered|exists/i.test(err.message) ? "lg_err_exists" : "lg_err_generic");
        return;
      }
      if (!data.session) {
        stop();
        setInfo("lg_check_mail"); // la cuenta pide confirmar el email
        return;
      }
      await actions.refreshSession();
      router.replace("/onboarding");
      router.refresh();
    } catch {
      setError("lg_err_generic");
      stop();
    }
  };

  const tabs: { key: Mode; label: Key }[] = [
    { key: "in", label: "lg_tab_in" },
    { key: "up", label: "lg_tab_up" },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-bg px-6 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mx-auto flex h-12 w-full max-w-6xl items-center md:px-4">
        <Link href="/">
          <Wordmark />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
        >
          <p className="eyebrow">{t("lg_eyebrow")}</p>
          <h1 className="mt-3 font-serif text-5xl leading-[1.08] tracking-[-0.02em]">{t(mode === "forgot" ? "lg_forgot_title" : "lg_title")}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">{t(mode === "forgot" ? "lg_forgot_sub" : "lg_sub")}</p>

          {!isSupabaseConfigured ? (
            <div className="mt-10">
              <p className="border-l border-accent/60 pl-4 text-sm leading-relaxed text-muted">{t("lg_no_cloud")}</p>
              <Link
                href="/"
                className="mt-8 inline-flex h-12 items-center rounded-[4px] border border-white/15 px-6 text-[15px] transition-[border-color,transform] hover:border-white/30 active:scale-[0.98]"
              >
                {t("lg_local")}
              </Link>
            </div>
          ) : (
            <>
              {mode !== "forgot" && (
              <>
              <button
                onClick={google}
                disabled={busy}
                className="mt-10 h-12 w-full rounded-[4px] bg-accent text-[15px] font-medium text-bg transition-[filter,transform,opacity] hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
              >
                <span className="inline-flex items-center justify-center gap-2.5">
                  {busyWith === "google" && <Spinner size={14} className="text-bg" />}
                  {t("lg_google")}
                </span>
              </button>

              <div className="my-8 flex items-center gap-4" aria-hidden>
                <span className="h-px flex-1 bg-line" />
                <span className="eyebrow">{t("lg_or")}</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              <LayoutGroup id="login-tabs">
                <div role="tablist" className="flex gap-7 border-b border-line">
                  {tabs.map((tb) => {
                    const active = mode === tb.key;
                    return (
                      <button
                        key={tb.key}
                        role="tab"
                        type="button"
                        aria-selected={active}
                        onClick={() => go(tb.key)}
                        className={`relative -mb-px pb-3 text-sm transition-colors active:scale-[0.98] ${
                          active ? "text-fg" : "text-muted hover:text-fg"
                        }`}
                      >
                        {t(tb.label)}
                        {active && (
                          <motion.span
                            layoutId="login-tab"
                            transition={{ type: "spring", stiffness: 380, damping: 34 }}
                            className="absolute inset-x-0 -bottom-px h-px bg-accent"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </LayoutGroup>
              </>
              )}

              {sentTo ? (
                <p role="status" className="mt-10 border-l border-accent/60 pl-4 leading-relaxed text-fg">
                  {t("lg_forgot_sent", { email: sentTo })}
                </p>
              ) : (
              <form onSubmit={submit} noValidate className="mt-6 grid gap-5">
                <div>
                  <input
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    maxLength={LIMITS.email}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrors((x) => ({ ...x, email: undefined }));
                    }}
                    onBlur={() => email.trim() && !isEmail(email) && setErrors((x) => ({ ...x, email: "lg_err_email" }))}
                    placeholder={t("lg_email")}
                    aria-label={t("lg_email")}
                    aria-invalid={!!errors.email}
                    aria-describedby={errors.email ? "lg-email-error" : undefined}
                    className={authInput}
                  />
                  <FieldError id="lg-email-error">{errors.email && t(errors.email)}</FieldError>
                </div>

                {mode !== "forgot" && (
                  <PasswordField
                    id="lg-password-error"
                    label={t("lg_password")}
                    value={password}
                    onChange={(v) => {
                      setPassword(v);
                      setErrors((x) => ({ ...x, password: undefined }));
                    }}
                    autoComplete={mode === "in" ? "current-password" : "new-password"}
                    error={errors.password && t(errors.password)}
                  />
                )}

                {mode === "up" && (
                  <>
                    <PasswordRules password={password} />
                    <PasswordField
                      id="lg-confirm-error"
                      label={t("lg_confirm")}
                      value={confirm}
                      onChange={(v) => {
                        setConfirm(v);
                        setErrors((x) => ({ ...x, confirm: undefined }));
                      }}
                      autoComplete="new-password"
                      error={errors.confirm && t(errors.confirm)}
                    />
                  </>
                )}

                {mode === "in" && (
                  <button type="button" onClick={() => go("forgot")} className="-mt-2 justify-self-start text-sm text-muted underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg">
                    {t("lg_forgot")}
                  </button>
                )}

                <div aria-live="polite" className="min-h-5">
                  {error && (
                    <p className="border-l border-accent/60 pl-3 text-sm text-fg">
                      {t(error)}
                      {reason && <span className="mt-1 block text-xs text-muted">{t("lg_err_code", { code: reason })}</span>}
                    </p>
                  )}
                  {info && <p className="border-l border-white/20 pl-3 text-sm text-muted">{t(info)}</p>}
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="h-12 w-full rounded-[4px] border border-white/15 text-[15px] transition-[border-color,transform,opacity] hover:border-white/30 active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
                >
                  <span className="inline-flex items-center justify-center gap-2.5">
                    {busyWith === "email" && <Spinner size={14} className="text-muted" />}
                    {busyWith === "email" ? t("lg_working") : t(mode === "in" ? "lg_submit_in" : mode === "up" ? "lg_submit_up" : "lg_forgot_send")}
                  </span>
                </button>
              </form>
              )}
              {mode === "forgot" && (
                <button onClick={() => go("in")} className="mt-6 text-sm text-muted underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg">
                  {t("lg_back")}
                </button>
              )}
            </>
          )}
        </motion.div>
      </main>
    </div>
  );
}
