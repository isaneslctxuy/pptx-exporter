import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type PptxExporterPlugin from "./main";
import { importThemePackZip, loadAllThemes } from "./themes";
import type { FontPreset, LoadedTheme, SlideSplitMode } from "./types";

/**
 * Placeholder for the optional Creem Pro Theme Pack product URL.
 * Replace with the live Creem URL once the product is published.
 * Per Obsidian Developer Policy, this is never placed in manifest.json fundingUrl.
 */
export const CREEM_PRO_PACK_URL = "https://www.creem.io/product/prod_76OAV4TRZTmPq147ycVp6r";

export class PptxExporterSettingTab extends PluginSettingTab {
  private readonly plugin: PptxExporterPlugin;
  private loadedThemes: LoadedTheme[] = [];

  constructor(app: App, plugin: PptxExporterPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    void this.renderAsync();
  }

  private async renderAsync(): Promise<void> {
    const { containerEl } = this;
    containerEl.empty();

    this.loadedThemes = await loadAllThemes(
      this.app.vault.adapter,
      this.plugin.settings.themesFolder
    );

    new Setting(containerEl).setName("PPTX Exporter settings").setHeading();

    new Setting(containerEl)
      .setName("Default theme")
      .setDesc("Theme used when exporting a note directly without the picker modal.")
      .addDropdown((dropdown) => {
        for (const item of this.loadedThemes) {
          const suffix = item.source === "vault" ? " (Vault)" : " (Built-in)";
          dropdown.addOption(item.theme.id, `${item.theme.name}${suffix}`);
        }
        const hasCurrent = this.loadedThemes.some(
          (t) => t.theme.id === this.plugin.settings.defaultThemeId
        );
        dropdown.setValue(
          hasCurrent ? this.plugin.settings.defaultThemeId : "free-clean-light"
        );
        dropdown.onChange(async (value) => {
          this.plugin.settings.defaultThemeId = value;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Slide split mode")
      .setDesc(
        "Auto splits on horizontal rules (---) if present outside code blocks, otherwise on second-level headings (##)."
      )
      .addDropdown((dropdown) => {
        dropdown.addOption("auto", "Auto (horizontal rule or H2)");
        dropdown.addOption("hr", "Horizontal rule (---)");
        dropdown.addOption("h2", "Second-level heading (##)");
        dropdown.setValue(this.plugin.settings.splitMode);
        dropdown.onChange(async (value) => {
          this.plugin.settings.splitMode = value as SlideSplitMode;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Font preset")
      .setDesc(
        "Override theme fonts for CJK or Latin decks. Font names only; no font files are bundled."
      )
      .addDropdown((dropdown) => {
        dropdown.addOption("auto", "Auto (theme default)");
        dropdown.addOption("cjk-sans", "CJK sans-serif (Microsoft YaHei)");
        dropdown.addOption("cjk-serif", "CJK serif (SimSun)");
        dropdown.addOption("latin", "Latin (theme Latin stack)");
        dropdown.setValue(this.plugin.settings.fontPreset);
        dropdown.onChange(async (value) => {
          this.plugin.settings.fontPreset = value as FontPreset;
          await this.plugin.saveSettings();
        });
      });

    new Setting(containerEl)
      .setName("Output folder")
      .setDesc(
        "Folder inside your vault where exported .pptx files are saved. Leave blank to save beside the source note."
      )
      .addText((text) => {
        text
          .setPlaceholder("Same folder as note")
          .setValue(this.plugin.settings.outputFolder)
          .onChange(async (value) => {
            this.plugin.settings.outputFolder = value.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Show ribbon icon")
      .setDesc("Add a quick export button to the left ribbon.")
      .addToggle((toggle) => {
        toggle
          .setValue(this.plugin.settings.showRibbonIcon)
          .onChange(async (value) => {
            this.plugin.settings.showRibbonIcon = value;
            await this.plugin.saveSettings();
            this.plugin.refreshRibbonIcon();
          });
      });

    new Setting(containerEl).setName("Themes").setHeading();

    new Setting(containerEl)
      .setName("Themes folder")
      .setDesc(
        "Folder inside your vault where custom or imported theme packs are stored."
      )
      .addText((text) => {
        text
          .setPlaceholder("PPTX Themes")
          .setValue(this.plugin.settings.themesFolder)
          .onChange(async (value) => {
            this.plugin.settings.themesFolder = value.trim() || "PPTX Themes";
            await this.plugin.saveSettings();
          });
      });

    // Hidden file input for pure-browser ZIP import (no Node fs, no network)
    const fileInput = containerEl.createEl("input", {
      type: "file",
      cls: "pptx-exporter-hidden-input",
    });
    fileInput.setAttr("accept", ".zip");
    fileInput.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        void (async () => {
          try {
            const buffer = reader.result as ArrayBuffer;
            const bytes = new Uint8Array(buffer);
            const res = await importThemePackZip(
              bytes,
              this.app.vault.adapter,
              this.plugin.settings.themesFolder
            );
            if (res.imported.length > 0) {
              new Notice(
                `Imported ${res.imported.length} theme(s): ${res.imported.join(", ")}`
              );
            } else {
              new Notice("No valid theme.json folders were found in the ZIP archive.");
            }
            if (res.rejected.length > 0) {
              new Notice(
                `Skipped ${res.rejected.length} disallowed or invalid entry(s) in the ZIP.`
              );
            }
            await this.renderAsync();
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            new Notice(`Failed to import theme pack: ${msg}`);
          } finally {
            fileInput.value = "";
          }
        })();
      };
      reader.readAsArrayBuffer(file);
    });

    new Setting(containerEl)
      .setName("Import theme pack (.zip)")
      .setDesc(
        "Extract valid theme folders (theme.json and .png backgrounds only) into your vault themes folder."
      )
      .addButton((btn) => {
        btn
          .setButtonText("Import theme pack (.zip)")
          .setCta()
          .onClick(() => {
            fileInput.click();
          });
      });

    // List installed themes
    const listHeading = containerEl.createEl("p", {
      cls: "pptx-exporter-settings-note",
      text: `Available themes (${this.loadedThemes.length}):`,
    });
    void listHeading;
    const ul = containerEl.createEl("ul", { cls: "pptx-exporter-theme-list" });
    for (const item of this.loadedThemes) {
      const label =
        item.source === "vault"
          ? `${item.theme.name} (${item.theme.id}) — Vault`
          : `${item.theme.name} (${item.theme.id}) — Built-in`;
      ul.createEl("li", { text: label });
    }

    // Restrained optional Pro theme pack disclosure
    const proBox = containerEl.createDiv({ cls: "pptx-exporter-pro-box" });
    proBox.createEl("strong", { text: "Optional Pro theme pack" });
    proBox.createEl("p", {
      text: "The PPTX Exporter plugin is free and open source (MIT), with full export features and two built-in themes. An optional commercial theme pack with additional slide designs is available separately on Creem as a local ZIP download.",
    });
    if (CREEM_PRO_PACK_URL) {
      const linkP = proBox.createEl("p");
      const link = linkP.createEl("a", {
        text: "View optional Pro theme pack on Creem",
        href: CREEM_PRO_PACK_URL,
      });
      link.setAttr("target", "_blank");
      link.setAttr("rel", "noopener noreferrer");
    } else {
      proBox.createEl("p", {
        text: "Pro theme pack store link: TBD (will be added when the Creem product is published).",
      });
    }
  }
}
