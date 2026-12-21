import BookLoader from "@/components/BookLoader";

/** Mientras una ruta carga: el libro que pasa la hoja, nunca un fondo vacío. */
export default function Loading() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center bg-bg">
      <BookLoader />
    </div>
  );
}
