import { Suspense } from "react";
import SearchView from "./SearchView";

export default function BuscarPage() {
  return (
    <Suspense fallback={null}>
      <SearchView />
    </Suspense>
  );
}
