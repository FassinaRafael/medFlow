import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyThemePreference,
  isThemePreference,
  readThemePreference,
  resolveTheme,
  THEME_STORAGE_KEY,
} from "../theme";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe("theme", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resolves light, dark, and system preferences cleanly", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("system", true)).toBe("dark");
  });

  it("validates stored theme preference values and defaults invalid values to system", () => {
    const storage = createMemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });

    expect(isThemePreference("light")).toBe(true);
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("system")).toBe(true);
    expect(isThemePreference("sepia")).toBe(false);
    expect(isThemePreference(null)).toBe(false);

    storage.setItem(THEME_STORAGE_KEY, "invalid-value");
    expect(readThemePreference()).toBe("system");

    storage.setItem(THEME_STORAGE_KEY, "dark");
    expect(readThemePreference()).toBe("dark");
  });

  it("applies dark class, colorScheme, theme-color meta, and persists preference", () => {
    const storage = createMemoryStorage();
    const classes = new Set<string>();
    const metaAttrs: Record<string, string> = { content: "#0F766E" };
    const docStub = {
      documentElement: {
        classList: {
          toggle: (cls: string, force?: boolean) => {
            if (force === undefined) {
              if (classes.has(cls)) classes.delete(cls);
              else classes.add(cls);
            } else if (force) {
              classes.add(cls);
            } else {
              classes.delete(cls);
            }
          },
          contains: (cls: string) => classes.has(cls),
        },
        style: { colorScheme: "" },
      },
      querySelector: () => ({
        setAttribute: (key: string, val: string) => {
          metaAttrs[key] = val;
        },
      }),
    };

    vi.stubGlobal("window", {
      localStorage: storage,
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal("document", docStub);

    const darkResolved = applyThemePreference("dark");
    expect(darkResolved).toBe("dark");
    expect(classes.has("dark")).toBe(true);
    expect(docStub.documentElement.style.colorScheme).toBe("dark");
    expect(metaAttrs.content).toBe("#0B1220");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    const lightResolved = applyThemePreference("light");
    expect(lightResolved).toBe("light");
    expect(classes.has("dark")).toBe(false);
    expect(docStub.documentElement.style.colorScheme).toBe("light");
    expect(metaAttrs.content).toBe("#0F766E");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });
});
