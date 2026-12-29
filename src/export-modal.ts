import { App, Modal, Setting, TFile } from "obsidian";
import { parseMarkdownToDeck } from "./parser";
import type { LoadedTheme, SlideSplitMode } from "./types";

export interface ExportModalChoices {
  themeId: string;
  splitMode: SlideSplitMode;
  outputPath: string;
}

export class ExportPptxModal extends Modal {
  private readonly markdown: string;
  private readonly file: TFile;
  private readonly themes: LoadedTheme[];
  private readonly onSubmit: (choices: ExportModalChoices) => Promise<void>;

  private selectedThemeId: string;
  private selectedSplitMode: SlideSplitMode;
  private outputPath: string;

  constructor(
    app: App,
    file: TFile,
    markdown: string,
    themes: LoadedTheme[],
    initial: ExportModalChoices,
    onSubmit: (choices: ExportModalChoices) => Promise<void>
  ) {
    super(app);
    this.file = file;
    this.markdown = markdown;
    this.themes = themes;
    this.selectedThemeId = initial.themeId;
    this.selectedSplitMode = initial.splitMode;
    this.outputPath = initial.outputPath;
    this.onSubmit = onSubmit;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("pptx-exporter-modal");

    contentEl.createEl("h2", { text: "Export note to PPTX" });

    const summaryEl = contentEl.createDiv({ cls: "pptx-exporter-summary" });
    const updateSummary = () => {
      const deck = parseMarkdownToDeck(
        this.markdown,
        this.file.basename,
        this.selectedSplitMode
      );
      const slideCount = deck.slides.length;
      const coverNote =
        deck.slides[0]?.kind === "cover" ? " (including cover slide)" : "";
      summaryEl.setText(
        `Source: ${this.file.path} · Preview: ${slideCount} ${
          slideCount === 1 ? "slide" : "slides"
        }${coverNote}`
      );
    };
    updateSummary();

    new Setting(contentEl)
      .setName("Theme")
      .setDesc("Choose a built-in or imported vault theme.")
      .addDropdown((dropdown) => {
        for (const item of this.themes) {
          const suffix = item.source === "vault" ? " (Vault)" : " (Built-in)";
          dropdown.addOption(item.theme.id, `${item.theme.name}${suffix}`);
        }
        dropdown.setValue(this.selectedThemeId);
        dropdown.onChange((value) => {
          this.selectedThemeId = value;
        });
      });

    new Setting(contentEl)
      .setName("Slide split mode")
      .setDesc("Choose how slides are separated in this note.")
      .addDropdown((dropdown) => {
        dropdown.addOption("auto", "Auto (horizontal rule or H2)");
        dropdown.addOption("hr", "Horizontal rule (---)");
        dropdown.addOption("h2", "Second-level heading (##)");
        dropdown.setValue(this.selectedSplitMode);
        dropdown.onChange((value) => {
          this.selectedSplitMode = value as SlideSplitMode;
          updateSummary();
        });
      });

    new Setting(contentEl)
      .setName("Output path")
      .setDesc("Destination .pptx file path inside your vault.")
      .addText((text) => {
        text.setValue(this.outputPath);
        text.onChange((value) => {
          this.outputPath = value.trim();
        });
      });

    const actions = contentEl.createDiv({ cls: "pptx-exporter-actions" });

    const cancelBtn = actions.createEl("button", { text: "Cancel" });
    cancelBtn.addEventListener("click", () => this.close());

    const exportBtn = actions.createEl("button", {
      text: "Export PPTX",
      cls: "mod-cta",
    });
    exportBtn.addEventListener("click", () => {
      void (async () => {
        exportBtn.disabled = true;
        exportBtn.setText("Exporting...");
        try {
          await this.onSubmit({
            themeId: this.selectedThemeId,
            splitMode: this.selectedSplitMode,
            outputPath: this.outputPath,
          });
          this.close();
        } catch {
          exportBtn.disabled = false;
          exportBtn.setText("Export PPTX");
        }
      })();
    });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
