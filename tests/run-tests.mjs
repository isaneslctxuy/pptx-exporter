import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import JSZip from "jszip";
import { stripLegacyPolyfillsPlugin } from "../esbuild.config.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, "..");
const outDir = path.join(pluginRoot, "test-output");
const proZipPath = path.resolve(
  pluginRoot,
  "../pro-pack/PPTX-Exporter-Pro-Theme-Pack-v1.zip"
);
fs.mkdirSync(outDir, { recursive: true });

async function loadCoreModules() {
  const entryCode = [
    'export * from "./src/parser.ts";',
    'export * from "./src/image-utils.ts";',
    'export * from "./src/themes.ts";',
    'export * from "./src/renderer.ts";',
  ].join("\n");
  const res = await esbuild.build({
    stdin: {
      contents: entryCode,
      resolveDir: pluginRoot,
      loader: "ts",
    },
    bundle: true,
    platform: "browser",
    format: "esm",
    target: "es2020",
    write: false,
    plugins: [stripLegacyPolyfillsPlugin],
  });
  const jsText = res.outputFiles[0].text;
  const dataUrl =
    "data:text/javascript;base64," + Buffer.from(jsText, "utf8").toString("base64");
  return import(dataUrl);
}

function createTestPng(width, height, r, g, b) {
  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, "ascii");
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowLen;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }
  const idat = zlib.deflateSync(raw);
  return new Uint8Array(
    Buffer.concat([
      sig,
      chunk("IHDR", ihdr),
      chunk("IDAT", idat),
      chunk("IEND", Buffer.alloc(0)),
    ])
  );
}

class MockVaultAdapter {
  constructor() {
    this.files = new Map();
    this.folders = new Set();
  }
  norm(p) {
    return p.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").replace(/\/+/g, "/");
  }
  async exists(p) {
    const n = this.norm(p);
    return this.files.has(n) || this.folders.has(n);
  }
  async mkdir(p) {
    const parts = this.norm(p).split("/").filter(Boolean);
    let cur = "";
    for (const part of parts) {
      cur = cur ? cur + "/" + part : part;
      this.folders.add(cur);
    }
  }
  async list(p) {
    const n = this.norm(p);
    const prefix = n ? n + "/" : "";
    const files = [];
    const folders = new Set();
    for (const k of this.files.keys()) {
      if (k.startsWith(prefix)) {
        const rest = k.slice(prefix.length);
        if (!rest.includes("/")) files.push(k);
        else folders.add(prefix + rest.split("/")[0]);
      }
    }
    for (const f of this.folders) {
      if (f.startsWith(prefix)) {
        const rest = f.slice(prefix.length);
        if (rest && !rest.includes("/")) folders.add(f);
      }
    }
    return { files, folders: Array.from(folders) };
  }
  async read(p) {
    const val = this.files.get(this.norm(p));
    if (val === undefined) throw new Error("Not found: " + p);
    return typeof val === "string" ? val : Buffer.from(val).toString("utf8");
  }
  async readBinary(p) {
    const val = this.files.get(this.norm(p));
    if (val === undefined) throw new Error("Not found: " + p);
    const u8 =
      typeof val === "string" ? new Uint8Array(Buffer.from(val, "utf8")) : val;
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
  }
  async write(p, data) {
    this.files.set(this.norm(p), data);
  }
  async writeBinary(p, ab) {
    this.files.set(this.norm(p), new Uint8Array(ab));
  }
}

const BILINGUAL_MARKDOWN = "---\ntitle: \"2026 数字经济与 AI 基础设施季报\"\nsubtitle: \"Zero-Dependency Obsidian to PPTX Export Demo\"\nauthor: \"金雨轩\"\ndate: \"2026-12-29\"\n---\n\n# 2026 数字经济与 AI 基础设施季报\n\n本地纯前端一键导出原生可编辑演示文稿。\n\n<!-- notes: 开场介绍：本报告完全由 Obsidian Markdown 本地一键生成，无需 Pandoc 或 Marp。 -->\n\n---\n\n## 核心指标与要点 Key Takeaways\n\n本季度重点关注 **开源生态**、*零依赖工作流* 与 `pptxgenjs` 渲染稳定性：\n\n- **本地运行**：100% 留在 Obsidian Vault 内，零联网请求\n  - 支持桌面端与移动端（`isDesktopOnly: false`）\n- **原生可编辑**：文字、表格、代码块和图片均可二次编辑\n- *跨平台排版*：为微软雅黑与苹方预留 10–15% 宽度余量\n\n> 好的工具应当减少外部依赖，让知识库直接成为表达的起点。\n\n???\nRemember to mention zero telemetry and Vault-only I/O during Q&A.\n\n---\n\n## 方案对比 Comparison Table\n\n| 维度 Dimension | 传统 Marp 插件 | PPTX Exporter |\n| --- | --- | --- |\n| 外部依赖 External CLI | Marp CLI + Chrome | 无 None |\n| 可编辑性 Editable | 偏静态渲染 | 原生可编辑对象 |\n| 隐私与联网 Network | 依赖本地环境 | 零联网 Zero network |\n\n:::notes\nNote: Highlight that tables keep header styling and alternating stripe rows.\n:::\n\n---\n\n## 核心代码示例 Code Sample\n\n```typescript\nexport async function exportNote(markdown: string): Promise<Uint8Array> {\n  const deck = parseMarkdownToDeck(markdown, \"Demo\", \"auto\");\n  return renderDeckToPptx(deck, { theme, fontPreset: \"auto\", resolveImage });\n}\n```\n\n---\n\n## 架构示意 Local Image Embedding\n\n![[chart.png]]\n\n---\n\n## 扩展清单 Overflow Pagination Test\n\n1. 第一项：验证长列表自动分页不裁切\n2. 第二项：Keep every bullet readable inside slide margins\n3. 第三项：支持多级列表缩进与编号\n4. 第四项：Preserve **bold** and *italic* inline runs\n5. 第五项：Preserve `inline code` styling\n6. 第六项：YAML frontmatter title/subtitle/author/date\n7. 第七项：Speaker notes via HTML comments\n8. 第八项：Speaker notes via fenced block\n9. 第九项：Speaker notes via question-mark divider\n10. 第十项：PNG & JPEG pure-JS dimension reader\n11. 第十一项：Vault-only ZIP theme pack importer\n12. 第十二项：Path traversal and extension rejection\n13. 第十三项：Zero innerHTML / outerHTML usage\n14. 第十四项：Zero network requests or telemetry\n15. 第十五项：Clean Light built-in theme\n16. 第十六项：Ink Dark built-in theme";

async function verifyPptx(bytes, label, expectedMinImages) {
  assert.ok(
    bytes instanceof Uint8Array && bytes.length > 5000,
    `${label}: pptx too small`
  );
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files);

  assert.ok(
    names.includes("[Content_Types].xml"),
    `${label}: missing [Content_Types].xml`
  );
  assert.ok(
    names.includes("ppt/presentation.xml"),
    `${label}: missing ppt/presentation.xml`
  );

  const slideFiles = names
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort();
  assert.ok(
    slideFiles.length >= 7,
    `${label}: expected >= 7 slides (including pagination), got ${slideFiles.length}`
  );

  const mediaFiles = names.filter((n) => n.startsWith("ppt/media/"));
  assert.ok(
    mediaFiles.length >= expectedMinImages,
    `${label}: expected >= ${expectedMinImages} media files, got ${mediaFiles.length}`
  );

  const notesFiles = names.filter((n) =>
    /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(n)
  );
  assert.ok(
    notesFiles.length >= 3,
    `${label}: expected >= 3 notesSlides, got ${notesFiles.length}`
  );

  let allSlideXml = "";
  for (const sf of slideFiles) {
    allSlideXml += await zip.file(sf).async("string");
  }
  let allNotesXml = "";
  for (const nf of notesFiles) {
    allNotesXml += await zip.file(nf).async("string");
  }

  assert.ok(
    allSlideXml.includes("数字经济与 AI 基础设施季报"),
    `${label}: missing Chinese cover title`
  );
  assert.ok(
    allSlideXml.includes("Key Takeaways"),
    `${label}: missing English slide heading`
  );
  assert.ok(
    allSlideXml.includes("Comparison Table"),
    `${label}: missing table slide`
  );
  assert.ok(
    allSlideXml.includes("parseMarkdownToDeck"),
    `${label}: missing code block text`
  );
  assert.ok(
    allSlideXml.includes("<a:ea"),
    `${label}: missing <a:ea> East Asian font tag`
  );

  assert.ok(
    allNotesXml.includes("开场介绍"),
    `${label}: missing Chinese speaker note`
  );
  assert.ok(
    allNotesXml.includes("zero telemetry"),
    `${label}: missing English ??? speaker note`
  );
  assert.ok(
    allNotesXml.includes("alternating stripe rows"),
    `${label}: missing :::notes speaker note`
  );

  assert.ok(
    !allSlideXml.toLowerCase().includes("watermark"),
    `${label}: unexpected watermark`
  );
  assert.ok(
    !allSlideXml.toLowerCase().includes("upgrade to pro"),
    `${label}: unexpected ad text`
  );

  return {
    bytes: bytes.length,
    slides: slideFiles.length,
    media: mediaFiles.length,
    notes: notesFiles.length,
  };
}

async function main() {
  const core = await loadCoreModules();
  console.log("Loaded core modules via esbuild.");

  // 1. Image dimension parser & aspect-ratio contain fit
  const chartPng = createTestPng(320, 180, 44, 58, 71);
  const info = core.getImageDimensions(chartPng);
  assert.deepEqual(info, { width: 320, height: 180, mime: "image/png" });
  const fitted = core.fitContain(320, 180, 0.7, 1.5, 8.6, 3.0);
  assert.ok(
    Math.abs(fitted.w / fitted.h - 320 / 180) < 0.01,
    "Aspect ratio not preserved"
  );
  console.log("PASS: Image dimension parser & aspect-ratio contain fit");

  // 2. Markdown parser (auto mode + H2 mode + overflow pagination)
  const deck = core.parseMarkdownToDeck(BILINGUAL_MARKDOWN, "Fallback", "auto");
  assert.equal(deck.slides[0].kind, "cover");
  assert.equal(deck.slides[0].title, "2026 数字经济与 AI 基础设施季报");
  assert.ok(
    deck.slides.length >= 7,
    `Expected overflow pagination to produce >=7 slides, got ${deck.slides.length}`
  );

  const h2OnlyMd = "# Cover\n\n## Slide A\n- One\n\n## Slide B\n- Two\n";
  const deckH2 = core.parseMarkdownToDeck(h2OnlyMd, "H2Demo", "auto");
  assert.equal(deckH2.slides.length, 3);
  console.log(
    `PASS: Markdown parser (bilingual deck = ${deck.slides.length} slides, H2 auto = ${deckH2.slides.length} slides)`
  );

  // 3. ZIP security test: path traversal (..), absolute path (/etc/passwd), disallowed extension (.js)
  const secAdapter = new MockVaultAdapter();
  const maliciousZip = new JSZip();
  maliciousZip.file("themes/a/../../evil/theme.json", "{}");
  maliciousZip.file("/etc/passwd", "root:x:0:0");
  maliciousZip.file("themes/safe/payload.js", "alert(1)");
  const malBytes = await maliciousZip.generateAsync({ type: "uint8array" });
  // Patch raw zip filename to ensure literal "../" is present in entry name too
  const secRes = await core.importThemePackZip(malBytes, secAdapter, "PPTX Themes");
  assert.equal(secRes.imported.length, 0, "Malicious ZIP should import 0 themes");
  assert.ok(
    secRes.rejected.includes("/etc/passwd"),
    "Failed to reject absolute path"
  );
  assert.ok(
    secRes.rejected.includes("themes/safe/payload.js"),
    "Failed to reject .js file"
  );
  // Direct unit tests for isSafeZipEntryPath (defense-in-depth on top of JSZip's own path resolution)
  assert.equal(core.isSafeZipEntryPath("../evil/theme.json"), false);
  assert.equal(core.isSafeZipEntryPath("themes/../../evil/theme.json"), false);
  assert.equal(core.isSafeZipEntryPath("/etc/passwd"), false);
  assert.equal(core.isSafeZipEntryPath("C:\\evil\\theme.json"), false);
  assert.equal(core.isSafeZipEntryPath("themes\\a\\theme.json"), false);
  assert.equal(core.isSafeZipEntryPath("themes/a/theme.json\0.png"), false);
  assert.equal(core.isSafeZipEntryPath("themes/pro-swiss-grid/theme.json"), true);
  console.log(
    "PASS: ZIP security rejection (literal ../ traversal, absolute /etc/passwd, disallowed .js)"
  );

  // 4. Import the optional Pro Theme Pack ZIP when it is present outside plugin/.
  // The commercial pack is not part of this public repository, so CI and clean
  // clones still verify the free plugin with the two built-in themes.
  const vaultAdapter = new MockVaultAdapter();
  const hasProZip = fs.existsSync(proZipPath);
  if (hasProZip) {
    const proZipBytes = new Uint8Array(fs.readFileSync(proZipPath));
    const proImportRes = await core.importThemePackZip(
      proZipBytes,
      vaultAdapter,
      "PPTX Themes"
    );
    assert.equal(
      proImportRes.imported.length,
      12,
      `Expected 12 Pro themes imported, got ${proImportRes.imported.length}: ${proImportRes.imported.join(", ")}`
    );
    assert.equal(
      proImportRes.rejected.length,
      0,
      `Expected 0 rejected entries in official Pro ZIP, got: ${proImportRes.rejected.join(", ")}`
    );
    console.log(
      `PASS: Real Pro ZIP imported ${proImportRes.imported.length} themes, skipped ${proImportRes.skipped.length} non-theme files (README/LICENSE/manifest/outlines), rejected 0`
    );
  } else {
    console.log(
      `SKIP: Pro ZIP not found at ${proZipPath}; verifying built-in themes only`
    );
  }

  // 5. Verify loadAllThemes returns the built-in themes, plus Pro themes when imported
  const allThemes = await core.loadAllThemes(vaultAdapter, "PPTX Themes");
  const expectedThemeCount = hasProZip ? 14 : 2;
  assert.equal(
    allThemes.length,
    expectedThemeCount,
    `Expected ${expectedThemeCount} total themes, got ${allThemes.length}`
  );
  const builtInIds = allThemes.filter((t) => t.source === "built-in").map((t) => t.theme.id);
  assert.deepEqual(builtInIds, ["free-clean-light", "free-ink-dark"]);
  console.log(
    hasProZip
      ? `PASS: loadAllThemes returned 14 themes (2 built-in: ${builtInIds.join(", ")} + 12 Pro)`
      : `PASS: loadAllThemes returned 2 built-in themes (${builtInIds.join(", ")})`
  );

  // 6. Export & OOXML-verify loaded themes (write ONLY the 2 free samples to test-output/)
  const resolveImage = async (target) => {
    if (target === "chart.png") return chartPng;
    return null;
  };

  const bgThemesChecked = [];
  for (const loaded of allThemes) {
    const resolveThemeAsset = loaded.folderPath
      ? async (fileName) => {
          const p = `${loaded.folderPath}/${fileName}`;
          if (await vaultAdapter.exists(p)) {
            return new Uint8Array(await vaultAdapter.readBinary(p));
          }
          return null;
        }
      : undefined;

    const pptxBytes = await core.renderDeckToPptx(deck, {
      theme: loaded.theme,
      fontPreset: "auto",
      resolveImage,
      resolveThemeAsset,
    });

    const hasBg = Boolean(
      loaded.theme.backgroundImages?.cover || loaded.theme.backgroundImages?.content
    );
    const expectedMinImages = hasBg ? 2 : 1;
    const stats = await verifyPptx(pptxBytes, loaded.theme.id, expectedMinImages);
    if (hasBg) bgThemesChecked.push(`${loaded.theme.id} (${stats.media} media)`);

    if (loaded.source === "built-in") {
      const outPath = path.join(outDir, `sample-${loaded.theme.id}.pptx`);
      fs.writeFileSync(outPath, pptxBytes);
    }

    console.log(
      `PASS [${loaded.source}]: ${loaded.theme.id} (${stats.bytes} B, ${stats.slides} slides, ${stats.media} media, ${stats.notes} notes)`
    );
  }

  if (hasProZip) {
    assert.equal(bgThemesChecked.length, 4, "Expected 4 Pro themes with bg.png");
    console.log("PASS: Verified all 4 bg.png themes:", bgThemesChecked.join(", "));
  }
  console.log("ALL TESTS PASSED.");
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
