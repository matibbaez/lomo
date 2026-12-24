/**
 * Límites y saneo de lo que escribe el usuario. Los mismos números están como
 * restricciones en `supabase/schema.sql`: si cambiás uno, cambiá el otro.
 */

export const LIMITS = {
  title: 500,
  author: 300,
  name: 80,
  listName: 80,
  lentBy: 80,
  isbn: 20,
  url: 2000,
  quote: 5000,
  note: 5000,
  review: 20000,
  synopsis: 20000,
  pages: 100000,
  goal: 365,
  dailyPages: 1000,
  nameMin: 2,
  nameMax: 40,
  email: 254,
  search: 200,
} as const;

export const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max) : s);
export const clipOpt = (s: string | undefined | null, max: number) => (s == null ? undefined : clip(String(s), max));

/** Páginas: entero entre 1 y el tope. Cualquier otra cosa es "sin dato". */
export function validPages(n: unknown): number | undefined {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v >= 1 && v <= LIMITS.pages ? v : undefined;
}

/** Puntaje 0,5 a 5 en pasos de 0,5. 0 o inválido = sin puntaje. */
export function validRating(n: unknown): number | undefined {
  const v = Math.round(Number(n) * 2) / 2;
  return Number.isFinite(v) && v >= 0.5 ? Math.min(5, v) : undefined;
}

export function validGoal(n: unknown, fallback = 24): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.min(LIMITS.goal, Math.max(1, v)) : fallback;
}

/** Meta diaria de páginas: 0 (sin meta) a 1000. */
export function validDailyGoal(n: unknown): number {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.min(LIMITS.dailyPages, Math.max(0, v)) : 0;
}

export const dailyGoalError = (raw: string) =>
  raw === "" || (/^\d{1,4}$/.test(raw) && Number(raw) <= LIMITS.dailyPages) ? null : ("v_daily" as const);

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
export const isEmail = (s: string) => s.trim().length <= LIMITS.email && EMAIL.test(s.trim());

/** Letras (con tildes y ñ), espacios, apóstrofes y guiones; empieza con letra. */
const NAME = /^\p{L}[\p{L}\p{M} '’-]*$/u;

/** Clave de i18n del problema, o null si el nombre sirve. */
export function nameError(raw: string) {
  const s = raw.trim().normalize("NFC");
  if (!s) return "v_name_required" as const;
  if (!NAME.test(s)) return "v_name_chars" as const;
  return s.length < LIMITS.nameMin || s.length > LIMITS.nameMax ? ("v_name_len" as const) : null;
}

/** La meta se valida como texto: así "1.5", "-3" o "" no pasan disfrazados de número. */
export function goalError(raw: string) {
  return /^\d{1,3}$/.test(raw) && Number(raw) >= 1 && Number(raw) <= LIMITS.goal ? null : ("v_goal" as const);
}

/** localhost, redes privadas, link-local y metadata de nubes. */
function isInternalHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (h.includes(":")) return h === "::" || h === "::1" || /^(fc|fd|fe80|::ffff:)/.test(h); // IPv6
  // `new URL` ya normaliza las IPv4 escritas en decimal u octal.
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/**
 * URL de portada segura: https (un http externo se sube a https) o una portada propia de `/covers/`.
 * `javascript:`, `data:`, `vbscript:` y direcciones internas devuelven undefined.
 */
export function safeCoverUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const s = raw.trim();
  if (!s || s.length > LIMITS.url) return undefined;
  if (/^\/covers\/[\w.-]+$/.test(s)) return s;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return undefined;
    if (u.username || u.password || isInternalHost(u.hostname)) return undefined;
    return u.protocol === "http:" ? `https:${s.slice(s.indexOf(":") + 1)}` : s;
  } catch {
    return undefined;
  }
}
