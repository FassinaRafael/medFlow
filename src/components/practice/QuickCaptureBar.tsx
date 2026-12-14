import { useEffect, useRef, useState } from "react";
import { HelpCircle, SendHorizontal } from "lucide-react";

interface QuickCaptureBarProps {
  /** Saves the capture; resolves true when it was stored. */
  onCapture: (text: string, isDoubt: boolean) => Promise<boolean>;
  /** Changing nonce focuses the field (e.g. "Nota rápida" app shortcut). */
  focusRequest?: number;
}

export function QuickCaptureBar({ onCapture, focusRequest }: QuickCaptureBarProps) {
  const [text, setText] = useState("");
  const [isDoubt, setIsDoubt] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusRequest) inputRef.current?.focus();
  }, [focusRequest]);

  const submit = async (): Promise<void> => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const ok = await onCapture(text, isDoubt);
    setBusy(false);
    if (ok) {
      setText("");
      setIsDoubt(false);
      inputRef.current?.focus();
    }
  };

  return (
    <form
      aria-label="Anotação rápida"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="bg-surface-card border border-outline rounded-lg shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-sm flex flex-col gap-xs focus-within:border-primary"
    >
      <div className="flex items-center gap-sm">
        <label htmlFor="quick-capture" className="sr-only">
          Anotar rápido
        </label>
        <input
          ref={inputRef}
          id="quick-capture"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Anotar rápido… (dá para ditar pelo teclado)"
          enterKeyHint="send"
          autoComplete="off"
          className="flex-1 min-w-0 border-0 bg-transparent px-xs py-xs font-body text-body-md text-on-surface placeholder:text-on-surface-muted focus:ring-0 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || busy}
          aria-label="Salvar anotação rápida"
          className="shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-md bg-primary text-on-primary hover:opacity-90 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <SendHorizontal className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
      <div className="flex items-center justify-between gap-sm px-xs">
        <button
          type="button"
          aria-pressed={isDoubt}
          onClick={() => setIsDoubt((v) => !v)}
          className={`inline-flex items-center gap-xs px-sm py-xs min-h-[32px] rounded-full font-label text-label-sm border transition-colors duration-120 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            isDoubt
              ? "bg-warning-container text-warning border-transparent"
              : "border-outline text-on-surface-secondary hover:bg-surface-subtle"
          }`}
        >
          <HelpCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>É uma dúvida</span>
        </button>
        <span className="font-label text-label-sm text-on-surface-secondary">
          {isDoubt ? "vai para A pesquisar" : "vai para Para completar"}
        </span>
      </div>
    </form>
  );
}
