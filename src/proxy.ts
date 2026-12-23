import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * Refresca la sesión de Supabase en cada request y decide el destino de
 * `/`, `/onboarding` y `/login` según haya sesión y `onboarding_completed`.
 *
 * `/auth/callback` queda fuera: si acá hubiera una sesión vieja, Supabase al descartarla borraría
 * también el verificador PKCE que el enlace del mail necesita.
 */
export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data.user;
  const path = request.nextUrl.pathname;

  const redirectTo = (to: string) => {
    const res = NextResponse.redirect(new URL(to, request.url));
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  // Sin cuenta no hay onboarding: primero se crea la cuenta.
  if (!user) return path === "/onboarding" ? redirectTo("/login?mode=signup") : response;
  if (path === "/login") return redirectTo("/");

  if (path === "/" || path === "/onboarding") {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();
    // Si la consulta falla (p. ej. el SQL todavía no se corrió) no forzamos nada.
    if (!error && profile) {
      if (path === "/" && !profile.onboarding_completed) return redirectTo("/onboarding");
      if (path === "/onboarding" && profile.onboarding_completed) return redirectTo("/");
    }
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|auth/callback|favicon.ico|manifest.json|icon|apple-icon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|js|css|woff2?)$).*)"],
};
