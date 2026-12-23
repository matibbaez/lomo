import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/** Solo rutas internas: evita open redirects vía `?next=`. */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || /[\\\u0000-\u001f]/.test(raw)) return "/";
  return raw;
}

const OTP_TYPES: EmailOtpType[] = ["recovery", "signup", "email", "invite", "magiclink", "email_change"];

/** Traduce el código de Supabase a uno de los tres mensajes que muestra /login. */
function kindOf(code: string): "expired" | "browser" | "auth" {
  if (/pkce_code_verifier_not_found|bad_code_verifier/.test(code)) return "browser";
  if (/otp_expired|flow_state_expired|flow_state_not_found/.test(code)) return "expired";
  return "auth";
}

/**
 * Vuelta de Google y de los mails de Supabase. Acepta `?code=` (PKCE, solo en el navegador que
 * inició el pedido) y `?token_hash=&type=` (funciona en cualquier navegador).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = OTP_TYPES.find((t) => t === searchParams.get("type"));
  const next = safeNext(searchParams.get("next"));

  // El motivo queda en los logs del servidor (sin tokens) y, como código, en la URL.
  const fail = (reason: string, detail?: string) => {
    const clean = reason.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 60) || "unknown";
    console.error("[auth/callback]", clean, detail ?? "");
    const url = new URL("/login", origin);
    if (next === "/login/nueva-clave") url.searchParams.set("mode", "forgot"); // para pedir otro enlace ahí mismo
    url.searchParams.set("error", kindOf(clean));
    url.searchParams.set("reason", clean);
    return NextResponse.redirect(url);
  };

  if (!isSupabaseConfigured) return fail("not_configured");

  // Supabase ya rechazó el enlace antes de llegar acá (vencido, usado, etc.).
  const upstream = searchParams.get("error_code") ?? searchParams.get("error");
  if (upstream) return fail(upstream, searchParams.get("error_description") ?? undefined);

  const supabase = await createClient();
  const result =
    tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : code
        ? await supabase.auth.exchangeCodeForSession(code)
        : null;

  if (!result) return fail("missing_code");
  if (result.error) return fail(result.error.code ?? result.error.name, result.error.message);
  return NextResponse.redirect(`${origin}${next}`);
}
