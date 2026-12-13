// Generates the PNG app icons from the MedFlow glyph using a local headless
// Chromium (Edge or Chrome), so no image dependency is needed.
// Usage: node scripts/generate-icons.mjs   (set BROWSER_PATH to override)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const OUT_DIR = resolve("public/icons");
const PRIMARY = "#0F766E";

const GLYPH = (color) => `
  <path d="M172 136V232C172 278.392 209.608 316 256 316C302.392 316 340 278.392 340 232V136"
    stroke="${color}" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M148 136H196M316 136H364" stroke="${color}" stroke-width="28" stroke-linecap="round" fill="none"/>
  <path d="M256 316V356C256 382.51 277.49 404 304 404C330.51 404 352 382.51 352 356V322"
    stroke="${color}" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <circle cx="352" cy="296" r="24" fill="${color}"/>`;

/** Glyph extremes stay within 192px of (256, 270): inside the 40% maskable safe radius. */
const VARIANTS = [
  // Launcher icon with its own rounded corners (manifest purpose "any").
  { file: "icon-192.png", size: 192, viewBox: "0 0 512 512", bg: `<rect width="512" height="512" rx="112" fill="${PRIMARY}"/>`, color: "#FFFFFF" },
  { file: "icon-512.png", size: 512, viewBox: "0 0 512 512", bg: `<rect width="512" height="512" rx="112" fill="${PRIMARY}"/>`, color: "#FFFFFF" },
  // Full-bleed for Android adaptive masks.
  { file: "icon-maskable-512.png", size: 512, viewBox: "0 0 512 512", bg: `<rect width="512" height="512" fill="${PRIMARY}"/>`, color: "#FFFFFF" },
  // iOS rounds it itself; SVG is not accepted for apple-touch-icon.
  { file: "apple-touch-icon.png", size: 180, viewBox: "0 0 512 512", bg: `<rect width="512" height="512" fill="${PRIMARY}"/>`, color: "#FFFFFF" },
  // Android status bar badge: only the alpha channel is used, so white on transparent, tightly framed.
  { file: "badge-96.png", size: 96, viewBox: "80 100 340 340", bg: "", color: "#FFFFFF" },
];

const BROWSER_CANDIDATES = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

const browser = BROWSER_CANDIDATES.find((p) => existsSync(p));
if (!browser) {
  console.error("No Chromium browser found. Set BROWSER_PATH.");
  process.exit(1);
}

function pngSize(path) {
  const buf = readFileSync(path);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const workDir = mkdtempSync(join(tmpdir(), "medflow-icons-"));
try {
  for (const v of VARIANTS) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${v.viewBox}" width="${v.size}" height="${v.size}">${v.bg}${GLYPH(v.color)}</svg>`;
    const html = `<!doctype html><html><head><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}svg{display:block}</style></head><body>${svg}</body></html>`;
    const htmlPath = join(workDir, `${v.file}.html`);
    writeFileSync(htmlPath, html);
    const outPath = join(OUT_DIR, v.file);
    execFileSync(
      browser,
      [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        "--default-background-color=00000000",
        `--user-data-dir=${join(workDir, "profile")}`,
        `--window-size=${v.size},${v.size}`,
        `--screenshot=${outPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: "ignore" },
    );
    const { width, height } = pngSize(outPath);
    if (width !== v.size || height !== v.size) {
      throw new Error(`${v.file}: expected ${v.size}x${v.size}, got ${width}x${height}`);
    }
    console.log(`${v.file} ${width}x${height}`);
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
