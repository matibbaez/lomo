"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGroup, motion } from "framer-motion";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Spinner from "@/components/Spinner";
import { Wordmark } from "@/components/Logo";
import { actions } from "@/lib/store";
import { useT, type Key } from "@/lib/i18n";

type Mode = "in" | "up";

const RULES: { key: Key; test: (p: string) => boolean }[] = [
  { key: "lg_rule_len", test: (p) => p.length >= 8 },
  { key: "lg_rule_upper", test: (p) => /\p{Lu}/u.test(p) },
  { key: "lg_rule_num", test: (p) => /\d/.test(p) },
];

const input =
  "bare-input w-full border-b border-white/15 bg-transparent py-3 text-base text-fg placeholder:text-muted/50 transition-colors focus:border-fg/60";

export default function LoginPage() {
  const router = useRouter();
  const { t } = useT();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [busyWith, setBusyWith] = useState<"google" | "email" | null>(null);
  const [info, setInfo] = useState<Key | null>(null);
  const rules = RULES.map((r) => ({ ...r, ok: r.test(password) }));
  const strong = rules.every((r) => r.ok);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("mode") === "signup") setMode("up");
    if (q.get("error")) setError("lg_err_auth");
  }, []);

  const google = async () => {
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    setBusyWith("google");
    setError(null);
    const { error: err } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (err) {
      setError("lg_err_generic");
      setBusy(false);
      setBusyWith(null);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || busy) return;
    if (mode === "up" && !strong) {
      setError("lg_err_weak");
      return;
    }
    setBusy(true);
    setBusyWith("email");
    setError(null);
    setInfo(null);
    if (mode === "in") {
      const { error: err } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (err) {
        setError(err.status === 400 ? "lg_err_creds" : "lg_err_generic");
        setBusy(false);
        setBusyWith(null);
        return;
      }
      await actions.refreshSession(); // el store ya conoce al usuario antes de navegar
      // El proxy decide: Estantería si terminó el onboarding, /onboarding si no.
      router.replace("/");
      router.refresh();
      return;
    }
    const { data, error: err } = await sb.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (err) {
      setBusy(false);
      setBusyWith(null);
      setError(/password/i.test(err.message) ? "lg_err_weak" : /registered|exists/i.test(err.message) ? "lg_err_exists" : "lg_err_generic");
      return;
    }
    if (!data.session) {
      setBusy(false);
      setBusyWith(null);
      setInfo("lg_check_mail"); // la cuenta pide confirmar el email
      return;
    }
    await actions.refreshSession();
    router.replace("/onboarding");
    router.refresh();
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
          <h1 className="mt-3 font-serif text-5xl leading-[1.08] tracking-[-0.02em]">{t("lg_title")}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-muted">{t("lg_sub")}</p>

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
                        onClick={() => {
                          setMode(tb.key);
                          setError(null);
                          setInfo(null);
                        }}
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

              <form onSubmit={submit} className="mt-6 grid gap-5">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("lg_email")}
                  aria-label={t("lg_email")}
                  className={input}
                />
                <input
                  type="password"
                  required
                  autoComplete={mode === "in" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("lg_password")}
                  aria-label={t("lg_password")}
                  className={input}
                />

                {mode === "up" && (
                  <ul className="-mt-2 grid gap-1.5" aria-label={t("lg_password")}>
                    {rules.map((r) => (
                      <li key={r.key} className={`flex items-center gap-2 text-xs transition-colors ${r.ok ? "text-fg" : "text-muted"}`}>
                        <span
                          aria-hidden
                          className={`h-1.5 w-1.5 rounded-full transition-colors duration-200 ${r.ok ? "bg-accent" : "bg-white/20"}`}
                        />
                        {t(r.key)}
                      </li>
                    ))}
                  </ul>
                )}

                <div aria-live="polite" className="min-h-5">
                  {error && <p className="border-l border-accent/60 pl-3 text-sm text-fg">{t(error)}</p>}
                  {info && <p className="border-l border-white/20 pl-3 text-sm text-muted">{t(info)}</p>}
                </div>

                <button
                  type="submit"
                  disabled={busy || !email.trim() || !password}
                  className="h-12 w-full rounded-[4px] border border-white/15 text-[15px] transition-[border-color,transform,opacity] hover:border-white/30 active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
                >
                  <span className="inline-flex items-center justify-center gap-2.5">
                    {busyWith === "email" && <Spinner size={14} className="text-muted" />}
                    {busyWith === "email" ? t("lg_working") : t(mode === "in" ? "lg_submit_in" : "lg_submit_up")}
                  </span>
                </button>
              </form>
            </>
          )}
        </motion.div>
      </main>
    </div>
  );
}
