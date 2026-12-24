"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { FieldError, authInput } from "@/components/AuthFields";
import Collapse from "@/components/Collapse";
import GoalInput from "@/components/GoalInput";
import { useT } from "@/lib/i18n";
import { actions } from "@/lib/store";
import { LIMITS, dailyGoalError, goalError, nameError } from "@/lib/validate";

/** Corregir nombre y meta anual (inline, sin modal). Mismas reglas que el onboarding. */
export default function EditProfile({ name, goal, daily }: { name: string; goal: number; daily: number }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftGoal, setDraftGoal] = useState("");
  const [draftDaily, setDraftDaily] = useState("");
  const badDaily = dailyGoalError(draftDaily);
  const [tried, setTried] = useState(false);
  const badName = nameError(draftName);
  const badGoal = goalError(draftGoal);
  const nameMsg = badName && (tried || badName === "v_name_chars") ? t(badName) : null;
  const goalMsg = badGoal && (tried || draftGoal !== "") ? t(badGoal) : null;

  const toggle = () => {
    if (!open) {
      setDraftName(name);
      setDraftGoal(String(goal));
      setDraftDaily(daily ? String(daily) : "");
      setTried(false);
    }
    setOpen(!open);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (badName || badGoal || badDaily) return setTried(true);
    actions.setName(draftName.trim().normalize("NFC"));
    actions.setYearlyGoal(Number(draftGoal));
    actions.setDailyPageGoal(Number(draftDaily));
    setOpen(false);
  };

  return (
    <div className="mt-4">
      <button
        onClick={toggle}
        aria-expanded={open}
        className="inline-flex items-center gap-2 text-sm text-muted transition-[color,transform] hover:text-fg active:scale-[0.98]"
      >
        <Pencil strokeWidth={1.5} className="h-4 w-4" />
        {t("p_edit_data")}
      </button>
      <Collapse show={open}>
        <form onSubmit={save} noValidate className="grid max-w-sm gap-5 pt-5">
          <label className="block">
            <span className="eyebrow">{t("p_name")}</span>
            <input
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              maxLength={LIMITS.nameMax}
              autoComplete="given-name"
              aria-invalid={!!nameMsg}
              aria-describedby={nameMsg ? "pf-name-error" : undefined}
              className={authInput}
            />
            <FieldError id="pf-name-error">{nameMsg}</FieldError>
          </label>
          <label className="block">
            <span className="eyebrow">{t("p_goal_label")}</span>
            <GoalInput
              value={draftGoal}
              onChange={setDraftGoal}
              label={t("p_goal_label")}
              invalid={!!goalMsg}
              describedBy={goalMsg ? "pf-goal-error" : undefined}
              className={`${authInput} tabular-nums`}
            />
            <FieldError id="pf-goal-error">{goalMsg}</FieldError>
          </label>
          <label className="block">
            <span className="eyebrow">{t("p_daily_label")}</span>
            <input
              value={draftDaily}
              onChange={(e) => setDraftDaily(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              placeholder={t("p_daily_ph")}
              aria-invalid={!!badDaily}
              aria-describedby={badDaily ? "pf-daily-error" : undefined}
              className={`${authInput} tabular-nums`}
            />
            <FieldError id="pf-daily-error">{badDaily ? t(badDaily) : null}</FieldError>
          </label>
          <div className="flex gap-5 text-sm">
            <button type="submit" className="text-accent transition-transform active:scale-[0.98]">
              {t("b_save")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-fg">
              {t("b_cancel")}
            </button>
          </div>
        </form>
      </Collapse>
    </div>
  );
}
