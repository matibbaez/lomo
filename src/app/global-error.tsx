"use client";

import Logo from "@/components/Logo";

/** Reemplaza al layout raíz cuando este falla: va con estilos en línea, sin depender de nada más. */
export default function GlobalError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          textAlign: "center",
          background: "#111110",
          color: "#F2EFE9",
          fontFamily: "Georgia, serif",
        }}
      >
        <title>Lomo</title>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 10, fontSize: 24, lineHeight: 1 }}>
          <Logo style={{ height: 18, marginBottom: 3 }} />
          Lomo
        </div>
        <h1 style={{ marginTop: 40, fontWeight: 400, fontSize: 30 }}>Algo se salió del estante.</h1>
        <p style={{ color: "#9E9A93", fontSize: 15 }}>Tus libros están a salvo. Probá de nuevo.</p>
        <button
          onClick={() => retry()}
          style={{ marginTop: 24, height: 44, padding: "0 24px", border: 0, borderRadius: 4, background: "#D96B43", color: "#111110", fontSize: 14, cursor: "pointer" }}
        >
          Reintentar
        </button>
      </body>
    </html>
  );
}
