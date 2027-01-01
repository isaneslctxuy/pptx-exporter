# PPTX Exporter

PPTX Exporter turns your Obsidian Markdown notes into native, editable PowerPoint (.pptx) presentations, running locally without Pandoc, Marp, Chrome, or LibreOffice.

**Free & Open Source (MIT) + Optional Paid Theme Pack ($19 one-time on Creem).** Every export feature is free; the optional pack adds 12 slide themes and 6 Markdown presentation outlines.

![Illustration of a Markdown note and editable PowerPoint slides](https://raw.githubusercontent.com/isaneslctxuy/pptx-exporter/main/docs/images/readme-before-after-1200x675.png)

## Features

- **Slide splitting:** Separate slides with second-level headings (`##`) or horizontal rules (`---`). The default **Auto (horizontal rule or H2)** mode uses horizontal rules if the note contains any outside code blocks, and otherwise splits on second-level headings. Change this under **Slide split mode**. Long content slides and lists are continued on additional slides.
- **Editable content:** Export 16:9 slides with editable text, headings, bullet and numbered lists, tables, code blocks, blockquotes, and speaker notes. Bold, italic, and inline code formatting are supported.
- **Local images:** Embed PNG and JPEG images from your vault with `![[diagram.png]]` or `![Diagram](assets/diagram.png)`, preserving their aspect ratio.
- **Offline export:** Works offline on Obsidian desktop and mobile. Requires Obsidian 1.5.0 or later.
- **Clean output:** The plugin adds no watermarks or advertising slides.
- **Themes and fonts:** Includes two built-in themes, **Clean Light** and **Ink Dark**, and supports importing custom JSON themes. Choose **Auto (theme default)**, **CJK sans-serif (Microsoft YaHei)**, **CJK serif (SimSun)**, or **Latin (theme Latin stack)** under **Font preset**.

## Installation

### From Obsidian

1. Open **Settings → Community plugins**. Turn off restricted mode if it is enabled.
2. Select **Browse**, search for **PPTX Exporter**, then select **Install** and **Enable**.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from [GitHub Releases](https://github.com/isaneslctxuy/pptx-exporter/releases).
2. Put the three files in `<your vault>/.obsidian/plugins/pptx-exporter/`. If your vault uses a different configuration folder, use that folder instead of `.obsidian`.
3. Reload Obsidian and enable **PPTX Exporter** under **Settings → Community plugins**.

## Quick start

1. Open a Markdown note, for example:

~~~markdown
---
theme: free-clean-light
---

# Quarterly Review

Summary for the team

---

## Results

- Revenue increased
- Support response time decreased

<!-- notes: Mention the change in support staffing. -->

---

## Next steps

1. Finalize the plan
2. Share the timeline
~~~

2. Run **PPTX Exporter: Export current note to PPTX** from the command palette to export with the theme set in the note or the **Default theme** setting.
   To choose settings for each export, run **PPTX Exporter: Export current note to PPTX (choose theme)**, or use the ribbon icon or **Export to PPTX** in the note's file menu. In the **Export note to PPTX** dialog, set **Theme**, **Slide split mode**, and **Output path**, then select **Export PPTX**.
3. Open the generated file in your vault. By default, it is saved beside the note with the same name and a `.pptx` extension. Set **Output folder** in the plugin settings to use another folder inside the vault.

### Markdown syntax

- **Slide breaks:** With the default **Auto** mode, if your note contains any `---` separator in its body, `##` headings do not start new slides. Remove the separators or select **Second-level heading (##)** to split only on headings.
- **Cover and per-note theme:** Optional frontmatter supports `title`, `subtitle`, `author`, `date`, and `theme` (a theme ID such as `free-clean-light` or `free-ink-dark`). A known `theme` in frontmatter takes precedence over **Default theme** during direct export. A note that starts with a short `# Title` section also creates a cover slide.
- **Speaker notes:** Use `<!-- notes: Your notes -->`, a `:::notes` block closed by `:::`, or a line containing only `???` followed by the notes for that slide.
- **Images:** Put each image on its own line.

## Free plugin vs optional Pro theme pack

| | Free plugin | Free plugin + optional Pro theme pack |
|---|---|---|
| Price | Free | $19, one-time purchase on Creem |
| Editable PPTX export, local images, tables, code blocks, speaker notes | Included | Included |
| Themes | 2 built-in themes: **Clean Light** and **Ink Dark** | Both built-in themes + 12 Pro themes, 4 of which include PNG backgrounds |
| Markdown presentation outlines | Not included | 6 outlines |
| Custom JSON themes and ZIP import | Included | Included |
| Export watermarks | None | None |
| License | MIT | Separate pack license in `LICENSE.txt` |

![Preview of the 12 themes in PPTX Exporter Pro Theme Pack (v1)](https://raw.githubusercontent.com/isaneslctxuy/pptx-exporter/main/docs/images/pro-themes-preview-grid.png)

[View PPTX Exporter Pro Theme Pack (v1) on Creem](https://www.creem.io/product/prod_76OAV4TRZTmPq147ycVp6r)

### Included Pro themes

1. **Financial Research Dual-Column** (`pro-finance-dual`)
2. **Executive Consulting** (`pro-consulting-exec`)
3. **Academic Defense Minimal** (`pro-academic-serif`)
4. **Startup Pitch Deck** (`pro-startup-pitch`)
5. **Technical Architecture Dark** (`pro-tech-dark`)
6. **Editorial Magazine** (`pro-editorial-mag`) — includes a 1600×900 PNG background
7. **Product Roadmap** (`pro-product-roadmap`)
8. **Swiss Grid Monochrome** (`pro-swiss-grid`)
9. **Warm Paper Data Narrative** (`pro-warm-data`) — includes a 1600×900 PNG background
10. **Policy & Research Brief** (`pro-policy-brief`)
11. **Xuan-Paper Celadon (宣纸天青)** (`pro-xuan-celadon`) — includes a 1600×900 PNG background
12. **Moonlit Slate (银月墨蓝)** (`pro-moonlit-slate`) — includes a 1600×900 PNG background

### Included Markdown outlines

1. **Q4 Business Review** (`outlines/01-quarterly-business-review.md`)
2. **Equity and Macro Research Note** (`outlines/02-equity-macro-research-note.md`)
3. **Seed Round Pitch** (`outlines/03-seed-startup-pitch-deck.md`)
4. **Thesis Defense** (`outlines/04-academic-paper-defense.md`)
5. **Product Launch Roadmap** (`outlines/05-product-launch-roadmap.md`)
6. **RFC: Local Export Pipeline** (`outlines/06-technical-architecture-rfc.md`)

### Importing a theme pack

1. Download `PPTX-Exporter-Pro-Theme-Pack-v1.zip` from Creem.
2. Open **Settings → PPTX Exporter**. Under **Themes**, select **Import theme pack (.zip)** and choose the ZIP file. You do not need to unzip it.
3. The plugin saves each theme and its background image to `PPTX Themes/<theme-id>/` in your vault. You can change this location under **Themes folder**.
4. Choose an imported theme under **Default theme** or in the export dialog. You can also set its ID as `theme` in a note's frontmatter.

The importer only copies `theme.json` files and their PNG backgrounds. The six outlines, `README.txt`, and `LICENSE.txt` are not copied into your vault. To use an outline, unzip the downloaded file separately, copy the outline's contents into a new Obsidian note, replace the sample text, and export the note.

To install themes manually, unzip the archive and copy each individual `themes/<theme-id>/` folder directly into `PPTX Themes/`, so the result is `PPTX Themes/<theme-id>/theme.json`.

## Limitations and FAQ

- **Which images are supported?** Local PNG and JPEG images stored in your vault. Remote images are not downloaded. Missing or unsupported images appear as an `[Image not found: …]` placeholder.
- **What is not converted?** The plugin does not render LaTeX equations or Mermaid diagrams. Markdown links and wikilinks are exported as plain text, without clickable links. Export produces 16:9 slides only.
- **Will exporting again overwrite my presentation?** Yes. If a file already exists at the output path, the plugin overwrites it. Copy or rename presentations that you have edited, or choose a different **Output path** in the export dialog.
- **Can content overflow a slide?** Pagination is based on estimated content size. A very large single table, code block, or paragraph may still overflow. Review the exported slides and split long content manually if needed.
- **Which fonts are used?** Exported PPTX files do not embed fonts, and neither the plugin nor the theme pack includes font files. The themes name system fonts such as Microsoft YaHei, Calibri, Georgia, and Consolas. With the default **Auto (theme default)** setting, the included themes use Microsoft YaHei for headings and body text; the **Latin (theme Latin stack)** preset uses each theme's Latin fonts. If a font is not installed, your presentation app substitutes another font. Chinese, Japanese, and Korean (CJK) text in particular can have different character widths and line breaks on Windows, macOS, Linux, and mobile, and between PowerPoint, WPS, Keynote, and other apps. Install the named fonts, or install an open-source CJK font such as Noto Sans CJK or Noto Serif CJK, and adjust the text in your presentation app if needed.
- **Can I use exported presentations commercially?** Yes. The plugin is MIT-licensed. Under the Pro theme pack's `LICENSE.txt`, you may use, edit, share, publish, and sell presentations exported with its themes, including commercially, without attribution. The pack license is non-exclusive and non-transferable. You may not resell, share, sublicense, publish, or redistribute the raw pack, the ZIP archive, or its theme JSON, PNG, or outline source files, whether original or modified. Fonts installed on your device remain subject to their own licenses.
- **What is the refund policy for the Pro theme pack?** Refunds are handled according to Creem's refund policy.

## Disclosures and privacy

- **Payments:** The plugin is free and open source under the MIT License. The optional Pro theme pack is sold separately through Creem for $19 as a one-time purchase. The plugin adds no watermarks and shows no purchase popups or repeated purchase reminders.
- **Network use:** The plugin makes zero network requests. Purchase links in this README and in the plugin settings open externally in your browser only when you click them.
- **Telemetry:** None.
- **Account:** No account or license key is required to use the plugin or import themes.
- **File access:** The plugin reads notes and images and saves presentations and imported themes only inside your Obsidian vault. When you import a ZIP, you select the file with a system file picker, and the plugin copies its themes into the vault.

## Support

Report plugin bugs or request features on [GitHub Issues](https://github.com/isaneslctxuy/pptx-exporter/issues). Include your Obsidian version, operating system, and a sample note with private content removed.

For Pro theme pack orders, downloads, or refund questions, contact support@crismon.studio.

## License

The plugin is released under the [MIT License](https://github.com/isaneslctxuy/pptx-exporter/blob/main/LICENSE). The optional Pro theme pack is distributed under the separate license included with the pack.

This community plugin is not affiliated with or endorsed by Obsidian.

## More from our studio

- [Moonlit Ink Atlas](https://community.obsidian.md/plugins/moonlit-ink-atlas), an Obsidian plugin that shows your vault as an offline 3D knowledge graph in Oriental ink-wash and moonlit styles.
- [InkHue](https://isaneslctxuy.github.io/inkhue/), a free daily puzzle about traditional Chinese colors.
- [SelfHost Automation Atlas](https://isaneslctxuy.github.io/selfhost-atlas/), a free index of self-hosted automation projects and n8n workflow scenarios.
- [Ink & Wash NPR](https://github.com/isaneslctxuy/ink-and-wash-npr), a free, open-source (GPL-3.0) Blender add-on for procedural Eastern ink-wash shaders.
