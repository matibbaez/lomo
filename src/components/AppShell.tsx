"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Library, Search, ScanLine, User } from "lucide-react";
import BookLoader from "@/components/BookLoader";
import { Wordmark } from "@/components/Logo";
import { actions, useShelf } from "@/lib/store";
import { useT, type Key } from "@/lib/i18n";

const LINKS: { href: string; label: Key; Icon: typeof Library }[] = [
  { href: "/", label: "nav_shelf", Icon: Library },
  { href: "/buscar", label: "nav_search", Icon: Search },
  { href: "/perfil", label: "nav_profile", Icon: User },
];

const MIN_LOADER_MS = 1300; // alcanza para la entrada y la primera ola

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { hydrated, onboardingCompleted, name, lang, userId, sync } = useShelf();
  const { t } = useT();
  const [scrolled, setScrolled] = useState(false);
  const reduceMotion = useReducedMotion();

  // Carga inicial: el loader se ve al menos MIN_LOADER_MS aunque todo responda antes (evita el destello).
  const [minElapsed, setMinElapsed] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setMinElapsed(true), MIN_LOADER_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const inOnboarding = pathname === "/onboarding";
  const isLogin = pathname === "/login" || pathname.startsWith("/login/");
  // Una URL que no existe muestra el 404 de Lomo en vez de rebotar a la landing.
  const isAppRoute = pathname === "/" || pathname === "/buscar" || pathname === "/perfil" || pathname === "/ranking" || pathname.startsWith("/libro/");
  // Con sesión y sin onboarding no hay landing: se va directo a /onboarding.
  // Si la nube falla no sabemos el estado real: nada de redirecciones (evita rebotar contra el proxy).
  const cloudDown = Boolean(userId) && sync === "error";
  const needsOnboarding = Boolean(userId) && !onboardingCompleted && !cloudDown;

  useEffect(() => {
    if (!hydrated || isLogin || cloudDown) return;
    if (needsOnboarding) {
      if (!inOnboarding) router.replace("/onboarding");
      return;
    }
    // Sin onboarding, "/" muestra la landing; cualquier otra ruta vuelve a ella.
    if (!onboardingCompleted && !inOnboarding && pathname !== "/" && isAppRoute) router.replace("/");
    if (onboardingCompleted && inOnboarding) router.replace("/");
  }, [hydrated, isLogin, cloudDown, needsOnboarding, onboardingCompleted, inOnboarding, isAppRoute, pathname, router]);

  if (isLogin) return <>{children}</>;

  // Evita el parpadeo de contenido mientras se lee localStorage / se resuelve la sesión / se redirige.
  const isLanding = pathname === "/" && !onboardingCompleted && !userId;
  const blocked = cloudDown
    ? !hydrated
    : !hydrated ||
      (needsOnboarding && !inOnboarding) ||
      (!onboardingCompleted && !inOnboarding && !isLanding && isAppRoute) ||
      (onboardingCompleted && inOnboarding);
  // Recién registrado: /onboarding se pinta ya, sin esperar a que baje el perfil de la nube.
  const showOnboardingNow = inOnboarding && Boolean(userId) && !onboardingCompleted;
  const loading = blocked && !showOnboardingNow;
  const showLoader = loading || !minElapsed;

  // El loader se cruza con el contenido: sale con fade-out y recién ahí queda la pantalla libre.
  const withLoader = (body: React.ReactNode) => (
    <>
      <AnimatePresence initial={false}>
        {showLoader && (
          <motion.div
            key="boot-loader"
            className="fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.15 } }}
            // Se va con un zoom hacia adelante: el fondo se desvanece un instante después.
            exit={{ opacity: 0, pointerEvents: "none", transition: { duration: 0.35, delay: 0.2, ease: "easeIn" } }}
          >
            <motion.div
              exit={reduceMotion ? undefined : { scale: 2.6, opacity: 0, transition: { duration: 0.55, ease: [0.7, 0, 0.84, 0] } }}
            >
              <BookLoader label={t("loading")} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {loading ? null : body}
    </>
  );

  if (inOnboarding || isLanding) return withLoader(<>{children}</>);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const initial = name.trim().charAt(0).toUpperCase() || "L";

  const shell = (
    <>
      {cloudDown && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center justify-between gap-4 rounded-[4px] border border-white/[0.07] bg-[#1A1918] px-4 py-3 text-[13px] text-muted md:bottom-6"
        >
          <span>{t("cloud_down")}</span>
          <button onClick={() => void actions.flush()} className="shrink-0 text-fg underline decoration-white/25 underline-offset-4 transition-transform active:scale-[0.98]">
            {t("retry")}
          </button>
        </p>
      )}
      {/* Header desktop */}
      <header
        className={`sticky top-0 z-30 hidden border-b transition-[background-color,border-color,backdrop-filter] duration-300 md:block ${
          scrolled ? "border-white/[0.06] bg-[#111110]/70 backdrop-blur-md" : "border-line bg-bg"
        }`}
      >
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center px-10">
          <Link href="/" className="justify-self-start">
            <Wordmark />
          </Link>
          <nav className="flex items-center gap-8">
            {LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={`text-sm transition-colors ${
                  isActive(href) ? "text-accent" : "text-muted hover:text-fg"
                }`}
              >
                {t(label)}
              </Link>
            ))}
          </nav>
          <div className="flex items-center justify-end gap-5">
            <Link href="/buscar" aria-label={t("search_books")} className="text-muted transition-colors hover:text-fg">
              <Search strokeWidth={1.5} className="h-5 w-5" />
            </Link>
            <Link
              href="/perfil"
              aria-label={t("nav_profile")}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line font-serif text-sm text-fg transition-colors hover:border-white/25"
            >
              {initial}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto min-h-dvh w-full max-w-6xl px-6 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] md:min-h-[calc(100dvh-4rem)] md:px-10 md:pb-24 md:pt-12">
        {children}
      </main>

      {/* Navegación inferior mobile */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.06] bg-[#111110]/[0.97] md:hidden">
        <ul className="grid h-16 grid-cols-4">
          {[LINKS[0], LINKS[1]].map(({ href, label, Icon }) => (
            <NavItem key={href} href={href} label={t(label)} active={isActive(href)}>
              <Icon strokeWidth={1.5} className="h-6 w-6" />
            </NavItem>
          ))}
          <NavItem href="/buscar?modo=escanear" label={t("nav_scan")} active={false}>
            <ScanLine strokeWidth={1.5} className="h-6 w-6" />
          </NavItem>
          <NavItem href="/perfil" label={t("nav_profile")} active={isActive("/perfil")}>
            <User strokeWidth={1.5} className="h-6 w-6" />
          </NavItem>
        </ul>
      </nav>
    </>
  );
  return withLoader(shell);
}

function NavItem({
  href,
  label,
  active,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className={`flex h-full items-center justify-center transition-[color,transform] active:scale-[0.98] ${
          active ? "text-accent" : "text-muted"
        }`}
      >
        {children}
      </Link>
    </li>
  );
}
