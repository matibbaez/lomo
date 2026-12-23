/** Proporciones del logo: alto de cada lomo y color (el tercero es el que se asoma). */
const BOOKS = [
  { h: 33, c: "#F2EFE9" },
  { h: 44, c: "#F2EFE9" },
  { h: 38, c: "#D96B43" },
  { h: 30, c: "#F2EFE9" },
];

const step = (i: number) => ({ "--i": i }) as React.CSSProperties;

/**
 * Loader de Lomo: los libros caen al estante y se mueven en ola; el nombre sube letra por letra.
 * CSS puro (transform y opacity): corre aunque JavaScript esté ocupado.
 */
export default function BookLoader({ label, className = "" }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label ?? "Cargando"} className={`flex flex-col items-center justify-center ${className}`}>
      <div aria-hidden className="flex flex-col items-center">
        <div className="ld-books">
          {BOOKS.map((b, i) => (
            <span key={i} className="ld-book" style={{ ...step(i), height: b.h }}>
              <span className={`ld-spine ${i === 2 ? "ld-pick" : ""}`} style={{ ...step(i), "--c": b.c } as React.CSSProperties} />
            </span>
          ))}
        </div>
        <div className="ld-shelf" />
        <div className="ld-word mt-4 font-serif text-[22px] leading-none tracking-[-0.02em] text-fg">
          {[..."Lomo"].map((letter, i) => (
            <span key={i} style={step(i)}>
              {letter}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
