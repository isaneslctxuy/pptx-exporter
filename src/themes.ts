import JSZip from "jszip";
import type { LoadedTheme, ThemeColors, ThemeV1 } from "./types";

/**
 * Minimal subset of Obsidian's DataAdapter needed for Vault-only I/O.
 * Kept as a structural interface so tests can pass a mock adapter without Obsidian runtime.
 */
export interface VaultAdapterLike {
  exists(normalizedPath: string): Promise<boolean>;
  list(normalizedPath: string): Promise<{ files: string[]; folders: string[] }>;
  read(normalizedPath: string): Promise<string>;
  readBinary(normalizedPath: string): Promise<ArrayBuffer>;
  write(normalizedPath: string, data: string): Promise<void>;
  writeBinary(normalizedPath: string, data: ArrayBuffer): Promise<void>;
  mkdir(normalizedPath: string): Promise<void>;
}

export const BUILT_IN_THEMES: ThemeV1[] = [
  {
    "schemaVersion": 1,
    "id": "free-clean-light",
    "name": "Clean Light",
    "nameZh": "极简浅白",
    "category": "built-in",
    "description": "Clean Light slide theme for native editable PPTX exports.",
    "layout": "LAYOUT_16x9",
    "colors": {
      "background": "FFFFFF",
      "surface": "F8FAFC",
      "text": "1F2937",
      "muted": "6B7280",
      "primary": "111827",
      "accent": "2C3A47",
      "border": "D1D5DB",
      "codeBg": "F3F4F6",
      "codeText": "1F2937",
      "tableHeaderBg": "2C3A47",
      "tableHeaderText": "FFFFFF",
      "tableStripeBg": "F9FAFB"
    },
    "fonts": {
      "heading": "Microsoft YaHei",
      "body": "Microsoft YaHei",
      "mono": "Consolas",
      "headingLatin": "Calibri",
      "bodyLatin": "Calibri"
    },
    "sizes": {
      "coverTitle": 36,
      "coverSubtitle": 17,
      "slideTitle": 24,
      "body": 15,
      "table": 12,
      "code": 11,
      "footer": 10
    },
    "margins": {
      "top": 0.55,
      "right": 0.65,
      "bottom": 0.5,
      "left": 0.65
    },
    "backgroundImages": {
      "cover": null,
      "content": null
    },
    "decorations": {
      "titleRule": {
        "enabled": true,
        "height": 0.03,
        "color": "accent"
      },
      "leftBar": {
        "enabled": false,
        "width": 0.08,
        "color": "primary"
      },
      "coverStyle": "left",
      "showSlideNumber": true,
      "footerText": ""
    }
  },
  {
    "schemaVersion": 1,
    "id": "free-ink-dark",
    "name": "Ink Dark",
    "nameZh": "极简深墨",
    "category": "built-in",
    "description": "Ink Dark slide theme for native editable PPTX exports.",
    "layout": "LAYOUT_16x9",
    "colors": {
      "background": "181C22",
      "surface": "20262E",
      "text": "E5E9F0",
      "muted": "94A3B8",
      "primary": "F8FAFC",
      "accent": "88C0D0",
      "border": "334155",
      "codeBg": "11151A",
      "codeText": "D8DEE9",
      "tableHeaderBg": "2C3A47",
      "tableHeaderText": "F8FAFC",
      "tableStripeBg": "1E242C"
    },
    "fonts": {
      "heading": "Microsoft YaHei",
      "body": "Microsoft YaHei",
      "mono": "Consolas",
      "headingLatin": "Calibri",
      "bodyLatin": "Calibri"
    },
    "sizes": {
      "coverTitle": 36,
      "coverSubtitle": 17,
      "slideTitle": 24,
      "body": 15,
      "table": 12,
      "code": 11,
      "footer": 10
    },
    "margins": {
      "top": 0.55,
      "right": 0.65,
      "bottom": 0.5,
      "left": 0.65
    },
    "backgroundImages": {
      "cover": null,
      "content": null
    },
    "decorations": {
      "titleRule": {
        "enabled": false,
        "height": 0.03,
        "color": "accent"
      },
      "leftBar": {
        "enabled": true,
        "width": 0.08,
        "color": "primary"
      },
      "coverStyle": "left",
      "showSlideNumber": true,
      "footerText": ""
    }
  }
];

const HEX6_RE = /^[0-9A-Fa-f]{6}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_PNG_RE = /^[a-zA-Z0-9._-]+.png$/i;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function isHex6(val: unknown): val is string {
  return typeof val === "string" && HEX6_RE.test(val);
}

function isPosNum(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val) && val > 0;
}

function isNonNegNum(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0;
}

function isNonEmptyStr(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

const REQUIRED_COLOR_KEYS: (keyof ThemeColors)[] = [
  "background",
  "surface",
  "text",
  "muted",
  "primary",
  "accent",
  "border",
  "codeBg",
  "codeText",
  "tableHeaderBg",
  "tableHeaderText",
  "tableStripeBg",
];

/**
 * Validates an untrusted JSON object against Theme Schema v1.
 */
export function validateThemeV1(raw: unknown): ThemeV1 | null {
  if (!isRecord(raw)) return null;
  if (raw.schemaVersion !== 1) return null;
  if (typeof raw.id !== "string" || !SAFE_ID_RE.test(raw.id)) return null;
  if (!isNonEmptyStr(raw.name)) return null;
  if (!isNonEmptyStr(raw.category)) return null;
  if (typeof raw.description !== "string") return null;
  if (raw.layout !== "LAYOUT_16x9") return null;

  // Colors
  if (!isRecord(raw.colors)) return null;
  const colors = {} as ThemeColors;
  for (const key of REQUIRED_COLOR_KEYS) {
    const c = raw.colors[key];
    if (!isHex6(c)) return null;
    colors[key] = c.toUpperCase();
  }

  // Fonts
  if (!isRecord(raw.fonts)) return null;
  if (
    !isNonEmptyStr(raw.fonts.heading) ||
    !isNonEmptyStr(raw.fonts.body) ||
    !isNonEmptyStr(raw.fonts.mono) ||
    !isNonEmptyStr(raw.fonts.headingLatin) ||
    !isNonEmptyStr(raw.fonts.bodyLatin)
  ) {
    return null;
  }

  // Sizes
  if (!isRecord(raw.sizes)) return null;
  if (
    !isPosNum(raw.sizes.coverTitle) ||
    !isPosNum(raw.sizes.coverSubtitle) ||
    !isPosNum(raw.sizes.slideTitle) ||
    !isPosNum(raw.sizes.body) ||
    !isPosNum(raw.sizes.table) ||
    !isPosNum(raw.sizes.code) ||
    !isPosNum(raw.sizes.footer)
  ) {
    return null;
  }

  // Margins
  if (!isRecord(raw.margins)) return null;
  if (
    !isNonNegNum(raw.margins.top) ||
    !isNonNegNum(raw.margins.right) ||
    !isNonNegNum(raw.margins.bottom) ||
    !isNonNegNum(raw.margins.left)
  ) {
    return null;
  }

  // Optional background images (must be simple relative .png filenames)
  let backgroundImages: ThemeV1["backgroundImages"] | undefined;
  if (raw.backgroundImages !== undefined && raw.backgroundImages !== null) {
    if (!isRecord(raw.backgroundImages)) return null;
    const bg: { cover?: string; content?: string } = {};
    if (typeof raw.backgroundImages.cover === "string" && raw.backgroundImages.cover.length > 0) {
      if (!SAFE_PNG_RE.test(raw.backgroundImages.cover)) return null;
      bg.cover = raw.backgroundImages.cover;
    }
    if (typeof raw.backgroundImages.content === "string" && raw.backgroundImages.content.length > 0) {
      if (!SAFE_PNG_RE.test(raw.backgroundImages.content)) return null;
      bg.content = raw.backgroundImages.content;
    }
    if (bg.cover || bg.content) {
      backgroundImages = bg;
    }
  }

  // Decorations
  if (!isRecord(raw.decorations)) return null;
  const dec = raw.decorations;
  if (!isRecord(dec.titleRule) || !isRecord(dec.leftBar)) return null;
  if (
    typeof dec.titleRule.enabled !== "boolean" ||
    !isNonNegNum(dec.titleRule.height) ||
    !isNonEmptyStr(dec.titleRule.color)
  ) {
    return null;
  }
  if (
    typeof dec.leftBar.enabled !== "boolean" ||
    !isNonNegNum(dec.leftBar.width) ||
    !isNonEmptyStr(dec.leftBar.color)
  ) {
    return null;
  }
  if (
    dec.coverStyle !== "left" &&
    dec.coverStyle !== "center" &&
    dec.coverStyle !== "split"
  ) {
    return null;
  }
  if (typeof dec.showSlideNumber !== "boolean") return null;
  const footerText = typeof dec.footerText === "string" ? dec.footerText : "";

  return {
    schemaVersion: 1,
    id: raw.id,
    name: raw.name.trim(),
    nameZh: typeof raw.nameZh === "string" ? raw.nameZh.trim() : undefined,
    category: raw.category.trim(),
    description: raw.description,
    layout: "LAYOUT_16x9",
    colors,
    fonts: {
      heading: raw.fonts.heading.trim(),
      body: raw.fonts.body.trim(),
      mono: raw.fonts.mono.trim(),
      headingLatin: raw.fonts.headingLatin.trim(),
      bodyLatin: raw.fonts.bodyLatin.trim(),
    },
    sizes: {
      coverTitle: raw.sizes.coverTitle,
      coverSubtitle: raw.sizes.coverSubtitle,
      slideTitle: raw.sizes.slideTitle,
      body: raw.sizes.body,
      table: raw.sizes.table,
      code: raw.sizes.code,
      footer: raw.sizes.footer,
    },
    margins: {
      top: raw.margins.top,
      right: raw.margins.right,
      bottom: raw.margins.bottom,
      left: raw.margins.left,
    },
    backgroundImages,
    decorations: {
      titleRule: {
        enabled: dec.titleRule.enabled,
        height: dec.titleRule.height,
        color: dec.titleRule.color,
      },
      leftBar: {
        enabled: dec.leftBar.enabled,
        width: dec.leftBar.width,
        color: dec.leftBar.color,
      },
      coverStyle: dec.coverStyle,
      showSlideNumber: dec.showSlideNumber,
      footerText,
    },
  };
}

export function normalizeVaultPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").replace(/\/+/g, "/");
}

/**
 * Loads built-in themes and merges any valid custom themes found in <vault>/<themesFolder>/<id>/theme.json.
 */
export async function loadAllThemes(
  adapter: VaultAdapterLike,
  themesFolder: string
): Promise<LoadedTheme[]> {
  const map = new Map<string, LoadedTheme>();
  for (const t of BUILT_IN_THEMES) {
    map.set(t.id, { theme: t, source: "built-in" });
  }

  const cleanFolder = normalizeVaultPath(themesFolder);
  if (!cleanFolder) {
    return Array.from(map.values());
  }

  try {
    if (!(await adapter.exists(cleanFolder))) {
      return Array.from(map.values());
    }
    const listing = await adapter.list(cleanFolder);
    for (const subFolder of listing.folders) {
      const themeJsonPath = `${normalizeVaultPath(subFolder)}/theme.json`;
      if (!(await adapter.exists(themeJsonPath))) continue;
      try {
        const rawText = await adapter.read(themeJsonPath);
        const parsed: unknown = JSON.parse(rawText);
        const validated = validateThemeV1(parsed);
        if (validated) {
          map.set(validated.id, {
            theme: validated,
            source: "vault",
            folderPath: normalizeVaultPath(subFolder),
          });
        }
      } catch {
        // Ignore malformed theme JSON files silently so one bad file never breaks export
      }
    }
  } catch {
    // Ignore unreadable themes folder
  }

  return Array.from(map.values());
}

export interface ZipImportResult {
  imported: string[];
  skipped: string[];
  rejected: string[];
}

export function isSafeZipEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.includes("\0")) return false;
  if (entryPath.startsWith("/") || entryPath.startsWith("\\")) return false;
  if (entryPath.includes("\\")) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  const segments = entryPath.split("/");
  for (const seg of segments) {
    if (seg === ".." || seg === ".") return false;
  }
  return true;
}

/**
 * Pure-JS ZIP importer: extracts valid theme folders (theme.json + .png only)
 * into <vault>/<themesFolder>/<theme-id>/. Rejects path traversal and disallowed files.
 */
export async function importThemePackZip(
  zipBytes: Uint8Array,
  adapter: VaultAdapterLike,
  themesFolder: string
): Promise<ZipImportResult> {
  const result: ZipImportResult = {
    imported: [],
    skipped: [],
    rejected: [],
  };

  const cleanRoot = normalizeVaultPath(themesFolder);
  if (!cleanRoot) {
    throw new Error("Themes folder path cannot be empty.");
  }

  const zip = await JSZip.loadAsync(zipBytes);

  // Group candidate files by parent folder path
  interface FolderBundle {
    themeJsonEntry?: JSZip.JSZipObject;
    pngEntries: { fileName: string; entry: JSZip.JSZipObject }[];
  }
  const bundles = new Map<string, FolderBundle>();

  for (const [rawPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;

    // Ignore macOS archive metadata
    if (
      rawPath.startsWith("__MACOSX/") ||
      rawPath.endsWith("/.DS_Store") ||
      rawPath === ".DS_Store"
    ) {
      continue;
    }

    if (!isSafeZipEntryPath(rawPath)) {
      result.rejected.push(rawPath);
      continue;
    }

    const parts = rawPath.split("/").filter(Boolean);
    if (parts.length < 2) {
      // Top-level files like LICENSE.txt or README.md are skipped cleanly
      result.skipped.push(rawPath);
      continue;
    }

    const fileName = parts[parts.length - 1];
    const parentDir = parts.slice(0, -1).join("/");

    if (fileName === "theme.json") {
      const b = bundles.get(parentDir) ?? { pngEntries: [] };
      b.themeJsonEntry = entry;
      bundles.set(parentDir, b);
    } else if (SAFE_PNG_RE.test(fileName)) {
      const b = bundles.get(parentDir) ?? { pngEntries: [] };
      b.pngEntries.push({ fileName, entry });
      bundles.set(parentDir, b);
    } else if (
      fileName === "manifest.json" ||
      /\.(md|txt)$/i.test(fileName)
    ) {
      // Benign pack documentation, license, manifest, or starter outline files
      result.skipped.push(rawPath);
    } else {
      // Disallowed extension (e.g. .js, .html, .svg, .sh, binaries)
      result.rejected.push(rawPath);
    }
  }

  if (!(await adapter.exists(cleanRoot))) {
    await adapter.mkdir(cleanRoot);
  }

  for (const [parentDir, bundle] of bundles.entries()) {
    if (!bundle.themeJsonEntry) {
      result.skipped.push(parentDir);
      continue;
    }

    let validated: ThemeV1 | null = null;
    let jsonText = "";
    try {
      jsonText = await bundle.themeJsonEntry.async("string");
      validated = validateThemeV1(JSON.parse(jsonText));
    } catch {
      validated = null;
    }

    if (!validated) {
      result.rejected.push(`${parentDir}/theme.json`);
      continue;
    }

    // Use validated theme.id as folder name (already guaranteed SAFE_ID_RE)
    const targetDir = `${cleanRoot}/${validated.id}`;
    if (!(await adapter.exists(targetDir))) {
      await adapter.mkdir(targetDir);
    }

    await adapter.write(`${targetDir}/theme.json`, jsonText);

    for (const png of bundle.pngEntries) {
      const pngBytes = await png.entry.async("uint8array");
      const ab = pngBytes.buffer.slice(
        pngBytes.byteOffset,
        pngBytes.byteOffset + pngBytes.byteLength
      ) as ArrayBuffer;
      await adapter.writeBinary(`${targetDir}/${png.fileName}`, ab);
    }

    if (!result.imported.includes(validated.id)) {
      result.imported.push(validated.id);
    }
  }

  return result;
}
