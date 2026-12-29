import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const prod = process.argv[2] === "production";
const pluginRoot = path.dirname(fileURLToPath(import.meta.url));

const FORBIDDEN_BUNDLE_PATTERNS = [
  /createElement\s*\(\s*['"]script['"]\s*\)/,
  /\beval\s*\(/,
  /new\s+Function\s*\(/,
];

/**
 * JSZip's browser build inlines the `immediate` and `setimmediate` polyfills.
 * Those polyfills still contain dead IE6–10 fallbacks that create <script>
 * elements and compile strings with `new Function`. Obsidian's review flags
 * those patterns, so this plugin rewrites them to setTimeout / TypeError.
 */
export const stripLegacyPolyfillsPlugin = {
  name: "strip-legacy-polyfills",
  setup(build) {
    // Prefer the unminified JSZip distribution so the rewrite stays readable
    // and does not depend on a particular minifier's identifier names.
    build.onResolve({ filter: /^jszip$/ }, () => ({
      path: path.join(pluginRoot, "node_modules/jszip/dist/jszip.js"),
    }));

    build.onLoad(
      {
        filter:
          /(?:jszip[\\/]dist[\\/]jszip(?:\.min)?\.js|immediate[\\/](?:lib|dist)[\\/].+\.js|setimmediate[\\/]setImmediate\.js|lie[\\/]dist[\\/].+\.js)$/,
      },
      async (args) => {
        const source = await fs.promises.readFile(args.path, "utf8");
        const contents = stripLegacyPolyfillPatterns(source);
        assertNoForbiddenPatterns(contents, args.path);
        return { contents, loader: "js" };
      }
    );

    build.onEnd(async (result) => {
      if (result.errors.length > 0) return;
      const outfile = build.initialOptions.outfile;
      if (!outfile) return;
      const bundled = await fs.promises.readFile(outfile, "utf8");
      assertNoForbiddenPatterns(bundled, outfile);
    });
  },
};

export function stripLegacyPolyfillPatterns(source) {
  let contents = source;

  // immediate (unminified): drop the IE onreadystatechange branch and keep setTimeout.
  contents = contents.replace(
    /else if\s*\(\s*['"]document['"]\s+in\s+global\s*&&\s*['"]onreadystatechange['"]\s+in\s+global\.document\.createElement\(\s*['"]script['"]\s*\)\s*\)\s*\{[\s\S]*?\n  \} else \{/,
    "else {"
  );

  // setimmediate (unminified): drop the IE 6–8 branch and keep the setTimeout fallback.
  contents = contents.replace(
    /else if\s*\(\s*doc\s*&&\s*["']onreadystatechange["']\s+in\s+doc\.createElement\(\s*["']script["']\s*\)\s*\)\s*\{[\s\S]*?installReadyStateChangeImplementation\(\);\s*\n\s*\} else \{/,
    "else {"
  );
  contents = contents.replace(
    /function installReadyStateChangeImplementation\(\)\s*\{[\s\S]*?\n    \}\n\n/,
    ""
  );

  // setimmediate (unminified): reject string callbacks instead of compiling them.
  contents = contents.replace(
    /if\s*\(\s*typeof callback !== ["']function["']\s*\)\s*\{\s*(?:\/\/[^\n]*\n\s*)?callback = new Function\(["']{2}\s*\+\s*callback\);\s*\}/,
    'if (typeof callback !== "function") {\n        throw new TypeError("setImmediate callback must be a function");\n      }'
  );

  // Minified JSZip fallback, in case a future resolve still loads dist/jszip.min.js.
  contents = contents.replace(
    /"document"in ([A-Za-z0-9_$]+)&&"onreadystatechange"in \1\.document\.createElement\("script"\)\?function\(\)\{var ([A-Za-z0-9_$]+)=\1\.document\.createElement\("script"\);\2\.onreadystatechange=function\(\)\{([A-Za-z0-9_$]+)\(\),\2\.onreadystatechange=null,\2\.parentNode\.removeChild\(\2\),\2=null\},\1\.document\.documentElement\.appendChild\(\2\)\}:function\(\)\{setTimeout\(\3,0\)\}/g,
    "function(){setTimeout($3,0)}"
  );
  contents = contents.replace(
    /([A-Za-z0-9_$]+)&&"onreadystatechange"in \1\.createElement\("script"\)\?\(([A-Za-z0-9_$]+)=\1\.documentElement,function\(([A-Za-z0-9_$]+)\)\{var ([A-Za-z0-9_$]+)=\1\.createElement\("script"\);\4\.onreadystatechange=function\(\)\{([A-Za-z0-9_$]+)\(\3\),\4\.onreadystatechange=null,\2\.removeChild\(\4\),\4=null\},\2\.appendChild\(\4\)\}\):function\(\3\)\{setTimeout\(\5,0,\3\)\}/g,
    "function($3){setTimeout($5,0,$3)}"
  );
  contents = contents.replace(
    /"function"!=typeof ([A-Za-z0-9_$]+)&&\(\1=new Function\(""\+\1\)\);/g,
    'if("function"!=typeof $1)throw new TypeError("setImmediate callback must be a function");'
  );

  return contents;
}

function assertNoForbiddenPatterns(contents, label) {
  for (const pattern of FORBIDDEN_BUNDLE_PATTERNS) {
    if (pattern.test(contents)) {
      throw new Error(
        `${label} still matches ${pattern} after stripping legacy polyfill fallbacks`
      );
    }
  }
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const context = await esbuild.context({
    entryPoints: ["src/main.ts"],
    bundle: true,
    external: [
      "obsidian",
      "electron",
      "@codemirror/autocomplete",
      "@codemirror/collab",
      "@codemirror/commands",
      "@codemirror/language",
      "@codemirror/lint",
      "@codemirror/search",
      "@codemirror/state",
      "@codemirror/view",
      "@lezer/common",
      "@lezer/highlight",
      "@lezer/lr",
    ],
    platform: "browser",
    format: "cjs",
    target: "es2020",
    logLevel: "info",
    sourcemap: prod ? false : "inline",
    treeShaking: true,
    outfile: "main.js",
    minify: false,
    plugins: [stripLegacyPolyfillsPlugin],
  });

  if (prod) {
    await context.rebuild();
    process.exit(0);
  } else {
    await context.watch();
  }
}
