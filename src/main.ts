import { Notice, Plugin, TFile, normalizePath } from "obsidian";
import { ExportPptxModal } from "./export-modal";
import { parseMarkdownToDeck } from "./parser";
import { renderDeckToPptx } from "./renderer";
import { PptxExporterSettingTab } from "./settings";
import { loadAllThemes, normalizeVaultPath } from "./themes";
import {
  DEFAULT_SETTINGS,
  type LoadedTheme,
  type PluginSettings,
  type SlideSplitMode,
} from "./types";

export default class PptxExporterPlugin extends Plugin {
  settings: PluginSettings = { ...DEFAULT_SETTINGS };
  private ribbonIconEl: HTMLElement | null = null;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addSettingTab(new PptxExporterSettingTab(this.app, this));

    // Commands (no default hotkeys per Obsidian Developer Policy)
    this.addCommand({
      id: "export-current-note-pptx",
      name: "Export current note to PPTX",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md") return false;
        if (!checking) {
          void this.exportFile(file);
        }
        return true;
      },
    });

    this.addCommand({
      id: "export-current-note-pptx-choose-theme",
      name: "Export current note to PPTX (choose theme)",
      checkCallback: (checking: boolean) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md") return false;
        if (!checking) {
          void this.openExportModal(file);
        }
        return true;
      },
    });

    // File menu item on Markdown notes
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (file instanceof TFile && file.extension === "md") {
          menu.addItem((item) => {
            item
              .setTitle("Export to PPTX")
              .setIcon("presentation")
              .onClick(() => {
                void this.openExportModal(file);
              });
          });
        }
      })
    );

    this.refreshRibbonIcon();
  }

  onunload(): void {
    if (this.ribbonIconEl) {
      this.ribbonIconEl.remove();
      this.ribbonIconEl = null;
    }
  }

  refreshRibbonIcon(): void {
    if (this.ribbonIconEl) {
      this.ribbonIconEl.remove();
      this.ribbonIconEl = null;
    }
    if (this.settings.showRibbonIcon) {
      this.ribbonIconEl = this.addRibbonIcon(
        "presentation",
        "Export current note to PPTX",
        () => {
          const file = this.app.workspace.getActiveFile();
          if (!file || file.extension !== "md") {
            new Notice("Open a Markdown note to export to PPTX.");
            return;
          }
          void this.openExportModal(file);
        }
      );
    }
  }

  async loadSettings(): Promise<void> {
    const saved = (await this.loadData()) as Partial<PluginSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved ?? {});
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private computeDefaultOutputPath(file: TFile): string {
    const fileName = `${file.basename}.pptx`;
    const customFolder = normalizeVaultPath(this.settings.outputFolder);
    if (customFolder) {
      return normalizePath(`${customFolder}/${fileName}`);
    }
    const parentPath = file.parent?.path ?? "";
    if (!parentPath || parentPath === "/") {
      return normalizePath(fileName);
    }
    return normalizePath(`${parentPath}/${fileName}`);
  }

  async openExportModal(file: TFile): Promise<void> {
    const markdown = await this.app.vault.read(file);
    const themes = await loadAllThemes(
      this.app.vault.adapter,
      this.settings.themesFolder
    );
    const deckPreview = parseMarkdownToDeck(
      markdown,
      file.basename,
      this.settings.splitMode
    );
    const preferredThemeId =
      deckPreview.frontmatter.theme &&
      themes.some((t) => t.theme.id === deckPreview.frontmatter.theme)
        ? deckPreview.frontmatter.theme
        : themes.some((t) => t.theme.id === this.settings.defaultThemeId)
          ? this.settings.defaultThemeId
          : "free-clean-light";

    const modal = new ExportPptxModal(
      this.app,
      file,
      markdown,
      themes,
      {
        themeId: preferredThemeId,
        splitMode: this.settings.splitMode,
        outputPath: this.computeDefaultOutputPath(file),
      },
      async (choices) => {
        await this.exportFile(file, choices);
      }
    );
    modal.open();
  }

  private async ensureParentFolder(filePath: string): Promise<void> {
    const parts = normalizePath(filePath).split("/");
    if (parts.length <= 1) return;
    let current = "";
    for (let i = 0; i < parts.length - 1; i++) {
      current = current ? `${current}/${parts[i]}` : parts[i];
      if (!(await this.app.vault.adapter.exists(current))) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  private async resolveVaultImage(
    sourceFile: TFile,
    target: string
  ): Promise<Uint8Array | null> {
    const decoded = decodeURIComponent(target.trim());
    // 1. Resolve via Obsidian metadataCache (handles wikilinks & relative paths)
    const linked = this.app.metadataCache.getFirstLinkpathDest(
      decoded,
      sourceFile.path
    );
    if (linked instanceof TFile) {
      const ab = await this.app.vault.readBinary(linked);
      return new Uint8Array(ab);
    }

    // 2. Fallback: direct relative path inside Vault
    const parentPath = sourceFile.parent?.path ?? "";
    const candidatePath =
      parentPath && parentPath !== "/" && !decoded.startsWith("/")
        ? normalizePath(`${parentPath}/${decoded}`)
        : normalizePath(decoded);
    const direct = this.app.vault.getAbstractFileByPath(candidatePath);
    if (direct instanceof TFile) {
      const ab = await this.app.vault.readBinary(direct);
      return new Uint8Array(ab);
    }

    return null;
  }

  async exportFile(
    file: TFile,
    overrides?: {
      themeId?: string;
      splitMode?: SlideSplitMode;
      outputPath?: string;
    }
  ): Promise<void> {
    try {
      const markdown = await this.app.vault.read(file);
      const splitMode = overrides?.splitMode ?? this.settings.splitMode;
      const deck = parseMarkdownToDeck(markdown, file.basename, splitMode);

      const themes = await loadAllThemes(
        this.app.vault.adapter,
        this.settings.themesFolder
      );
      const requestedThemeId =
        overrides?.themeId ??
        deck.frontmatter.theme ??
        this.settings.defaultThemeId;
      const loaded: LoadedTheme =
        themes.find((t) => t.theme.id === requestedThemeId) ?? themes[0];

      const pptxBytes = await renderDeckToPptx(deck, {
        theme: loaded.theme,
        fontPreset: this.settings.fontPreset,
        resolveImage: async (target) => this.resolveVaultImage(file, target),
        resolveThemeAsset: loaded.folderPath
          ? async (fileName) => {
              const assetPath = normalizePath(`${loaded.folderPath}/${fileName}`);
              if (await this.app.vault.adapter.exists(assetPath)) {
                const ab = await this.app.vault.adapter.readBinary(assetPath);
                return new Uint8Array(ab);
              }
              return null;
            }
          : undefined,
      });

      let outPath = overrides?.outputPath?.trim()
        ? normalizePath(overrides.outputPath.trim())
        : this.computeDefaultOutputPath(file);
      if (!outPath.toLowerCase().endsWith(".pptx")) {
        outPath = `${outPath}.pptx`;
      }

      await this.ensureParentFolder(outPath);

      const arrayBuffer = pptxBytes.buffer.slice(
        pptxBytes.byteOffset,
        pptxBytes.byteOffset + pptxBytes.byteLength
      ) as ArrayBuffer;

      const existing = this.app.vault.getAbstractFileByPath(outPath);
      if (existing instanceof TFile) {
        await this.app.vault.modifyBinary(existing, arrayBuffer);
      } else {
        await this.app.vault.createBinary(outPath, arrayBuffer);
      }

      new Notice(
        `Exported ${deck.slides.length} slide(s) to ${outPath} (${loaded.theme.name}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      new Notice(`PPTX export failed: ${msg}`);
      throw err;
    }
  }
}
