import PptxGenJS from "pptxgenjs";
import { fitContain, getImageDimensions, uint8ArrayToBase64 } from "./image-utils";
import type {
  DeckIR,
  FontPreset,
  InlineRun,
  SlideBlock,
  SlideIR,
  ThemeColors,
  ThemeV1,
} from "./types";

const SLIDE_W = 10.0;
const SLIDE_H = 5.625;

export interface RenderOptions {
  theme: ThemeV1;
  fontPreset: FontPreset;
  resolveImage: (target: string, isWikilink: boolean) => Promise<Uint8Array | null>;
  resolveThemeAsset?: (fileName: string) => Promise<Uint8Array | null>;
}

function resolveColor(theme: ThemeV1, keyOrHex: string): string {
  const colors = theme.colors as unknown as Record<string, string>;
  if (keyOrHex in colors) {
    return colors[keyOrHex];
  }
  if (/^[0-9A-Fa-f]{6}$/.test(keyOrHex)) {
    return keyOrHex.toUpperCase();
  }
  return theme.colors.accent;
}

function resolveFonts(theme: ThemeV1, preset: FontPreset): {
  heading: string;
  body: string;
  mono: string;
} {
  switch (preset) {
    case "cjk-sans":
      return {
        heading: "Microsoft YaHei",
        body: "Microsoft YaHei",
        mono: theme.fonts.mono,
      };
    case "cjk-serif":
      return {
        heading: "SimSun",
        body: "SimSun",
        mono: theme.fonts.mono,
      };
    case "latin":
      return {
        heading: theme.fonts.headingLatin,
        body: theme.fonts.bodyLatin,
        mono: theme.fonts.mono,
      };
    case "auto":
    default:
      return {
        heading: theme.fonts.heading,
        body: theme.fonts.body,
        mono: theme.fonts.mono,
      };
  }
}

function runsToTextProps(
  runs: InlineRun[],
  baseOpts: PptxGenJS.TextPropsOptions,
  theme: ThemeV1,
  monoFont: string
): PptxGenJS.TextProps[] {
  return runs.map((run) => {
    const opts: PptxGenJS.TextPropsOptions = { ...baseOpts };
    if (run.bold) opts.bold = true;
    if (run.italic) opts.italic = true;
    if (run.code) {
      opts.fontFace = monoFont;
      opts.color = theme.colors.accent;
    }
    return { text: run.text, options: opts };
  });
}

function estimateLinesForRuns(runs: InlineRun[], boxWidthIn: number, fontSizePt: number): number {
  const charsPerLine = Math.max(20, Math.floor((boxWidthIn * 72) / (fontSizePt * 0.62)));
  let widthUnits = 0;
  for (const r of runs) {
    for (const ch of r.text) {
      widthUnits += ch.charCodeAt(0) > 0x2e80 ? 1.85 : 1.0;
    }
  }
  return Math.max(1, Math.ceil(widthUnits / charsPerLine));
}

async function applyBackground(
  slide: PptxGenJS.Slide,
  theme: ThemeV1,
  kind: "cover" | "content",
  resolveThemeAsset?: (fileName: string) => Promise<Uint8Array | null>
): Promise<void> {
  const imgName =
    kind === "cover"
      ? theme.backgroundImages?.cover
      : theme.backgroundImages?.content;

  if (imgName && resolveThemeAsset) {
    const bytes = await resolveThemeAsset(imgName);
    if (bytes) {
      const info = getImageDimensions(bytes);
      if (info) {
        const b64 = uint8ArrayToBase64(bytes);
        slide.background = { data: `${info.mime};base64,${b64}` };
        return;
      }
    }
  }
  slide.background = { color: theme.colors.background };
}

function renderCoverSlide(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  ir: SlideIR,
  theme: ThemeV1,
  fonts: { heading: string; body: string; mono: string }
): void {
  const style = theme.decorations.coverStyle;
  const m = theme.margins;
  const titleColor = theme.colors.primary;
  const subtitleColor = theme.colors.muted;
  const accentColor = resolveColor(theme, theme.decorations.titleRule.color);

  if (style === "split") {
    const panelW = 3.5;
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: panelW,
      h: SLIDE_H,
      fill: { color: theme.colors.primary },
      line: { color: theme.colors.primary, width: 0 },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: panelW,
      y: 0,
      w: 0.08,
      h: SLIDE_H,
      fill: { color: accentColor },
      line: { color: accentColor, width: 0 },
    });

    const contentX = panelW + 0.55;
    const contentW = SLIDE_W - contentX - m.right;
    slide.addText(ir.title, {
      x: contentX,
      y: 1.55,
      w: contentW,
      h: 1.5,
      fontFace: fonts.heading,
      fontSize: theme.sizes.coverTitle,
      bold: true,
      color: theme.colors.text,
      valign: "bottom",
      wrap: true,
    });
    if (ir.subtitle) {
      slide.addText(ir.subtitle, {
        x: contentX,
        y: 3.2,
        w: contentW,
        h: 0.9,
        fontFace: fonts.body,
        fontSize: theme.sizes.coverSubtitle,
        color: subtitleColor,
        valign: "top",
        wrap: true,
      });
    }
    if (ir.meta) {
      slide.addText(ir.meta, {
        x: contentX,
        y: 4.5,
        w: contentW,
        h: 0.45,
        fontFace: fonts.body,
        fontSize: theme.sizes.footer + 1,
        color: subtitleColor,
        valign: "middle",
      });
    }
  } else if (style === "center") {
    const contentW = SLIDE_W - m.left - m.right;
    slide.addText(ir.title, {
      x: m.left,
      y: 1.5,
      w: contentW,
      h: 1.4,
      fontFace: fonts.heading,
      fontSize: theme.sizes.coverTitle,
      bold: true,
      color: titleColor,
      align: "center",
      valign: "bottom",
      wrap: true,
    });
    if (theme.decorations.titleRule.enabled) {
      slide.addShape(pptx.ShapeType.rect, {
        x: (SLIDE_W - 2.2) / 2,
        y: 3.05,
        w: 2.2,
        h: Math.max(0.03, theme.decorations.titleRule.height),
        fill: { color: accentColor },
        line: { color: accentColor, width: 0 },
      });
    }
    if (ir.subtitle) {
      slide.addText(ir.subtitle, {
        x: m.left + 0.5,
        y: 3.25,
        w: contentW - 1.0,
        h: 0.9,
        fontFace: fonts.body,
        fontSize: theme.sizes.coverSubtitle,
        color: subtitleColor,
        align: "center",
        valign: "top",
        wrap: true,
      });
    }
    if (ir.meta) {
      slide.addText(ir.meta, {
        x: m.left,
        y: 4.55,
        w: contentW,
        h: 0.4,
        fontFace: fonts.body,
        fontSize: theme.sizes.footer + 1,
        color: subtitleColor,
        align: "center",
      });
    }
  } else {
    // "left"
    if (theme.decorations.leftBar.enabled) {
      const barColor = resolveColor(theme, theme.decorations.leftBar.color);
      slide.addShape(pptx.ShapeType.rect, {
        x: 0,
        y: 0,
        w: theme.decorations.leftBar.width,
        h: SLIDE_H,
        fill: { color: barColor },
        line: { color: barColor, width: 0 },
      });
    }
    const contentW = SLIDE_W - m.left - m.right;
    slide.addText(ir.title, {
      x: m.left,
      y: 1.5,
      w: contentW,
      h: 1.45,
      fontFace: fonts.heading,
      fontSize: theme.sizes.coverTitle,
      bold: true,
      color: titleColor,
      valign: "bottom",
      wrap: true,
    });
    if (theme.decorations.titleRule.enabled) {
      slide.addShape(pptx.ShapeType.rect, {
        x: m.left,
        y: 3.08,
        w: 2.0,
        h: Math.max(0.03, theme.decorations.titleRule.height),
        fill: { color: accentColor },
        line: { color: accentColor, width: 0 },
      });
    }
    if (ir.subtitle) {
      slide.addText(ir.subtitle, {
        x: m.left,
        y: 3.28,
        w: contentW,
        h: 0.9,
        fontFace: fonts.body,
        fontSize: theme.sizes.coverSubtitle,
        color: subtitleColor,
        valign: "top",
        wrap: true,
      });
    }
    if (ir.meta) {
      slide.addText(ir.meta, {
        x: m.left,
        y: 4.55,
        w: contentW,
        h: 0.4,
        fontFace: fonts.body,
        fontSize: theme.sizes.footer + 1,
        color: subtitleColor,
      });
    }
  }

  if (ir.notes) {
    slide.addNotes(ir.notes);
  }
}

async function renderContentSlide(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  ir: SlideIR,
  slideNum: number,
  totalSlides: number,
  theme: ThemeV1,
  fonts: { heading: string; body: string; mono: string },
  resolveImage: RenderOptions["resolveImage"]
): Promise<void> {
  const m = theme.margins;
  const contentX = m.left + (theme.decorations.leftBar.enabled ? theme.decorations.leftBar.width * 0.5 : 0);
  const contentW = SLIDE_W - contentX - m.right;

  // Optional left vertical bar
  if (theme.decorations.leftBar.enabled) {
    const barColor = resolveColor(theme, theme.decorations.leftBar.color);
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: theme.decorations.leftBar.width,
      h: SLIDE_H,
      fill: { color: barColor },
      line: { color: barColor, width: 0 },
    });
  }

  let cursorY = m.top;

  // Slide title
  if (ir.title) {
    const titleH = 0.56;
    slide.addText(ir.title, {
      x: contentX,
      y: cursorY,
      w: contentW,
      h: titleH,
      fontFace: fonts.heading,
      fontSize: theme.sizes.slideTitle,
      bold: true,
      color: theme.colors.primary,
      valign: "middle",
      wrap: true,
    });
    cursorY += titleH + 0.05;

    if (theme.decorations.titleRule.enabled) {
      const ruleColor = resolveColor(theme, theme.decorations.titleRule.color);
      const ruleH = Math.max(0.02, theme.decorations.titleRule.height);
      slide.addShape(pptx.ShapeType.rect, {
        x: contentX,
        y: cursorY,
        w: contentW,
        h: ruleH,
        fill: { color: ruleColor },
        line: { color: ruleColor, width: 0 },
      });
      cursorY += ruleH + 0.18;
    } else {
      cursorY += 0.14;
    }
  }

  const footerTop = SLIDE_H - Math.max(0.38, m.bottom * 0.72);
  const maxBodyY = footerTop - 0.12;

  // Render each block
  for (let bIdx = 0; bIdx < ir.blocks.length; bIdx++) {
    const block: SlideBlock = ir.blocks[bIdx];
    const remainingH = maxBodyY - cursorY;
    if (remainingH < 0.35) break;

    if (block.type === "paragraph") {
      const lines = estimateLinesForRuns(block.runs, contentW, theme.sizes.body);
      const neededH = Math.min(remainingH, Math.max(0.38, lines * (theme.sizes.body / 72) * 1.48 + 0.08));
      const textProps = runsToTextProps(
        block.runs,
        {
          fontFace: fonts.body,
          fontSize: theme.sizes.body,
          color: theme.colors.text,
        },
        theme,
        fonts.mono
      );
      slide.addText(textProps, {
        x: contentX,
        y: cursorY,
        w: contentW,
        h: neededH,
        valign: "top",
        wrap: true,
        lineSpacingMultiple: 1.22,
      });
      cursorY += neededH + 0.12;
    } else if (block.type === "blockquote") {
      const lines = estimateLinesForRuns(block.runs, contentW - 0.35, theme.sizes.body);
      const neededH = Math.min(remainingH, Math.max(0.48, lines * (theme.sizes.body / 72) * 1.48 + 0.18));
      slide.addShape(pptx.ShapeType.rect, {
        x: contentX,
        y: cursorY,
        w: contentW,
        h: neededH,
        fill: { color: theme.colors.surface },
        line: { color: theme.colors.border, width: 0.5 },
      });
      slide.addShape(pptx.ShapeType.rect, {
        x: contentX,
        y: cursorY,
        w: 0.07,
        h: neededH,
        fill: { color: theme.colors.accent },
        line: { color: theme.colors.accent, width: 0 },
      });
      const textProps = runsToTextProps(
        block.runs,
        {
          fontFace: fonts.body,
          fontSize: theme.sizes.body - 1,
          italic: true,
          color: theme.colors.muted,
        },
        theme,
        fonts.mono
      );
      slide.addText(textProps, {
        x: contentX + 0.2,
        y: cursorY + 0.06,
        w: contentW - 0.3,
        h: neededH - 0.12,
        valign: "middle",
        wrap: true,
      });
      cursorY += neededH + 0.14;
    } else if (block.type === "list") {
      let totalLines = 0;
      for (const item of block.items) {
        totalLines += estimateLinesForRuns(
          item.runs,
          contentW - 0.35 - item.level * 0.25,
          theme.sizes.body
        );
      }
      const lineH = (theme.sizes.body / 72) * 1.5;
      const estimatedH = totalLines * lineH + block.items.length * 0.08 + 0.1;
      const useFontSize =
        estimatedH > remainingH && theme.sizes.body > 12
          ? Math.max(12, theme.sizes.body - 2)
          : theme.sizes.body;
      const neededH = Math.min(remainingH, Math.max(0.45, estimatedH));

      const allProps: PptxGenJS.TextProps[] = [];
      for (const item of block.items) {
        const itemRuns = item.runs.length > 0 ? item.runs : [{ text: "" }];
        itemRuns.forEach((run, rIdx) => {
          const opts: PptxGenJS.TextPropsOptions = {
            fontFace: run.code ? fonts.mono : fonts.body,
            fontSize: useFontSize,
            color: run.code ? theme.colors.accent : theme.colors.text,
            bold: run.bold,
            italic: run.italic,
            paraSpaceAfter: 4,
          };
          if (rIdx === 0) {
            opts.bullet = block.ordered ? { type: "number" } : true;
            if (item.level > 0) {
              opts.indentLevel = item.level;
            }
          }
          if (rIdx === itemRuns.length - 1) {
            opts.breakLine = true;
          }
          allProps.push({ text: run.text, options: opts });
        });
      }

      slide.addText(allProps, {
        x: contentX,
        y: cursorY,
        w: contentW,
        h: neededH,
        valign: "top",
        wrap: true,
        lineSpacingMultiple: 1.2,
      });
      cursorY += neededH + 0.12;
    } else if (block.type === "code") {
      const codeLines = block.code.split("\n");
      const lineH = (theme.sizes.code / 72) * 1.42;
      const neededH = Math.min(
        remainingH,
        Math.max(0.65, codeLines.length * lineH + 0.28)
      );
      slide.addShape(pptx.ShapeType.rect, {
        x: contentX,
        y: cursorY,
        w: contentW,
        h: neededH,
        fill: { color: theme.colors.codeBg },
        line: { color: theme.colors.border, width: 0.5 },
      });
      slide.addText(block.code, {
        x: contentX + 0.16,
        y: cursorY + 0.1,
        w: contentW - 0.32,
        h: neededH - 0.2,
        fontFace: fonts.mono,
        fontSize: theme.sizes.code,
        color: theme.colors.codeText,
        valign: "top",
        wrap: true,
      });
      cursorY += neededH + 0.14;
    } else if (block.type === "table") {
      const rowCount = block.rows.length + 1;
      const rowH = Math.min(0.42, Math.max(0.28, (remainingH - 0.1) / rowCount));
      const tableH = Math.min(remainingH, rowCount * rowH);
      const colCount = Math.max(1, block.headers.length);
      const colW = contentW / colCount;

      const tableRows: PptxGenJS.TableRow[] = [];

      // Header row
      tableRows.push(
        block.headers.map((cellRuns) => ({
          text: cellRuns.map((r) => r.text).join(""),
          options: {
            bold: true,
            fontFace: fonts.heading,
            fontSize: theme.sizes.table,
            color: theme.colors.tableHeaderText,
            fill: { color: theme.colors.tableHeaderBg },
            border: { pt: 0.5, color: theme.colors.border },
            valign: "middle" as const,
            margin: [4, 6, 4, 6] as [number, number, number, number],
          },
        }))
      );

      // Data rows
      block.rows.forEach((row, rIdx) => {
        const bg = rIdx % 2 === 1 ? theme.colors.tableStripeBg : theme.colors.background;
        tableRows.push(
          row.map((cellRuns) => ({
            text: cellRuns.map((r) => r.text).join(""),
            options: {
              fontFace: fonts.body,
              fontSize: theme.sizes.table,
              color: theme.colors.text,
              fill: { color: bg },
              border: { pt: 0.5, color: theme.colors.border },
              valign: "middle" as const,
              margin: [4, 6, 4, 6] as [number, number, number, number],
            },
          }))
        );
      });

      slide.addTable(tableRows, {
        x: contentX,
        y: cursorY,
        w: contentW,
        colW: Array(colCount).fill(colW),
        rowH,
      });
      cursorY += tableH + 0.15;
    } else if (block.type === "image") {
      const remainingBlocks = ir.blocks.length - bIdx - 1;
      const availH = remainingBlocks === 0 ? remainingH : Math.min(remainingH, 2.5);
      const bytes = await resolveImage(block.target, block.isWikilink);
      const info = bytes ? getImageDimensions(bytes) : null;

      if (bytes && info) {
        const box = fitContain(info.width, info.height, contentX, cursorY, contentW, availH);
        const b64 = uint8ArrayToBase64(bytes);
        slide.addImage({
          data: `${info.mime};base64,${b64}`,
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
        });
        cursorY += box.h + 0.12;
      } else {
        const placeholderH = Math.min(availH, 1.0);
        slide.addShape(pptx.ShapeType.rect, {
          x: contentX,
          y: cursorY,
          w: contentW,
          h: placeholderH,
          fill: { color: theme.colors.surface },
          line: { color: theme.colors.border, width: 0.75, dashType: "dash" },
        });
        slide.addText(`[Image not found: ${block.alt || block.target}]`, {
          x: contentX,
          y: cursorY,
          w: contentW,
          h: placeholderH,
          fontFace: fonts.body,
          fontSize: theme.sizes.footer + 1,
          color: theme.colors.muted,
          align: "center",
          valign: "middle",
        });
        cursorY += placeholderH + 0.12;
      }
    }
  }

  // Footer & slide number (no watermarks, no ads)
  const footerText = theme.decorations.footerText;
  if (footerText) {
    slide.addText(footerText, {
      x: contentX,
      y: footerTop,
      w: contentW - 1.0,
      h: 0.28,
      fontFace: fonts.body,
      fontSize: theme.sizes.footer,
      color: theme.colors.muted,
      valign: "middle",
    });
  }
  if (theme.decorations.showSlideNumber) {
    slide.addText(`${slideNum} / ${totalSlides}`, {
      x: SLIDE_W - m.right - 0.9,
      y: footerTop,
      w: 0.9,
      h: 0.28,
      fontFace: fonts.body,
      fontSize: theme.sizes.footer,
      color: theme.colors.muted,
      align: "right",
      valign: "middle",
    });
  }

  if (ir.notes) {
    slide.addNotes(ir.notes);
  }
}

/**
 * Renders a DeckIR into a native editable .pptx binary (Uint8Array) using PptxGenJS.
 */
export async function renderDeckToPptx(
  deck: DeckIR,
  options: RenderOptions
): Promise<Uint8Array> {
  const { theme, fontPreset, resolveImage, resolveThemeAsset } = options;
  const pptx = new PptxGenJS();
  pptx.layout = theme.layout;
  pptx.title = deck.frontmatter.title || deck.slides[0]?.title || "Presentation";
  if (deck.frontmatter.author) {
    pptx.author = deck.frontmatter.author;
  }

  const fonts = resolveFonts(theme, fontPreset);
  const totalSlides = deck.slides.length;

  for (let i = 0; i < totalSlides; i++) {
    const ir = deck.slides[i];
    const slide = pptx.addSlide();
    await applyBackground(slide, theme, ir.kind, resolveThemeAsset);

    if (ir.kind === "cover") {
      renderCoverSlide(pptx, slide, ir, theme, fonts);
    } else {
      await renderContentSlide(
        pptx,
        slide,
        ir,
        i + 1,
        totalSlides,
        theme,
        fonts,
        resolveImage
      );
    }
  }

  const output = await pptx.write({ outputType: "uint8array" });
  return output instanceof Uint8Array ? output : new Uint8Array(output as ArrayBuffer);
}
