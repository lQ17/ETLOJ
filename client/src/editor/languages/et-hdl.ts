import { getCompletions, parseModuleHeader, type CompletionContext } from "hardware-core";

export const ET_HDL_LANGUAGE_ID = "et-hdl";
export const HDL_LIGHT_THEME_ID = "hdl-vs";
export const HDL_DARK_THEME_ID = "hdl-vs-dark";

let languageRegistered = false;
let completionDisposable: { dispose: () => void } | null = null;
let semanticTokensDisposable: { dispose: () => void } | null = null;
let dynamicContextGetter: () => CompletionContext = () => ({});

export function setEtHdlCompletionContextGetter(getter: () => CompletionContext): void {
  dynamicContextGetter = getter;
}

const KNOWN_DEVICE_KEYWORDS = [
  "NAND", "NAND8", "NAND16",
  "NOT", "NOT8", "NOT16",
  "AND", "AND8", "AND16",
  "OR", "OR8", "OR16",
  "XOR", "XOR8", "XOR16",
  "OR8_REDUCE", "OR16_REDUCE",
  "MUX2", "MUX2_8", "MUX2_16",
  "MUX4", "MUX4_8", "MUX4_16",
  "MUX8_8", "MUX8_16",
  "DMUX2", "DMUX4", "DMUX8",
  "HALF_ADD", "FULL_ADD", "ADD8", "ADD16",
  "ALU8", "ALU16",
  "DFF", "REG1", "REG8", "REG16",
  "RAM8", "RAM64", "RAM4K",
  "PC16", "REGFILE4",
  "CTRL_UNIT", "CPU_ET16",
];

const KNOWN_DEVICE_SET = new Set<string>(KNOWN_DEVICE_KEYWORDS);
const BUILTIN_FUNC_SET = new Set<string>(["sext", "repeat"]);

const SEMANTIC_TOKEN_TYPES = ["hwInput", "hwOutput", "hwInstance"] as const;
const TOKEN_TYPE_INPUT = 0;
const TOKEN_TYPE_OUTPUT = 1;
const TOKEN_TYPE_INSTANCE = 2;

function stripCommentsPreservingLayout(source: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < source.length) {
    if (source[i] === "/" && source[i + 1] === "/") {
      out.push("  ");
      i += 2;
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") {
        out.push(" ");
        i++;
      }
    } else if (source[i] === "#") {
      out.push(" ");
      i++;
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") {
        out.push(" ");
        i++;
      }
    } else if (source[i] === "/" && source[i + 1] === "*") {
      out.push("  ");
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n" || source[i] === "\r") out.push(source[i]);
        else out.push(" ");
        i++;
      }
      if (i < source.length) {
        out.push("  ");
        i += 2;
      }
    } else {
      out.push(source[i]);
      i++;
    }
  }
  return out.join("");
}

function collectDeclaredInstances(cleanSource: string): Set<string> {
  const instances = new Set<string>();
  const stmts = cleanSource.split(/[;\r\n]+/);
  for (const raw of stmts) {
    const s = raw.trim();
    if (!s || s.includes("->") || s.includes(":")) continue;
    const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\s+(.+)$/.exec(s);
    if (!m) continue;
    if (!KNOWN_DEVICE_SET.has(m[1].toUpperCase())) continue;
    for (const seg of m[2].split(",")) {
      const id = seg.trim();
      if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id)) {
        instances.add(id);
      }
    }
  }
  return instances;
}

interface MonacoLike {
  editor: {
    defineTheme: (themeName: string, themeData: Record<string, unknown>) => void;
  };
  languages: {
    CompletionItemKind: Record<string, number>;
    register: (opts: { id: string }) => void;
    setLanguageConfiguration: (id: string, cfg: Record<string, unknown>) => void;
    setMonarchTokensProvider: (id: string, provider: Record<string, unknown>) => void;
    registerCompletionItemProvider: (
      id: string,
      provider: {
        triggerCharacters: string[];
        provideCompletionItems: (
          model: {
            getValue: () => string;
            getOffsetAt: (pos: { lineNumber: number; column: number }) => number;
            getWordUntilPosition: (pos: { lineNumber: number; column: number }) => {
              startColumn: number;
              endColumn: number;
            };
            getLineContent: (lineNumber: number) => string;
          },
          position: { lineNumber: number; column: number },
        ) => { suggestions: Array<Record<string, unknown>> };
      },
    ) => { dispose: () => void };
    registerDocumentSemanticTokensProvider?: (
      id: string,
      provider: {
        getLegend: () => { tokenTypes: string[]; tokenModifiers: string[] };
        provideDocumentSemanticTokens: (model: {
          getValue: () => string;
        }) => { data: Uint32Array };
        releaseDocumentSemanticTokens: () => void;
      },
    ) => { dispose: () => void };
  };
}

function mapCompletionKind(monaco: MonacoLike, kind: string): number {
  const K = monaco.languages.CompletionItemKind;
  switch (kind) {
    case "keyword":
      return K.Keyword;
    case "device":
      return K.Class;
    case "pin":
      return K.Field;
    case "bus":
      return K.Variable;
    case "constant":
      return K.Constant;
    default:
      return K.Operator;
  }
}

export function registerEtHdlLanguage(monaco: MonacoLike): void {
  if (!languageRegistered) {
    monaco.languages.register({ id: ET_HDL_LANGUAGE_ID });

    monaco.languages.setLanguageConfiguration(ET_HDL_LANGUAGE_ID, {
      comments: {
        lineComment: "//",
        blockComment: ["/*", "*/"],
      },
      brackets: [
        ["(", ")"],
        ["[", "]"],
      ],
      autoClosingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: "/*", close: "*/" },
      ],
      surroundingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
      ],
    });

    monaco.languages.setMonarchTokensProvider(ET_HDL_LANGUAGE_ID, {
      ignoreCase: false,
      keywords: ["sext", "repeat"],
      devices: KNOWN_DEVICE_KEYWORDS,
      tokenizer: {
        root: [
          [/\/\/.*$/, "comment"],
          [/#.*$/, "comment"],
          [/\/\*/, "comment", "@comment"],
          [/->/, "operator"],
          [/0[bB][01_]+/, "constant"],
          [/0[xX][0-9a-fA-F_]+/, "constant"],
          [/\.[a-zA-Z_][a-zA-Z0-9_]*/, "variable.pin"],
          [/[0-9]+/, "number"],
          [
            /[a-zA-Z_][a-zA-Z0-9_]*/,
            {
              cases: {
                "@keywords": "keyword",
                "@devices": "type.identifier",
                "@default": "identifier",
              },
            },
          ],
          [/[(),.;:[\]]/, "delimiter"],
          [/\s+/, "white"],
        ],
        comment: [
          [/[^\/*]+/, "comment"],
          [/\*\//, "comment", "@pop"],
          [/[\/*]/, "comment"],
        ],
      },
    });

    monaco.editor.defineTheme(HDL_LIGHT_THEME_ID, {
      base: "vs",
      inherit: true,
      semanticHighlighting: true,
      rules: [
        { token: "type.identifier", foreground: "0F766E", fontStyle: "bold" },
        { token: "hwInstance", foreground: "B45309" },
        { token: "variable.pin", foreground: "2563EB" },
        { token: "hwInput", foreground: "0284C7" },
        { token: "hwOutput", foreground: "6D28D9", fontStyle: "bold" },
        { token: "operator", foreground: "E11D48", fontStyle: "bold" },
        { token: "keyword", foreground: "C026D3", fontStyle: "bold" },
        { token: "constant", foreground: "15803D" },
        { token: "number", foreground: "15803D" },
        { token: "comment", foreground: "94A3B8", fontStyle: "italic" },
        { token: "delimiter", foreground: "64748B" },
      ],
      colors: {},
    });

    monaco.editor.defineTheme(HDL_DARK_THEME_ID, {
      base: "vs-dark",
      inherit: true,
      semanticHighlighting: true,
      rules: [
        { token: "type.identifier", foreground: "2DD4BF", fontStyle: "bold" },
        { token: "hwInstance", foreground: "FBBF24" },
        { token: "variable.pin", foreground: "93C5FD" },
        { token: "hwInput", foreground: "38BDF8" },
        { token: "hwOutput", foreground: "A78BFA", fontStyle: "bold" },
        { token: "operator", foreground: "FB7185", fontStyle: "bold" },
        { token: "keyword", foreground: "E879F9", fontStyle: "bold" },
        { token: "constant", foreground: "4ADE80" },
        { token: "number", foreground: "4ADE80" },
        { token: "comment", foreground: "64748B", fontStyle: "italic" },
        { token: "delimiter", foreground: "94A3B8" },
      ],
      colors: {},
    });

    languageRegistered = true;
  }

  if (completionDisposable) {
    completionDisposable.dispose();
  }

  completionDisposable = monaco.languages.registerCompletionItemProvider(ET_HDL_LANGUAGE_ID, {
    triggerCharacters: [".", "[", ":", " ", ",", ">"],
    provideCompletionItems(model, position) {
      const code = model.getValue();
      const offset = model.getOffsetAt(position);
      const wordInfo = model.getWordUntilPosition(position);

      const lineBefore = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const zeroWidthTrigger =
        lineBefore.endsWith("[") ||
        lineBefore.endsWith(":") ||
        lineBefore.endsWith(".") ||
        lineBefore.endsWith(",") ||
        lineBefore.endsWith(">");
      const range = zeroWidthTrigger
        ? {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: position.column,
            endColumn: position.column,
          }
        : {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: wordInfo.startColumn,
            endColumn: wordInfo.endColumn,
          };

      const items = getCompletions(code, offset, dynamicContextGetter());
      return {
        suggestions: items.map((item) => {
          const suggestion: Record<string, unknown> = {
            label: item.label,
            insertText: item.insertText,
            kind: mapCompletionKind(monaco, item.kind),
            detail: item.detail,
            documentation: item.documentation,
            sortText: item.sortText,
            range,
          };
          if (item.filterText !== undefined) {
            suggestion.filterText = item.filterText;
          }
          return suggestion;
        }),
      };
    },
  });

  if (semanticTokensDisposable) {
    semanticTokensDisposable.dispose();
    semanticTokensDisposable = null;
  }

  if (monaco.languages.registerDocumentSemanticTokensProvider) {
    semanticTokensDisposable = monaco.languages.registerDocumentSemanticTokensProvider(
      ET_HDL_LANGUAGE_ID,
      {
        getLegend: () => ({
          tokenTypes: [...SEMANTIC_TOKEN_TYPES],
          tokenModifiers: [],
        }),
        provideDocumentSemanticTokens: (model) => {
          const raw = model.getValue();
          const clean = stripCommentsPreservingLayout(raw);
          const ctx = dynamicContextGetter();
          const iface = ctx.missionIface ? parseModuleHeader(ctx.missionIface) : null;
          const inputNames = new Set(iface?.inputs.map((s) => s.name) ?? []);
          const outputNames = new Set(iface?.outputs.map((s) => s.name) ?? []);
          const declaredInstances = collectDeclaredInstances(clean);

          const lines = clean.split(/\r?\n/);
          const data: number[] = [];
          let prevLine = 0;
          let prevCol = 0;

          const idRe = /[a-zA-Z_][a-zA-Z0-9_]*/g;
          for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
            const line = lines[lineIdx];
            idRe.lastIndex = 0;
            let m: RegExpExecArray | null;
            while ((m = idRe.exec(line)) !== null) {
              const name = m[0];
              const col = m.index;
              // 跳过引脚名（紧跟在 '.' 后）以及进制字面量后缀（如 0b1010 / 0xFF）
              if (col > 0 && /[0-9.]/.test(line[col - 1])) continue;
              if (KNOWN_DEVICE_SET.has(name) || BUILTIN_FUNC_SET.has(name)) continue;

              let tokenType = -1;
              if (declaredInstances.has(name)) tokenType = TOKEN_TYPE_INSTANCE;
              else if (inputNames.has(name)) tokenType = TOKEN_TYPE_INPUT;
              else if (outputNames.has(name)) tokenType = TOKEN_TYPE_OUTPUT;

              if (tokenType < 0) continue;

              const deltaLine = lineIdx - prevLine;
              const deltaCol = deltaLine === 0 ? col - prevCol : col;
              data.push(deltaLine, deltaCol, name.length, tokenType, 0);
              prevLine = lineIdx;
              prevCol = col;
            }
          }

          return { data: new Uint32Array(data) };
        },
        releaseDocumentSemanticTokens: () => {},
      },
    );
  }
}
