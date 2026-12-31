import { getCompletions, type CompletionContext } from "hardware-core";

export const ET_HDL_LANGUAGE_ID = "et-hdl";
export const HDL_LIGHT_THEME_ID = "hdl-vs";
export const HDL_DARK_THEME_ID = "hdl-vs-dark";

let languageRegistered = false;
let completionDisposable: { dispose: () => void } | null = null;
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
        ["{", "}"],
      ],
      autoClosingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: "{", close: "}" },
        { open: "/*", close: "*/" },
      ],
      surroundingPairs: [
        { open: "(", close: ")" },
        { open: "[", close: "]" },
        { open: "{", close: "}" },
      ],
    });

    monaco.languages.setMonarchTokensProvider(ET_HDL_LANGUAGE_ID, {
      ignoreCase: false,
      keywords: ["module", "endmodule", "input", "output", "wire", "assign"],
      devices: KNOWN_DEVICE_KEYWORDS,
      tokenizer: {
        root: [
          [/\/\/.*$/, "comment"],
          [/\/\*/, "comment", "@comment"],
          [/[0-9]+'[bBhHdD][0-9a-fA-F_]+/, "constant"],
          [/\[[0-9]+(?::[0-9]+)?\]/, "number"],
          [/\.[a-zA-Z_][a-zA-Z0-9_]*/, "variable.pin"],
          [/\b[01]\b/, "constant"],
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
          [/[(),.;:{}[\]]/, "delimiter"],
          [/=/, "operator"],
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
      rules: [
        { token: "keyword", foreground: "0000FF", fontStyle: "bold" },
        { token: "type.identifier", foreground: "267F99", fontStyle: "bold" },
        { token: "variable.pin", foreground: "005CC5" },
        { token: "constant", foreground: "BC4C00" },
        { token: "number", foreground: "098658" },
        { token: "operator", foreground: "6B7280" },
      ],
      colors: {},
    });

    monaco.editor.defineTheme(HDL_DARK_THEME_ID, {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "569CD6", fontStyle: "bold" },
        { token: "type.identifier", foreground: "4EC9B0", fontStyle: "bold" },
        { token: "variable.pin", foreground: "9CDCFE" },
        { token: "constant", foreground: "CE9178" },
        { token: "number", foreground: "B5CEA8" },
        { token: "operator", foreground: "808080" },
      ],
      colors: {},
    });

    languageRegistered = true;
  }

  if (completionDisposable) {
    completionDisposable.dispose();
  }

  completionDisposable = monaco.languages.registerCompletionItemProvider(ET_HDL_LANGUAGE_ID, {
    triggerCharacters: [".", "(", "[", ":", " "],
    provideCompletionItems(model, position) {
      const code = model.getValue();
      const offset = model.getOffsetAt(position);
      const wordInfo = model.getWordUntilPosition(position);

      const lineBefore = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const zeroWidthTrigger =
        lineBefore.endsWith("[") ||
        lineBefore.endsWith(":") ||
        lineBefore.endsWith("(") ||
        lineBefore.endsWith(".");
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
}
