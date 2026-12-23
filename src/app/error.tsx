"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { useT } from "@/lib/i18n";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const { t } = useT();
  useEffect(() => console.error(error), [error]);
  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center px-6 text-center">
      <Wordmark />
      <h1 className="mt-10 max-w-md font-serif text-3xl leading-[1.08] tracking-[-0.02em] md:text-4xl">{t("err_title")}</h1>
      <p className="mt-3 max-w-sm text-sm text-muted">{t("err_body")}</p>
      <button
        onClick={() => retry()}
        className="mt-8 h-11 rounded-[4px] bg-accent px-6 text-sm font-medium text-bg transition-[filter,transform] hover:brightness-110 active:scale-[0.98]"
      >
        {t("retry")}
      </button>
      <Link href="/" className="mt-5 text-sm text-muted underline decoration-white/25 underline-offset-4 hover:text-fg">
        {t("nf_home")}
      </Link>
    </div>
  );
}
