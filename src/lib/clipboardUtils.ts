function copyTextFallback(text: string): boolean {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.writeText === "function"
    ) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  return copyTextFallback(text);
}

export async function readTextFromClipboard(): Promise<string | null> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.readText === "function"
    ) {
      const text = await navigator.clipboard.readText();
      return text;
    }
  } catch {
    return null;
  }
  return null;
}

export async function shareOrCopyText(params: {
  title: string;
  text: string;
}): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  const { title, text } = params;
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "cancelled";
      }
      // Fall back to clipboard copy if share fails for non-cancellation reasons
    }
  }
  const copied = await copyTextToClipboard(text);
  return copied ? "copied" : "failed";
}
