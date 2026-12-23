import Logo from "@/components/Logo";

/** Loader de Lomo: el logo respirando. CSS puro (transform y opacity), sin esperar a JavaScript. */
export default function BookLoader({ label, className = "" }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label ?? "Cargando"} className={`flex flex-col items-center justify-center ${className}`}>
      <div className="breathe flex flex-col items-center gap-4">
        <Logo className="h-11 w-auto" />
        <span className="font-serif text-[22px] leading-none tracking-[-0.02em] text-fg">Lomo</span>
      </div>
    </div>
  );
}
