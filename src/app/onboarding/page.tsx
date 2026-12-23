"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Minus, Plus, Search, X } from "lucide-react";
import Cover from "@/components/Cover";
import Spinner from "@/components/Spinner";
import { actions } from "@/lib/store";
import { useBookSearch } from "@/lib/useBookSearch";
import { FieldError } from "@/components/AuthFields";
import GoalInput from "@/components/GoalInput";
import { LIMITS, goalError, nameError, validGoal } from "@/lib/validate";
import { useT, type TFn } from "@/lib/i18n";
import { SUGGESTED_BOOKS } from "@/lib/mock";
import type { Book } from "@/lib/types";

const TOTAL = 4;
const GOAL_CHIPS = [12, 24, 40, 52];
const spring = { type: "spring", stiffness: 260, damping: 30, mass: 0.9 } as const;
const stepSpring = { type: "spring", stiffness: 380, damping: 34 } as const;

/** Cada paso entra deslizando desde el lado hacia donde avanzás y sale hacia el opuesto. */
const variants = {
  enter: (dir: number) => ({ opacity: 0, x: 48 * dir }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: -48 * dir, transition: { duration: 0.14, ease: "easeIn" as const } }),
};

export default function OnboardingPage() {
  const router = useRouter();
  const { t } = useT();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("24");
  const [tried, setTried] = useState(false); // ya intentó avanzar: recién ahí se marca el campo vacío
  const [picked, setPicked] = useState<Book[]>([]);
  const finishing = useRef(false);

  const next = useCallback(() => {
    if ((step === 1 && nameError(name)) || (step === 2 && goalError(goal))) return setTried(true);
    setTried(false);
    if (step === 1) actions.setName(name.trim().normalize("NFC"));
    if (step === 2) actions.setYearlyGoal(Number(goal));
    if (step < TOTAL - 1) {
      setDir(1);
      setStep((s) => s + 1);
      return;
    }
    if (finishing.current) return;
    finishing.current = true;
    actions.setInitialBooks(picked);
    actions.completeOnboarding();
    // Con sesión, esperamos a que `onboarding_completed` llegue a la nube: el proxy decide por ese dato.
    void actions.flush().finally(() => router.replace("/"));
  }, [step, name, goal, picked, router]);

  const back = () => {
    if (step === 0) return;
    setTried(false);
    setDir(-1);
    setStep((s) => s - 1);
  };

  // Enter avanza (salvo en el paso del buscador, donde Enter es de la búsqueda).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.isComposing) return;
      if (e.target instanceof HTMLButtonElement) return;
      if (step === TOTAL - 1) return;
      e.preventDefault();
      next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, next]);

  const togglePick = (b: Book) =>
    setPicked((p) => (p.some((x) => x.id === b.id) ? p.filter((x) => x.id !== b.id) : [...p, b]));

  return (
    <div className="flex h-dvh flex-col bg-bg">
      {/* Barra de progreso de 2px */}
      <div className="fixed inset-x-0 top-0 z-10 h-[2px] bg-line">
        <motion.div
          className="h-full bg-accent"
          initial={false}
          animate={{ width: `${((step + 1) / TOTAL) * 100}%` }}
          transition={spring}
        />
      </div>

      <div className="mx-auto flex w-full max-w-xl md:max-w-2xl flex-1 flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] md:my-auto md:h-[min(44rem,calc(100dvh-3rem))] md:flex-none md:px-0">
        <div className="h-10">
          {step > 0 && (
            <button
              onClick={back}
              aria-label={t("back")}
              className="-ml-2 flex h-10 w-10 items-center justify-center text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
            >
              <ArrowLeft strokeWidth={1.5} className="h-5 w-5" />
            </button>
          )}
        </div>

        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.section
            key={step}
            custom={dir}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={stepSpring}
            className="flex min-h-0 flex-1 flex-col"
          >
            {step === 0 && <Welcome t={t} />}
            {step === 1 && <NameStep t={t} value={name} onChange={setName} tried={tried} />}
            {step === 2 && <GoalStep t={t} value={goal} onChange={setGoal} tried={tried} />}
            {step === 3 && <BooksStep t={t} picked={picked} onToggle={togglePick} />}
          </motion.section>
        </AnimatePresence>

        <div className="pt-6">
          <button
            onClick={next}
            className="mx-auto block h-12 w-full rounded-[4px] bg-accent md:max-w-xs text-[15px] font-medium text-bg transition-transform active:scale-[0.98]"
          >
            {step === 0 ? t("ob_start") : step === TOTAL - 1 ? (picked.length ? t("ob_done", { n: picked.length }) : t("ob_skip")) : t("ob_continue")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Welcome({ t }: { t: TFn }) {
  return (
    <div className="flex flex-1 flex-col justify-center pb-16">
      <h1 className="font-serif text-[clamp(3rem,10vw,4.5rem)] leading-[1.02] tracking-tight">
        {t("ob_title").split("|")[0]}
        <br />
        {t("ob_title").split("|")[1]}
      </h1>
      <p className="mt-6 max-w-sm text-base leading-relaxed text-muted">
        {t("ob_sub")}
      </p>
    </div>
  );
}

function NameStep({ t, value, onChange, tried }: { t: TFn; value: string; onChange: (v: string) => void; tried: boolean }) {
  const problem = nameError(value);
  // Un símbolo o un número se avisa al toque; el largo y el vacío, al intentar avanzar.
  const shown = problem && (tried || problem === "v_name_chars") ? t(problem) : null;
  return (
    <div className="flex flex-1 flex-col justify-center pb-16">
      <h2 className="font-serif text-4xl leading-tight tracking-tight md:text-5xl">{t("ob_name_q")}</h2>
      <input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={LIMITS.nameMax}
        aria-invalid={!!shown}
        aria-describedby={shown ? "ob-name-error" : undefined}
        autoComplete="given-name"
        enterKeyHint="next"
        aria-label={t("ob_name_ph")}
        placeholder={t("ob_name_ph")}
        className="bare-input mt-12 w-full border-b border-white/15 bg-transparent pb-3 font-serif text-5xl text-fg placeholder:text-muted/40 transition-colors focus:border-fg/60 md:text-6xl"
      />
      <FieldError id="ob-name-error">{shown}</FieldError>
    </div>
  );
}

function GoalStep({ t, value, onChange, tried }: { t: TFn; value: string; onChange: (v: string) => void; tried: boolean }) {
  const problem = goalError(value);
  const shown = problem && (tried || value !== "") ? t(problem) : null;
  const step = (d: number) => onChange(String(validGoal((Number(value) || 0) + d)));
  return (
    <div className="flex flex-1 flex-col justify-center pb-16">
      <h2 className="font-serif text-4xl leading-tight tracking-tight md:text-5xl">
        {t("ob_goal_q")}
      </h2>
      <div className="mt-14 flex items-center justify-between gap-4">
        <StepperButton label={t("less")} onClick={() => step(-1)}>
          <Minus strokeWidth={1.5} className="h-6 w-6" />
        </StepperButton>
        <GoalInput
          value={value}
          onChange={onChange}
          label={t("ob_goal_q")}
          invalid={!!shown}
          describedBy={shown ? "ob-goal-error" : undefined}
          className="bare-input w-full min-w-0 bg-transparent text-center !font-serif text-[clamp(5rem,22vw,9rem)] leading-none tabular-nums"
        />
        <StepperButton label={t("more")} onClick={() => step(1)}>
          <Plus strokeWidth={1.5} className="h-6 w-6" />
        </StepperButton>
      </div>
      <FieldError id="ob-goal-error">{shown}</FieldError>
      <div className="mt-14 flex gap-2">
        {GOAL_CHIPS.map((n) => (
          <button
            key={n}
            onClick={() => onChange(String(n))}
            aria-pressed={value === String(n)}
            className={`h-10 flex-1 rounded-[4px] border text-sm transition-[color,border-color,transform] active:scale-[0.98] ${
              value === String(n) ? "border-accent text-accent" : "border-line text-muted hover:text-fg"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function StepperButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-line text-muted transition-[color,border-color,transform] hover:border-white/25 hover:text-fg active:scale-[0.98]"
    >
      {children}
    </button>
  );
}

function BooksStep({ t, picked, onToggle }: { t: TFn; picked: Book[]; onToggle: (b: Book) => void }) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { results, loading, error, searched, retry } = useBookSearch(q);
  const searching = q.trim().length >= 2;
  const isPicked = (b: Book) =>
    picked.some((p) => p.id === b.id || p.title.toLowerCase() === b.title.toLowerCase());

  // Lo ya elegido vive en su propia fila: no se mezcla con los resultados.
  const list = (searching ? results : SUGGESTED_BOOKS).filter((b) => !isPicked(b));

  const pick = (b: Book) => {
    const adding = !isPicked(b);
    onToggle(b);
    if (adding && searching) {
      setQ("");
      inputRef.current?.focus();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h2 className="font-serif text-3xl leading-tight tracking-tight md:text-4xl">{t("ob_books_q")}</h2>

      {picked.length > 0 && (
        <div className="mt-6">
          <p className="text-xs uppercase tracking-wider text-muted">
            {t("ob_picked")} · <span className="tabular-nums text-accent">{picked.length}</span>
          </p>
          <ul className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {picked.map((b) => (
              <li key={b.id} className="w-11 shrink-0">
                <button
                  onClick={() => onToggle(b)}
                  aria-label={t("ob_remove", { title: b.title })}
                  className="group relative block w-full transition-transform active:scale-[0.98]"
                >
                  <Cover src={b.coverUrl} alt={b.title} title={b.title} author={b.author} />
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-bg text-muted ring-1 ring-white/20 group-hover:text-fg">
                    <X strokeWidth={1.5} className="h-3 w-3" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="relative mt-6">
        <Search strokeWidth={1.5} className="pointer-events-none absolute left-0 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
          aria-label={t("ob_search_ph")}
          placeholder={t("ob_search_ph")}
          className="bare-input w-full border-b border-white/15 bg-transparent py-3 pl-8 text-lg placeholder:text-muted/50 transition-colors focus:border-fg/60"
        />
      </div>

      <div className="mt-5 min-h-0 flex-1 overflow-y-auto no-scrollbar">
        {!searching && <p className="mb-4 text-xs uppercase tracking-wider text-muted">{t("ob_suggested")}</p>}
        {searching && error && (
          <p className="text-sm text-muted">
            {t("conn_error")}{" "}
            <button onClick={retry} className="text-fg underline decoration-white/25 underline-offset-4 hover:decoration-fg">
              {t("retry")}
            </button>
          </p>
        )}
        {searching && loading && !results.length && (
          <p className="flex items-center gap-2.5 text-sm text-muted">
            <Spinner label={t("searching")} />
            {t("searching")}
          </p>
        )}
        {searching && searched && !loading && !error && results.length === 0 && (
          <p className="text-sm text-muted">{t("no_results_q")}</p>
        )}

        <ul className="grid grid-cols-3 gap-x-3 gap-y-5 pb-2 sm:grid-cols-4 md:grid-cols-5">
          {list.map((b) => (
            <li key={b.id} className="min-w-0">
              <button
                onClick={() => pick(b)}
                className="group block w-full text-left transition-transform active:scale-[0.98]"
              >
                <Cover src={b.coverUrl} alt={b.title} title={b.title} author={b.author} />
                <span className="mt-2 block truncate text-xs leading-snug text-muted">{b.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
