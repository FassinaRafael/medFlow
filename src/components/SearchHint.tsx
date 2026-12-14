import { SEARCH_HINT_MIN_ITEMS } from "../lib/firstUseHints";
import { FirstUseHint } from "./FirstUseHint";

interface SearchHintProps {
  /** How many items this screen lists (topics, notes…). */
  itemCount: number;
}

const isApplePlatform =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

/** First-use hint for the global search, once the list is long enough to need it. */
export function SearchHint({ itemCount }: SearchHintProps) {
  return (
    <FirstUseHint id="global_search" when={itemCount >= SEARCH_HINT_MIN_ITEMS}>
      Procurando algo? A busca acha anotações, temas, provas e aulas de uma vez
      <span className="lg:hidden"> (lupa no topo)</span>
      <span className="hidden lg:inline"> ({isApplePlatform ? "⌘K" : "Ctrl K"})</span>.
    </FirstUseHint>
  );
}
