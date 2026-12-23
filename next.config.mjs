const isDev = process.env.NODE_ENV === "development";

/** Origen de Supabase (REST + realtime). Sin variables, la app funciona local y no hace falta. */
const supabase = (() => {
  try {
    const { origin, host, protocol } = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
    return [origin, `${protocol === "https:" ? "wss" : "ws"}://${host}`];
  } catch {
    return [];
  }
})();

/**
 * CSP sin nonces (las páginas son estáticas). `img-src https:` porque se puede pegar la URL de
 * cualquier portada; `connect-src` queda acotado a los servicios que usa la app.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${[...supabase, "https://openlibrary.org", "https://covers.openlibrary.org", "https://www.googleapis.com", "https://api.mymemory.translated.net"].join(" ")}`,
  "media-src 'self' blob: mediastream:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Solo en el deploy: en un http local (p. ej. probando desde el celular) rompería los recursos.
  ...(process.env.VERCEL ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // La cámara queda habilitada solo para la propia app (escáner de ISBN).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // La app no usa next/image: se apaga el optimizador para no dejar un proxy de imágenes abierto.
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
