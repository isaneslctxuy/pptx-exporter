import type {
  DeckFrontmatter,
  DeckIR,
  InlineRun,
  ListItem,
  SlideBlock,
  SlideIR,
  SlideSplitMode,
} from "./types";

/**
 * Extracts YAML frontmatter from the start of a Markdown document.
 */
export function stripFrontmatter(markdown: string): {
  frontmatter: DeckFrontmatter;
  body: string;
} {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) {
    return { frontmatter: {}, body: normalized };
  }
  const yamlBlock = match[1];
  const body = normalized.slice(match[0].length);
  const frontmatter: DeckFrontmatter = {};

  for (const rawLine of yamlBlock.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    let value = line.slice(colonIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!value) continue;
    if (key === "title") frontmatter.title = value;
    else if (key === "subtitle") frontmatter.subtitle = value;
    else if (key === "author") frontmatter.author = value;
    else if (key === "date") frontmatter.date = value;
    else if (key === "theme") frontmatter.theme = value;
  }

  return { frontmatter, body };
}

/**
 * Parses inline Markdown (**bold**, *italic*, `code`, links, wikilinks) into InlineRun[].
 */
export function parseInline(text: string): InlineRun[] {
  // Simplify Markdown links [label](url) and wikilinks [[target|alias]] to plain label first
  const cleaned = text
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");

  const runs: InlineRun[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ text: cleaned.slice(lastIndex, match.index) });
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      runs.push({ text: token.slice(1, -1), code: true });
    } else if (
      (token.startsWith("**") && token.endsWith("**")) ||
      (token.startsWith("__") && token.endsWith("__"))
    ) {
      runs.push({ text: token.slice(2, -2), bold: true });
    } else if (
      (token.startsWith("*") && token.endsWith("*")) ||
      (token.startsWith("_") && token.endsWith("_"))
    ) {
      runs.push({ text: token.slice(1, -1), italic: true });
    } else {
      runs.push({ text: token });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < cleaned.length) {
    runs.push({ text: cleaned.slice(lastIndex) });
  }

  return runs.length > 0 ? runs : [{ text: "" }];
}

function isFenceLine(line: string): string | null {
  const trimmed = line.trimStart();
  if (trimmed.startsWith("```")) return "```";
  if (trimmed.startsWith("~~~")) return "~~~";
  return null;
}

function isHorizontalRule(line: string): boolean {
  const trimmed = line.trim();
  return /^(-{3,}|\*{3,}|_{3,})$/.test(trimmed);
}

function hasHorizontalRules(body: string): boolean {
  let inFence: string | null = null;
  for (const line of body.split("\n")) {
    const fence = isFenceLine(line);
    if (fence) {
      if (!inFence) inFence = fence;
      else if (inFence === fence) inFence = null;
      continue;
    }
    if (!inFence && isHorizontalRule(line)) {
      return true;
    }
  }
  return false;
}

/**
 * Splits Markdown body into raw slide text chunks while respecting fenced code blocks.
 */
function splitIntoRawSlides(body: string, splitMode: SlideSplitMode): string[] {
  const effectiveMode: "hr" | "h2" =
    splitMode === "auto" ? (hasHorizontalRules(body) ? "hr" : "h2") : splitMode;

  const chunks: string[] = [];
  let current: string[] = [];
  let inFence: string | null = null;

  const flush = () => {
    const text = current.join("\n").trim();
    if (text.length > 0) chunks.push(text);
    current = [];
  };

  for (const line of body.split("\n")) {
    const fence = isFenceLine(line);
    if (fence) {
      if (!inFence) inFence = fence;
      else if (inFence === fence) inFence = null;
      current.push(line);
      continue;
    }

    if (!inFence) {
      if (effectiveMode === "hr" && isHorizontalRule(line)) {
        flush();
        continue;
      }
      if (effectiveMode === "h2" && /^##\s+/.test(line)) {
        if (current.some((l) => l.trim().length > 0)) {
          flush();
        }
        current.push(line);
        continue;
      }
    }

    current.push(line);
  }
  flush();

  return chunks;
}

/**
 * Extracts speaker notes from a slide chunk:
 * - <!-- notes: ... -->
 * - :::notes ... :::
 * - Standalone ??? divider (everything after ??? is notes)
 */
function extractSpeakerNotes(chunk: string): { content: string; notes: string } {
  const noteParts: string[] = [];

  // 1. HTML comment notes: <!-- notes: ... -->
  let working = chunk.replace(
    /<!--\s*notes?\s*:([\s\S]*?)-->/gi,
    (_m, inner: string) => {
      const cleaned = inner.trim();
      if (cleaned) noteParts.push(cleaned);
      return "";
    }
  );

  // 2. :::notes ... ::: fenced blocks
  working = working.replace(
    /^:::notes\s*\n([\s\S]*?)^:::\s*$/gim,
    (_m, inner: string) => {
      const cleaned = inner.replace(/^Note:\s*/i, "").trim();
      if (cleaned) noteParts.push(cleaned);
      return "";
    }
  );

  // 3. ??? standalone divider (outside code fences)
  const lines = working.split("\n");
  const contentLines: string[] = [];
  let inFence: string | null = null;
  let afterQuestionDivider = false;
  const dividerNotes: string[] = [];

  for (const line of lines) {
    if (!afterQuestionDivider) {
      const fence = isFenceLine(line);
      if (fence) {
        if (!inFence) inFence = fence;
        else if (inFence === fence) inFence = null;
        contentLines.push(line);
        continue;
      }
      if (!inFence && line.trim() === "???") {
        afterQuestionDivider = true;
        continue;
      }
      contentLines.push(line);
    } else {
      dividerNotes.push(line);
    }
  }

  if (dividerNotes.length > 0) {
    const cleaned = dividerNotes.join("\n").trim();
    if (cleaned) noteParts.push(cleaned);
  }

  return {
    content: contentLines.join("\n").trim(),
    notes: noteParts.join("\n\n").trim(),
  };
}

function parseTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const cells = parseTableRow(line);
  return (
    cells.length > 0 &&
    cells.every((c) => /^:?-{3,}:?$/.test(c))
  );
}

function matchStandaloneImage(
  line: string
): { target: string; alt: string; isWikilink: boolean } | null {
  const trimmed = line.trim();
  // Obsidian wikilink image: ![[path/to/img.png]] or ![[img.png|alt or width]]
  const wiki = trimmed.match(/^!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]$/);
  if (wiki) {
    return {
      target: wiki[1].trim(),
      alt: (wiki[2] || "").trim(),
      isWikilink: true,
    };
  }
  // Standard Markdown image: ![alt](path)
  const md = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
  if (md) {
    return {
      target: md[2].trim(),
      alt: md[1].trim(),
      isWikilink: false,
    };
  }
  return null;
}

function parseSlideChunk(rawChunk: string): {
  slide: SlideIR;
  hadH1: boolean;
} {
  const { content, notes } = extractSpeakerNotes(rawChunk);
  const lines = content.split("\n");
  const blocks: SlideBlock[] = [];
  let title = "";
  let hadH1 = false;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fence = isFenceLine(line);
    if (fence) {
      const lang = trimmed.slice(fence.length).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        if (lines[i].trimStart().startsWith(fence)) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      if (!title) {
        title = headingText;
        if (level === 1) hadH1 = true;
      } else {
        blocks.push({
          type: "paragraph",
          runs: [{ text: headingText, bold: true }],
        });
      }
      i++;
      continue;
    }

    // Standalone image
    const imgMatch = matchStandaloneImage(line);
    if (imgMatch) {
      blocks.push({
        type: "image",
        target: imgMatch.target,
        alt: imgMatch.alt,
        isWikilink: imgMatch.isWikilink,
      });
      i++;
      continue;
    }

    // GFM table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headerCells = parseTableRow(line).map((c) => parseInline(c));
      i += 2;
      const rows: InlineRun[][][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        const rowLine = lines[i].trim();
        if (!rowLine) break;
        const cells = parseTableRow(rowLine).map((c) => parseInline(c));
        while (cells.length < headerCells.length) cells.push([{ text: "" }]);
        rows.push(cells.slice(0, headerCells.length));
        i++;
      }
      blocks.push({ type: "table", headers: headerCells, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        const q = lines[i].trim().replace(/^>\s?/, "");
        // Skip Obsidian callout header line like [!note] Title
        if (/^\[![a-zA-Z0-9_-]+\]/.test(q)) {
          const rest = q.replace(/^\[![a-zA-Z0-9_-]+\][+-]?\s*/, "").trim();
          if (rest) quoteLines.push(rest);
        } else if (q.length > 0) {
          quoteLines.push(q);
        }
        i++;
      }
      if (quoteLines.length > 0) {
        blocks.push({
          type: "blockquote",
          runs: parseInline(quoteLines.join(" ")),
        });
      }
      continue;
    }

    // Bullet or numbered list
    const bulletMatch = line.match(/^(\s*)([-*+])\s+(.+)$/);
    const orderedMatch = line.match(/^(\s*)(\d+)\.\s+(.+)$/);
    if (bulletMatch || orderedMatch) {
      const ordered = Boolean(orderedMatch);
      const items: ListItem[] = [];
      while (i < lines.length) {
        const b = lines[i].match(/^(\s*)([-*+])\s+(.+)$/);
        const o = lines[i].match(/^(\s*)(\d+)\.\s+(.+)$/);
        if (ordered && o) {
          const indent = o[1].replace(/\t/g, "  ").length;
          items.push({
            level: Math.min(2, Math.floor(indent / 2)),
            runs: parseInline(o[3].trim()),
          });
          i++;
        } else if (!ordered && b) {
          const indent = b[1].replace(/\t/g, "  ").length;
          items.push({
            level: Math.min(2, Math.floor(indent / 2)),
            runs: parseInline(b[3].trim()),
          });
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    // Paragraph (collect contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        isFenceLine(cur) ||
        /^#{1,3}\s+/.test(cur) ||
        curTrim.startsWith(">") ||
        /^\s*([-*+]|\d+\.)\s+/.test(cur) ||
        matchStandaloneImage(cur) !== null ||
        (curTrim.includes("|") &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({
        type: "paragraph",
        runs: parseInline(paraLines.join(" ")),
      });
    } else {
      i++;
    }
  }

  return {
    slide: {
      kind: "content",
      title,
      blocks,
      notes,
    },
    hadH1,
  };
}

function estimateRunsLines(runs: InlineRun[], charsPerLine: number): number {
  let len = 0;
  for (const r of runs) {
    // Count CJK characters as ~1.8x Latin width
    for (const ch of r.text) {
      len += ch.charCodeAt(0) > 0x2e80 ? 1.8 : 1;
    }
  }
  return Math.max(1, Math.ceil(len / charsPerLine));
}

function estimateBlockUnits(block: SlideBlock): number {
  switch (block.type) {
    case "paragraph":
      return estimateRunsLines(block.runs, 68) + 0.6;
    case "blockquote":
      return estimateRunsLines(block.runs, 60) + 1.0;
    case "list":
      return (
        block.items.reduce(
          (acc, item) => acc + estimateRunsLines(item.runs, 62 - item.level * 4) + 0.35,
          0
        ) + 0.4
      );
    case "code":
      return Math.min(12, block.code.split("\n").length * 0.85 + 1.5);
    case "table":
      return Math.min(12, (block.rows.length + 1) * 1.1 + 1.0);
    case "image":
      return 7.0;
  }
}

/**
 * Splits overflowing content slides cleanly so text never clips off the bottom.
 */
function paginateSlide(slide: SlideIR, maxUnits = 13.5): SlideIR[] {
  if (slide.kind === "cover" || slide.blocks.length === 0) {
    return [slide];
  }

  const totalUnits = slide.blocks.reduce((sum, b) => sum + estimateBlockUnits(b), 0);
  if (totalUnits <= maxUnits) {
    return [slide];
  }

  const pages: SlideBlock[][] = [];
  let currentBlocks: SlideBlock[] = [];
  let currentUnits = 0;

  const pushPage = () => {
    if (currentBlocks.length > 0) {
      pages.push(currentBlocks);
      currentBlocks = [];
      currentUnits = 0;
    }
  };

  for (const block of slide.blocks) {
    const units = estimateBlockUnits(block);

    // If a single list block is too tall, split its items across pages
    if (block.type === "list" && units > maxUnits) {
      let itemChunk: ListItem[] = [];
      let chunkUnits = 0.4;
      for (const item of block.items) {
        const itemUnits = estimateRunsLines(item.runs, 62 - item.level * 4) + 0.35;
        if (
          currentUnits + chunkUnits + itemUnits > maxUnits &&
          (currentBlocks.length > 0 || itemChunk.length > 0)
        ) {
          if (itemChunk.length > 0) {
            currentBlocks.push({ type: "list", ordered: block.ordered, items: itemChunk });
            itemChunk = [];
            chunkUnits = 0.4;
          }
          pushPage();
        }
        itemChunk.push(item);
        chunkUnits += itemUnits;
      }
      if (itemChunk.length > 0) {
        currentBlocks.push({ type: "list", ordered: block.ordered, items: itemChunk });
        currentUnits += chunkUnits;
      }
      continue;
    }

    if (currentUnits + units > maxUnits && currentBlocks.length > 0) {
      pushPage();
    }
    currentBlocks.push(block);
    currentUnits += units;
  }
  pushPage();

  if (pages.length <= 1) return [slide];

  return pages.map((blocks, idx) => ({
    kind: "content",
    title: idx === 0 ? slide.title : slide.title ? `${slide.title} (${idx + 1})` : "",
    blocks,
    notes: idx === 0 ? slide.notes : "",
  }));
}

/**
 * Parses a full Obsidian Markdown note into a DeckIR.
 */
export function parseMarkdownToDeck(
  markdown: string,
  fallbackTitle: string,
  splitMode: SlideSplitMode
): DeckIR {
  const { frontmatter, body } = stripFrontmatter(markdown);
  const rawChunks = splitIntoRawSlides(body, splitMode);

  const parsed = rawChunks.map((chunk) => parseSlideChunk(chunk));
  const slides: SlideIR[] = [];

  const metaParts: string[] = [];
  if (frontmatter.author) metaParts.push(frontmatter.author);
  if (frontmatter.date) metaParts.push(frontmatter.date);
  const meta = metaParts.join(" · ") || undefined;

  if (parsed.length === 0) {
    slides.push({
      kind: "cover",
      title: frontmatter.title || fallbackTitle || "Untitled Presentation",
      subtitle: frontmatter.subtitle,
      meta,
      blocks: [],
      notes: "",
    });
    return { frontmatter, slides };
  }

  const first = parsed[0];
  const firstIsCoverCandidate =
    first.hadH1 &&
    first.slide.blocks.every((b) => b.type === "paragraph" || b.type === "blockquote") &&
    first.slide.blocks.length <= 2;

  if (firstIsCoverCandidate) {
    const subtitleFromBlocks = first.slide.blocks
      .map((b) =>
        b.type === "paragraph" || b.type === "blockquote"
          ? b.runs.map((r) => r.text).join("")
          : ""
      )
      .filter(Boolean)
      .join(" — ");

    slides.push({
      kind: "cover",
      title: frontmatter.title || first.slide.title || fallbackTitle,
      subtitle: frontmatter.subtitle || subtitleFromBlocks || undefined,
      meta,
      blocks: [],
      notes: first.slide.notes,
    });

    for (let i = 1; i < parsed.length; i++) {
      slides.push(...paginateSlide(parsed[i].slide));
    }
  } else {
    if (frontmatter.title || frontmatter.subtitle || meta) {
      slides.push({
        kind: "cover",
        title: frontmatter.title || fallbackTitle || "Untitled Presentation",
        subtitle: frontmatter.subtitle,
        meta,
        blocks: [],
        notes: "",
      });
    }
    for (const item of parsed) {
      slides.push(...paginateSlide(item.slide));
    }
  }

  return { frontmatter, slides };
}
