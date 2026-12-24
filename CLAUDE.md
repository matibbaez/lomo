# Lomo — reglas del proyecto

Web app / PWA minimalista para trackear libros. Esencia visual de Letterboxd, practicidad de Goodreads, pulido de una app Apple. Reglas innegociables:

## Stack (solo gratis y open-source)
Next.js (App Router), TypeScript, Tailwind CSS, lucide-react, framer-motion, Open Library API, Google Books API (free), @zxing/browser, Supabase Free más adelante.
**Prohibido**: SDKs pagos y analytics de terceros.

## 1. Cero "AI slop"
Prohibidos: gradientes violeta/azul, glassmorphism exagerado, `rounded-2xl` genéricos, sombras difusas, dashboards saturados, emojis en la UI. Todo limpio, nítido, con aire y jerarquía tipográfica.

## 2. Paleta (Dark Editorial Cálido)
| Uso | Valor |
|---|---|
| Fondo | `#111110` |
| Superficies / cards | `#1A1918` |
| Bordes | `1px solid rgba(255,255,255,0.07)` |
| Texto principal | `#F2EFE9` |
| Texto secundario | `#9E9A93` |
| Acento único (terracota) | `#D96B43` — solo estados activos, estrellas y CTA principal |

## 3. Tipografía (`next/font/google`)
- `Newsreader` (serif): títulos de libros, encabezados editoriales, números grandes.
- `Geist` (sans): navegación, botones, inputs, metadatos.

## 4. Portadas
Siempre `aspect-[2/3]`, `rounded-[3px]`, `ring-1 ring-white/10`, **cero texto superpuesto** sobre la portada. Usar el componente `Cover`.

## 5. Iconos y movimiento
- Lucide con `strokeWidth={1.5}`.
- Framer Motion con `spring` suaves, sin rebotes exagerados. Micro-interacción: `active:scale-[0.98]`.

## 6. Filosofía UX
Regla de los 2 toques. Cero modales anidados. Una acción principal por pantalla.

## 7. Mobile-first con desktop real
Se usa sobre todo en celular, pero en desktop no puede verse como una columna mobile estirada: header superior, `max-w-6xl`, grillas de 5–6 columnas.

## Convenciones de código
- Estado persistido solo vía `src/lib/store.ts` (localStorage hoy, Supabase mañana: mantener la interfaz async-friendly).
- Acceso a APIs de libros solo vía `src/lib/books.ts`.
- Textos de UI en español rioplatense (voseo).

## Excepciones de diseño aprobadas (pase premium)
Estas son las únicas licencias sobre las reglas 1 y 4; no se extienden a otros elementos.
- **Grano editorial**: overlay SVG a `opacity: 0.025` (`body::after` en `globals.css`), solo en dispositivos con mouse (rendimiento).
- **Portadas con presencia física**: sombra `shadow-[0_10px_28px_-8px_rgba(0,0,0,0.65)]`, borde interno `ring-1 ring-inset ring-white/10` y lomo de 6px a la izquierda. Sin texto encima.
- **Header desktop con scroll**: `#111110` al 70% con `backdrop-blur`. En mobile las barras son casi opacas y sin blur (rendimiento en iOS).
- **Etiquetas de sección**: clase `.eyebrow` (Geist, 11px, mayúsculas, `tracking-[0.14em]`) + títulos Newsreader con `tracking-[-0.02em] leading-[1.08]`.
- Números siempre con `tabular-nums` (global en `body`).
- Skeletons con `.shimmer` (apenas perceptible).

## Composiciones editoriales (pase 2)
Capas físicas y piezas compartibles. Todas respetan paleta, `Cover` y `tabular-nums`; sin librerías nuevas.
- **`.tag`** (`globals.css`): etiqueta compacta Geist 10px, mayúsculas, `tracking-[0.12em]`, borde/fondo sutil. `.tag-accent` (terracota) solo para estados activos o el sello `MEJOR PUNTUADO`.
- **`CoverFan`**: hasta 3 portadas en abanico (`-6° / 0° / 6°`, z-index escalonado). Debe ir dentro de un `motion` con `initial="rest" animate="rest" whileHover="open"`; se abre con `spring`. Vacío: mismo abanico con placeholders punteados. Se usa en las tarjetas de Listas de `/perfil`.
- **`YearPoster`**: póster editorial del año (número grande, páginas, mejor puntuado con portada inclinada -3°, top `01/02/03`). Es solo presentación: `/perfil` le pasa datos reales (`lib/stats.ts#yearSummary`) y la landing datos de ejemplo con `tilt`.
- **`SharePanel`** + **`lib/shareCard.ts`**: tarjetas 9:16 (1080x1920) dibujadas directo en `<canvas>` (resumen del año y ficha de libro), con grano, Newsreader y marca `Lomo` al pie. Las portadas se piden con CORS; si una falla se dibuja el respaldo editorial (título/autor), así la descarga nunca se rompe. Salida: descarga PNG y `navigator.share` con archivos cuando el navegador lo permite. Un solo panel, sin modales anidados.
- **Landing**: hero con `CoverStack` (5 portadas superpuestas: laterales ±4°, central al frente y 14% más grande, parallax con mouse y scroll), sección "Así se siente tu biblioteca" con `YearPoster` inclinado 2° y tags en pilares.
- **Estantería `/`**: tags `N EN CURSO` / `N LEÍDOS` junto al saludo (ocultos con libros de ejemplo).
- **Cuaderno de lectura** (`Notebook.tsx`, ficha `/libro/[id]`): tres cosas distintas por libro en `LibraryEntry`: `quotes` (citas con página opcional), `journalNotes` (apuntes con fecha) y `review` (reseña final con autoguardado). La `note` de versiones anteriores sigue vigente: `reviewOf(entry)` devuelve `review ?? note`, y al guardar una reseña nueva `note` se limpia. Vista cerrada: tags `03 CITAS`, última cita en Newsreader itálica con borde terracota fino y extracto de reseña (destacada si el libro está `Leído`); vacío: una sola línea `Cuaderno`. Abierto: una hoja `#151413` (portal en `body`) con pestañas Citas / Notas / Reseña y línea `layoutId`. Compartir una cita cierra la hoja, abre `SharePanel` con la tarjeta 9:16 (`renderQuoteCard`) y la reabre al volver: nunca hay dos paneles a la vez.
