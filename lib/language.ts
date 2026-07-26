/** Map file extension → language id for highlighter + prompts */
const EXT_MAP: Record<string, string> = {
  js: "javascript",
  jsx: "jsx",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "tsx",
  py: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  kt: "kotlin",
  kts: "kotlin",
  cs: "csharp",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  c: "c",
  h: "c",
  hpp: "cpp",
  swift: "swift",
  php: "php",
  sql: "sql",
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  ps1: "powershell",
  css: "css",
  scss: "scss",
  less: "less",
  html: "html",
  htm: "html",
  xml: "xml",
  json: "json",
  yml: "yaml",
  yaml: "yaml",
  toml: "toml",
  md: "markdown",
  mdx: "markdown",
  vue: "vue",
  svelte: "svelte",
  r: "r",
  lua: "lua",
  dart: "dart",
  scala: "scala",
  groovy: "groovy",
  pl: "perl",
  pm: "perl",
  ex: "elixir",
  exs: "elixir",
  erl: "erlang",
  hs: "haskell",
  clj: "clojure",
  cljs: "clojure",
  fs: "fsharp",
  fsx: "fsharp",
  dockerfile: "docker",
  makefile: "makefile",
  cmake: "cmake",
  graphql: "graphql",
  gql: "graphql",
  proto: "protobuf",
  tf: "hcl",
  hcl: "hcl",
  ini: "ini",
  conf: "ini",
  env: "bash",
  txt: "text",
};

/** Extensions we treat as text/source (skip binaries). */
const TEXT_EXTENSIONS = new Set([
  ...Object.keys(EXT_MAP),
  "gitignore",
  "gitattributes",
  "editorconfig",
  "npmrc",
  "nvmrc",
  "eslintrc",
  "prettierrc",
  "babelrc",
  "lock",
  "csv",
  "tsv",
  "svg",
  "rst",
  "tex",
  "gradle",
  "properties",
  "mod",
  "sum",
  "cabal",
  "nim",
  "zig",
  "v",
  "vhdl",
  "vhd",
  "asm",
  "s",
]);

const BINARY_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "ico", "bmp", "tiff", "tif",
  "mp3", "mp4", "wav", "ogg", "webm", "avi", "mov", "flac",
  "zip", "tar", "gz", "bz2", "7z", "rar", "xz",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "exe", "dll", "so", "dylib", "bin", "o", "a", "obj",
  "woff", "woff2", "ttf", "otf", "eot",
  "class", "jar", "war", "pyc", "pyo", "wasm",
  "sqlite", "db", "dat",
]);

export function extensionOf(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || filename;
  if (base.toLowerCase() === "dockerfile" || base.toLowerCase() === "makefile") {
    return base.toLowerCase();
  }
  const dot = base.lastIndexOf(".");
  if (dot === -1) return base.toLowerCase();
  return base.slice(dot + 1).toLowerCase();
}

export function detectLanguage(filename: string): string {
  const ext = extensionOf(filename);
  return EXT_MAP[ext] || "text";
}

export function isLikelyTextFile(filename: string): boolean {
  const ext = extensionOf(filename);
  if (BINARY_EXTENSIONS.has(ext)) return false;
  if (TEXT_EXTENSIONS.has(ext)) return true;
  // No extension or unknown: allow small files, filter later by content
  if (!filename.includes(".")) return true;
  // Unknown extension — skip by default to avoid binaries
  return false;
}

export function looksBinary(content: string): boolean {
  // Null bytes or high ratio of non-printable chars
  if (content.includes("\0")) return true;
  const sample = content.slice(0, 8000);
  let nonPrintable = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 9 || code === 10 || code === 13) continue;
    if (code < 32 || code === 127) nonPrintable++;
  }
  return sample.length > 0 && nonPrintable / sample.length > 0.1;
}

/** Prism / react-syntax-highlighter language aliases */
export function highlighterLanguage(language: string): string {
  const map: Record<string, string> = {
    typescript: "typescript",
    tsx: "tsx",
    javascript: "javascript",
    jsx: "jsx",
    python: "python",
    bash: "bash",
    shell: "bash",
    csharp: "csharp",
    "c#": "csharp",
    cpp: "cpp",
    "c++": "cpp",
    text: "text",
    plain: "text",
  };
  return map[language.toLowerCase()] || language.toLowerCase();
}
