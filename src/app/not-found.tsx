"use client";

import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { useT } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useT();
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <Wordmark />
      <p className="mt-10 font-serif text-7xl tabular-nums tracking-[-0.04em] text-muted">404</p>
      <h1 className="mt-4 max-w-md font-serif text-3xl leading-[1.08] tracking-[-0.02em] md:text-4xl">{t("nf_title")}</h1>
      <p className="mt-3 max-w-sm text-sm text-muted">{t("nf_body")}</p>
      <Link
        href="/"
        className="mt-8 inline-flex h-11 items-center rounded-[4px] border border-white/15 px-6 text-sm transition-[border-color,transform] hover:border-white/30 active:scale-[0.98]"
      >
        {t("nf_home")}
      </Link>
    </div>
  );
}
