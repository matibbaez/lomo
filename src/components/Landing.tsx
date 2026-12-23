"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion";
import Cover from "@/components/Cover";
import Logo from "@/components/Logo";
import YearPoster from "@/components/YearPoster";
import { EASE } from "@/components/Collapse";
import { useT, type Key } from "@/lib/i18n";
import { LANDING_COVERS, LANDING_SHELF, LOCAL_BOOKS } from "@/lib/mock";
import CoverFan from "@/components/CoverFan";
import { Star } from "lucide-react";
import { actions } from "@/lib/store";
import type { Lang } from "@/lib/types";

import { isSupabaseConfigured } from "@/lib/supabase/config";

const LOGIN_HREF = "/login";
/** Con nube, todo usuario crea su cuenta antes de armar su biblioteca. */
const START_HREF = isSupabaseConfigured ? "/login?mode=signup" : "/onboarding";

const PILLARS: { n: string; title: Key; desc: Key; tag: Key }[] = [
  { n: "01", title: "l_p1_t", desc: "l_p1_d", tag: "l_p1_tag" },
  { n: "02", title: "l_p2_t", desc: "l_p2_d", tag: "l_p2_tag" },
  { n: "03", title: "l_p3_t", desc: "l_p3_d", tag: "l_p3_tag" },
];

/** Composición del hero: rotación, escalón de z-index, escala y "profundidad" para el parallax. */
const STACK = [
  { rot: -4, z: 1, scale: 0.94, depth: 0.6, drop: 22 },
  { rot: -2, z: 2, scale: 1, depth: 1, drop: 8 },
  { rot: 0, z: 5, scale: 1.14, depth: 1.6, drop: 0 },
  { rot: 2, z: 2, scale: 1, depth: 1, drop: 8 },
  { rot: 4, z: 1, scale: 0.94, depth: 0.6, drop: 22 },
] as const;

const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.6, ease: EASE },
} as const;

export default function Landing() {
  const { t, lang } = useT();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const [titleTop, titleBottom] = t("ob_title").split("|");
  const [closeTop, closeBottom] = t("l_close").split("|");

  return (
    <div className="min-h-dvh overflow-x-clip">
      {/* Header */}
      <header
        className={`fixed inset-x-0 top-0 z-30 border-b transition-[background-color,border-color,backdrop-filter] duration-300 ${
          scrolled ? "border-white/[0.06] bg-[#111110]/[0.97] md:bg-[#111110]/70 md:backdrop-blur-md" : "border-transparent"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 pt-[env(safe-area-inset-top)] md:px-8">
          <Link href="/" className="flex shrink-0 items-end gap-2.5 font-serif text-2xl leading-none tracking-[-0.02em]">
            {/* La base de los lomos se apoya en la línea de base de la palabra */}
            <Logo className="mb-[3px] h-[18px] w-auto shrink-0" />
            Lomo
          </Link>
          <div className="flex items-center gap-6">
            <div className="flex gap-3 text-[11px] uppercase tracking-[0.14em]" role="group" aria-label={t("p_language")}>
              {(["es", "en"] as Lang[]).map((l) => (
                <button
                  key={l}
                  onClick={() => actions.setLang(l)}
                  aria-pressed={lang === l}
                  className={`transition-colors ${lang === l ? "text-accent" : "text-muted hover:text-fg"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <Link href={LOGIN_HREF} className="text-sm text-muted transition-colors hover:text-fg">
              {t("l_enter")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 md:px-8">
        {/* Hero */}
        <section className="grid items-center gap-14 pb-12 pt-28 lg:min-h-[88dvh] lg:grid-cols-12 lg:gap-12 lg:pb-16 lg:pt-32">
          <div className="lg:col-span-5">
            <motion.p
              className="eyebrow"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              {t("l_eyebrow")}
            </motion.p>
            <motion.h1
              className="mt-5 font-serif text-[clamp(3.25rem,11vw,7rem)] leading-[1.02] tracking-[-0.02em] lg:text-[clamp(3.5rem,6.2vw,6rem)]"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.08 }}
            >
              {titleTop}
              <br />
              {titleBottom}
            </motion.h1>
            <motion.p
              className="mt-7 max-w-md text-base leading-relaxed text-muted md:text-lg"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.16 }}
            >
              {t("l_sub")}
            </motion.p>
            <motion.div
              className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-4"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE, delay: 0.24 }}
            >
              <CtaButton label={t("l_cta")} />
              <a
                href="#ejemplo"
                className="text-sm text-muted underline decoration-white/25 underline-offset-4 transition-colors hover:text-fg hover:decoration-fg"
              >
                {t("l_demo")}
              </a>
            </motion.div>
          </div>

          <div className="lg:col-span-7">
            <CoverStack />
          </div>
        </section>

        {/* Franja de portadas */}
        <ShelfRibbon />

        {/* Pilares */}
        <section className="py-16 md:py-24" aria-label={t("l_pillars")}>
          <motion.p className="eyebrow mb-10" {...reveal}>
            {t("l_pillars")}
          </motion.p>
          <div className="grid gap-12 md:grid-cols-3 md:gap-10">
            {PILLARS.map((p, i) => (
              <motion.div
                key={p.n}
                className="border-t border-white/[0.08] pt-6"
                {...reveal}
                transition={{ ...reveal.transition, delay: i * 0.08 }}
              >
                <div className="flex items-center justify-between">
                  <p className="font-serif text-sm tabular-nums text-muted">{p.n}</p>
                  <span className="tag">{t(p.tag)}</span>
                </div>
                <h2 className="mt-6 font-serif text-3xl leading-[1.1] tracking-[-0.02em]">{t(p.title)}</h2>
                <p className="mt-3 max-w-xs leading-relaxed text-muted">{t(p.desc)}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Así se siente tu biblioteca */}
        <section id="ejemplo" className="scroll-mt-20 border-t border-white/[0.08] py-16 md:py-24" aria-label={t("l_prev_t")}>
          <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
            <motion.div className="lg:col-span-4" {...reveal}>
              <span className="tag">{t("l_prev_tag")}</span>
              <h2 className="mt-6 font-serif text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.05] tracking-[-0.02em]">
                {t("l_prev_t")}
              </h2>
              <p className="mt-5 max-w-sm leading-relaxed text-muted">{t("l_prev_d")}</p>
              <div className="mt-6 flex flex-wrap gap-2">
                <span className="tag">{t("l_prev_tag2")}</span>
                <span className="tag">{t("l_prev_tag3")}</span>
              </div>
            </motion.div>

            <motion.div
              className="mx-auto w-full max-w-xl lg:col-span-5"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.1 }}
            >
              <YearPoster
                year={new Date().getFullYear()}
                tilt={2}
                count={SAMPLE_COUNT}
                pages={SAMPLE_PAGES}
                best={{ book: SAMPLE[0], rating: 5 }}
                top={SAMPLE.map((book, i) => ({ book, rating: [5, 4.5, 4.5][i] }))}
                className="shadow-[0_28px_60px_-24px_rgba(0,0,0,0.9)]"
              />
            </motion.div>

            <motion.div
              className="mx-auto grid w-full max-w-xl gap-4 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-1"
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.2 }}
            >
              <MiniList name={t("l_ex_list")} books={SAMPLE} />
              <MiniSheet book={SAMPLE[1]} note={t("l_ex_note")} />
            </motion.div>
          </div>
        </section>

        {/* Cierre */}
        <section className="border-t border-white/[0.08] py-16 md:py-24">
          <motion.h2
            className="font-serif text-[clamp(2.5rem,8vw,5rem)] leading-[1.05] tracking-[-0.02em]"
            {...reveal}
          >
            {closeTop}
            <br />
            <span className="text-muted">{closeBottom}</span>
          </motion.h2>
          <motion.div className="mt-9" {...reveal}>
            <CtaButton label={t("l_cta")} />
          </motion.div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-8">
        <p className="border-t border-white/[0.08] pt-6 text-xs text-muted">{t("l_footer")}</p>
      </footer>
    </div>
  );
}

function CtaButton({ label }: { label: string }) {
  return (
    <Link
      href={START_HREF}
      className="inline-flex h-12 items-center rounded-[4px] bg-accent px-8 text-[15px] font-medium text-bg transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.98]"
    >
      {label}
    </Link>
  );
}

const SAMPLE = [LOCAL_BOOKS.ficciones, LOCAL_BOOKS.rayuela, LOCAL_BOOKS.aleph];
const SAMPLE_COUNT = 24;
const SAMPLE_PAGES = 7412;

/** Cinco portadas superpuestas; la central al frente. Parallax con el mouse y con el scroll. */
function CoverStack() {
  const ref = useRef<HTMLUListElement>(null);
  const mx = useMotionValue(0);
  const smx = useSpring(mx, { stiffness: 120, damping: 20, mass: 0.6 });
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });

  return (
    <ul
      ref={ref}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
      }}
      onPointerLeave={() => mx.set(0)}
      className="flex items-end justify-center pb-6 lg:pb-10"
    >
      {LANDING_COVERS.map((b, i) => (
        <StackItem key={b.id} book={b} i={i} smx={smx} progress={scrollYProgress} />
      ))}
    </ul>
  );
}

function StackItem({
  book,
  i,
  smx,
  progress,
}: {
  book: (typeof LANDING_COVERS)[number];
  i: number;
  smx: MotionValue<number>;
  progress: MotionValue<number>;
}) {
  const c = STACK[i];
  const x = useTransform(smx, [-1, 1], [-10 * c.depth, 10 * c.depth]);
  const lift = useTransform(progress, [0, 1], [14 * c.depth, -14 * c.depth]);
  const rotate = useTransform(smx, [-1, 1], [c.rot - 1.2, c.rot + 1.2]);
  return (
    <motion.li
      className="-mx-[1.6vw] w-[21vw] max-w-[190px] shrink-0 md:-mx-3 md:w-[17%] lg:-mx-[3.2%] lg:w-[25%] lg:max-w-none"
      style={{ zIndex: c.z, marginBottom: c.drop * -1 }}
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, ease: EASE, delay: 0.4 + i * 0.09 }}
    >
      <motion.div whileHover={{ y: -8 }} transition={{ type: "spring", stiffness: 260, damping: 26 }}>
        <motion.div style={{ x, y: lift, rotate, scale: c.scale }}>
          <Cover src={book.coverUrl} alt={book.title} title={book.title} author={book.author} depth="deep" />
        </motion.div>
      </motion.div>
    </motion.li>
  );
}

/** Cinta horizontal de portadas: opaca por defecto, se enciende al pasar el mouse. */
function ShelfRibbon() {
  const row = [...LANDING_SHELF, ...LANDING_SHELF];
  return (
    <div
      aria-hidden
      className="group/ribbon -mx-6 overflow-hidden border-y border-white/[0.06] py-8 md:-mx-10 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
    >
      <ul className="flex w-max gap-5 ribbon-track group-hover/ribbon:[animation-play-state:paused] md:gap-7">
        {row.map((b, i) => (
          <li key={`${b.id}-${i}`} className="group w-24 shrink-0 opacity-40 transition-opacity duration-300 hover:opacity-100 md:w-32">
            <Cover src={b.coverUrl} alt="" title={b.title} author={b.author} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lista en abanico de ejemplo (estática salvo el hover). */
function MiniList({ name, books }: { name: string; books: typeof SAMPLE }) {
  const { t } = useT();
  return (
    <motion.div
      initial="rest"
      animate="rest"
      whileHover="open"
      className="flex items-center gap-5 rounded-[4px] border border-white/[0.07] bg-[#1A1918]/50 p-4"
    >
      <CoverFan books={books} />
      <div className="min-w-0">
        <p className="font-serif text-xl leading-[1.15] tracking-[-0.01em]">{name}</p>
        <span className="tag mt-3">03 {t("p_books")}</span>
      </div>
    </motion.div>
  );
}

/** Mini ficha de libro: portada, estrellas y un extracto de nota. */
function MiniSheet({ book, note }: { book: (typeof SAMPLE)[number]; note: string }) {
  return (
    <div className="flex gap-4 rounded-[4px] border border-white/[0.07] bg-[#1A1918]/50 p-4">
      <div className="w-16 shrink-0">
        <Cover src={book.coverUrl} alt={book.title} title={book.title} author={book.author} />
      </div>
      <div className="min-w-0">
        <p className="font-serif text-lg leading-[1.15]">{book.title}</p>
        <p className="mt-0.5 text-xs text-muted">{book.author}</p>
        <div className="mt-2 flex items-center gap-0.5 text-accent" aria-label="4,5">
          {[0, 1, 2, 3].map((i) => (
            <Star key={i} strokeWidth={1.5} className="h-3.5 w-3.5 fill-accent" />
          ))}
          <Star strokeWidth={1.5} className="h-3.5 w-3.5" />
          <span className="ml-1.5 font-serif text-sm tabular-nums text-fg">4,5</span>
        </div>
        <p className="mt-2 font-serif text-[15px] italic leading-snug text-muted">“{note}”</p>
      </div>
    </div>
  );
}
