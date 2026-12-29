export type SlideSplitMode = "auto" | "hr" | "h2";

export type FontPreset = "auto" | "cjk-sans" | "cjk-serif" | "latin";

export interface PluginSettings {
  defaultThemeId: string;
  splitMode: SlideSplitMode;
  fontPreset: FontPreset;
  outputFolder: string;
  themesFolder: string;
  showRibbonIcon: boolean;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  defaultThemeId: "free-clean-light",
  splitMode: "auto",
  fontPreset: "auto",
  outputFolder: "",
  themesFolder: "PPTX Themes",
  showRibbonIcon: true,
};

export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  muted: string;
  primary: string;
  accent: string;
  border: string;
  codeBg: string;
  codeText: string;
  tableHeaderBg: string;
  tableHeaderText: string;
  tableStripeBg: string;
}

export interface ThemeFonts {
  heading: string;
  body: string;
  mono: string;
  headingLatin: string;
  bodyLatin: string;
}

export interface ThemeSizes {
  coverTitle: number;
  coverSubtitle: number;
  slideTitle: number;
  body: number;
  table: number;
  code: number;
  footer: number;
}

export interface ThemeMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ThemeBackgroundImages {
  cover?: string | null;
  content?: string | null;
}

export interface ThemeDecorations {
  titleRule: {
    enabled: boolean;
    height: number;
    color: keyof ThemeColors | (string & {});
  };
  leftBar: {
    enabled: boolean;
    width: number;
    color: keyof ThemeColors | (string & {});
  };
  coverStyle: "left" | "center" | "split";
  showSlideNumber: boolean;
  footerText: string;
}

export interface ThemeV1 {
  schemaVersion: 1;
  id: string;
  name: string;
  nameZh?: string;
  category: string;
  description: string;
  layout: "LAYOUT_16x9";
  colors: ThemeColors;
  fonts: ThemeFonts;
  sizes: ThemeSizes;
  margins: ThemeMargins;
  backgroundImages?: ThemeBackgroundImages;
  decorations: ThemeDecorations;
}

export interface LoadedTheme {
  theme: ThemeV1;
  source: "built-in" | "vault";
  folderPath?: string;
}

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export interface ListItem {
  level: number;
  runs: InlineRun[];
}

export type SlideBlock =
  | { type: "paragraph"; runs: InlineRun[] }
  | { type: "list"; ordered: boolean; items: ListItem[] }
  | { type: "table"; headers: InlineRun[][]; rows: InlineRun[][][] }
  | { type: "code"; lang: string; code: string }
  | { type: "blockquote"; runs: InlineRun[] }
  | { type: "image"; target: string; alt: string; isWikilink: boolean };

export interface SlideIR {
  kind: "cover" | "content";
  title: string;
  subtitle?: string;
  meta?: string;
  blocks: SlideBlock[];
  notes: string;
}

export interface DeckFrontmatter {
  title?: string;
  subtitle?: string;
  author?: string;
  date?: string;
  theme?: string;
}

export interface DeckIR {
  frontmatter: DeckFrontmatter;
  slides: SlideIR[];
}
