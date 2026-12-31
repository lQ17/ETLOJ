import {
  createBuiltinDevice,
  CustomDevice,
  Device,
  isBuiltinDeviceType,
} from "./devices.js";
import { makeDiag } from "./diagnostics.js";
import { DEFAULT_CTRL_UNIT_CODE, getMissionByKey } from "./catalog.js";
import { computeNandCounts, computeProgression } from "./progression.js";
import {
  MAX_CODE_LENGTH,
  MAX_DEVICE_DEPTH,
  MAX_PART_COUNT,
  type DevicePinSpec,
  type Diagnostic,
  type ParsedDesign,
  type PartDecl,
  type SignalDecl,
  type VerifyOptions,
  type WireDecl,
} from "./types.js";

type TokenKind =
  | "ident"
  | "number"
  | "arrow"
  | "punct"
  | "op"
  | "newline"
  | "eof";

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
  column: number;
  endColumn: number;
}

const FORBIDDEN_KEYWORDS = new Set([
  "if",
  "else",
  "elif",
  "for",
  "while",
  "def",
  "class",
  "return",
  "reg",
  "always",
  "initial",
  "case",
  "input",
  "output",
]);

const OLD_VERILOG_KEYWORDS = new Set([
  "module",
  "endmodule",
  "wire",
  "assign",
]);

function stripCommentsPreservingPositions(source: string): string {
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

function tokenize(source: string, diagnostics: Diagnostic[]): Token[] {
  const stripped = stripCommentsPreservingPositions(source);
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = (count = 1) => {
    for (let k = 0; k < count && i < stripped.length; k++) {
      if (stripped[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < stripped.length) {
    const ch = stripped[i];

    if (ch === "\n") {
      const startLine = line;
      const startCol = col;
      advance(1);
      tokens.push({ kind: "newline", value: "\n", line: startLine, column: startCol, endColumn: startCol + 1 });
      continue;
    }

    if (ch === "\r") {
      advance(1);
      continue;
    }

    if (ch === " " || ch === "\t" || ch === "\v" || ch === "\f") {
      advance(1);
      continue;
    }

    const startLine = line;
    const startCol = col;

    // Identifier / keyword
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < stripped.length && /[a-zA-Z0-9_]/.test(stripped[j])) j++;
      const value = stripped.slice(i, j);
      advance(j - i);
      tokens.push({ kind: "ident", value, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Number literal: 0b1010_0101, 0x00FF, 42, 0, 1
    if (/[0-9]/.test(ch)) {
      let j = i;
      if (ch === "0" && (stripped[i + 1] === "b" || stripped[i + 1] === "B")) {
        j = i + 2;
        while (j < stripped.length && /[0-9a-fA-F_]/.test(stripped[j])) j++;
      } else if (ch === "0" && (stripped[i + 1] === "x" || stripped[i + 1] === "X")) {
        j = i + 2;
        while (j < stripped.length && /[0-9a-zA-Z_]/.test(stripped[j])) j++;
      } else {
        while (j < stripped.length && /[0-9_]/.test(stripped[j])) j++;
      }
      const value = stripped.slice(i, j);
      advance(j - i);
      tokens.push({ kind: "number", value, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Wire arrow '->' MUST be matched BEFORE single '-' operator
    const two = stripped.slice(i, i + 2);
    if (two === "->") {
      advance(2);
      tokens.push({ kind: "arrow", value: "->", line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Two-character forbidden operators
    if (
      two === "==" ||
      two === "!=" ||
      two === "<=" ||
      two === ">=" ||
      two === "<<" ||
      two === ">>" ||
      two === "&&" ||
      two === "||"
    ) {
      advance(2);
      tokens.push({ kind: "op", value: two, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Punctuation
    if ("(),.:[]={};".includes(ch)) {
      advance(1);
      tokens.push({ kind: "punct", value: ch, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Single-character forbidden operators
    if ("~&|^+-*/%?!<>".includes(ch)) {
      advance(1);
      tokens.push({ kind: "op", value: ch, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    advance(1);
    diagnostics.push(
      makeDiag(
        startLine,
        startCol,
        1,
        "UNEXPECTED_CHAR",
        `无法识别的字符 "${ch}"`,
        `Unexpected character "${ch}"`,
      ),
    );
  }

  tokens.push({ kind: "eof", value: "", line, column: col, endColumn: col + 1 });
  return tokens;
}

class TokenStream {
  public pos = 0;
  constructor(private readonly tokens: Token[]) {}

  peek(offset = 0): Token {
    const idx = this.pos + offset;
    if (idx >= this.tokens.length) return this.tokens[this.tokens.length - 1];
    return this.tokens[idx];
  }

  next(): Token {
    const tok = this.peek(0);
    if (this.pos < this.tokens.length - 1) this.pos++;
    return tok;
  }

  skipNewlines(): void {
    while (this.peek().kind === "newline") this.next();
  }

  skipStmtSeparators(): void {
    while (
      this.peek().kind === "newline" ||
      (this.peek().kind === "punct" && this.peek().value === ";")
    ) {
      this.next();
    }
  }

  matchPunct(p: string): boolean {
    const t = this.peek();
    if (t.kind === "punct" && t.value === p) {
      this.next();
      return true;
    }
    return false;
  }

  syncToStmtEnd(): void {
    while (this.peek().kind !== "eof") {
      const t = this.peek();
      if (t.kind === "newline" || (t.kind === "punct" && t.value === ";")) {
        this.next();
        return;
      }
      this.next();
    }
  }
}

function expandBusSignal(name: string, width: number): string[] {
  if (width === 1) return [name];
  const out: string[] = [];
  for (let i = 0; i < width; i++) out.push(`${name}[${i}]`);
  return out;
}

interface ParsedNumberInfo {
  value: bigint;
  base: "bin" | "hex" | "dec";
  naturalWidth: number;
  raw: string;
}

function parseNumberLiteral(
  raw: string,
  line: number,
  col: number,
  diagnostics: Diagnostic[],
  reportErrors = true,
): ParsedNumberInfo | null {
  if (/^0[bB]/.test(raw)) {
    const digits = raw.slice(2).replace(/_/g, "");
    if (!digits || !/^[01]+$/.test(digits)) {
      if (reportErrors) {
        diagnostics.push(
          makeDiag(
            line,
            col,
            raw.length,
            "INVALID_LITERAL",
            `二进制数字 "${raw}" 只能包含 0 和 1，例如 0b1010`,
            `Invalid binary literal "${raw}"`,
          ),
        );
      }
      return null;
    }
    if (digits.length > 256) {
      if (reportErrors) {
        diagnostics.push(
          makeDiag(line, col, raw.length, "INVALID_BUS_WIDTH", `二进制数字 "${raw}" 位宽超过 256 位上限`, "Literal too wide"),
        );
      }
      return null;
    }
    return {
      value: BigInt(`0b${digits}`),
      base: "bin",
      naturalWidth: digits.length,
      raw,
    };
  }

  if (/^0[xX]/.test(raw)) {
    const digits = raw.slice(2).replace(/_/g, "");
    if (!digits || !/^[0-9a-fA-F]+$/.test(digits)) {
      if (reportErrors) {
        diagnostics.push(
          makeDiag(
            line,
            col,
            raw.length,
            "INVALID_LITERAL",
            `十六进制数字 "${raw}" 格式错误，只能包含 0-9 和 A-F，例如 0x00FF`,
            `Invalid hex literal "${raw}"`,
          ),
        );
      }
      return null;
    }
    const natW = digits.length * 4;
    if (natW > 256) {
      if (reportErrors) {
        diagnostics.push(
          makeDiag(line, col, raw.length, "INVALID_BUS_WIDTH", `十六进制数字 "${raw}" 位宽超过 256 位上限`, "Literal too wide"),
        );
      }
      return null;
    }
    return {
      value: BigInt(`0x${digits}`),
      base: "hex",
      naturalWidth: natW,
      raw,
    };
  }

  const digits = raw.replace(/_/g, "");
  if (!digits || !/^[0-9]+$/.test(digits)) {
    if (reportErrors) {
      diagnostics.push(
        makeDiag(line, col, raw.length, "INVALID_LITERAL", `数字 "${raw}" 格式不合法`, `Invalid literal "${raw}"`),
      );
    }
    return null;
  }
  const value = BigInt(digits);
  const natW = value === 0n || value === 1n ? 1 : value.toString(2).length;
  if (natW > 256) {
    if (reportErrors) {
      diagnostics.push(
        makeDiag(line, col, raw.length, "INVALID_BUS_WIDTH", `数字 "${raw}" 太大，超过 256 位上限`, "Literal too wide"),
      );
    }
    return null;
  }
  return { value, base: "dec", naturalWidth: natW, raw };
}

function bigintToLsbBits(val: bigint, width: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < width; i++) {
    out.push(((val >> BigInt(i)) & 1n) === 1n ? "1" : "0");
  }
  return out;
}

/**
 * 解析简洁接口声明文本：
 *   chip NAME
 *   in: a, b[7:0]
 *   out: y[7:0], zf
 */
export function parseModuleHeader(ifaceText: string): {
  moduleName: string;
  inputs: SignalDecl[];
  outputs: SignalDecl[];
} {
  let moduleName = "";
  const inputs: SignalDecl[] = [];
  const outputs: SignalDecl[] = [];

  if (!ifaceText || typeof ifaceText !== "string") {
    return { moduleName, inputs, outputs };
  }

  const lines = ifaceText.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx].replace(/#.*$/, "").replace(/\/\/.*$/, "").trim();
    if (!rawLine) continue;

    const chipMatch = /^chip\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*$/i.exec(rawLine);
    if (chipMatch) {
      moduleName = chipMatch[1];
      continue;
    }

    const dirMatch = /^(in|out)\s*:(.*)$/i.exec(rawLine);
    if (dirMatch) {
      const target = dirMatch[1].toLowerCase() === "in" ? inputs : outputs;
      const body = dirMatch[2].trim();
      if (!body) continue;
      for (const seg of body.split(",")) {
        const s = seg.trim();
        if (!s) continue;
        const m = /^([a-zA-Z_][a-zA-Z0-9_]*)(?:\[(\d+):0\])?$/.exec(s);
        if (!m) continue;
        const width = m[2] !== undefined ? parseInt(m[2], 10) + 1 : 1;
        const col = Math.max(1, lines[idx].indexOf(m[1]) + 1);
        target.push({ name: m[1], width, line: lineNum, column: col });
      }
    }
  }

  return { moduleName, inputs, outputs };
}

export function parseInterfaceText(ifaceText: string): {
  inputs: SignalDecl[];
  outputs: SignalDecl[];
} {
  const { inputs, outputs } = parseModuleHeader(ifaceText);
  return { inputs, outputs };
}

export interface CompiledDesign {
  parsed: ParsedDesign;
  devices: Map<string, Device>;
  deviceOrder: string[];
  inputPins: string[];
  outputPins: string[];
  inputDecls: SignalDecl[];
  outputDecls: SignalDecl[];
  wires: WireDecl[];
  nandCount: number | null;
}

// ===== AST =====

interface SliceSpec {
  hi: number;
  lo?: number; // undefined 表示单比特索引 [hi]
  line: number;
  column: number;
  endColumn: number;
}

type SrcExpr =
  | { kind: "number"; raw: string; line: number; column: number; endColumn: number }
  | { kind: "signal"; name: string; pin?: string; pinLine?: number; pinColumn?: number; slice?: SliceSpec; line: number; column: number; endColumn: number }
  | { kind: "concat"; items: SrcExpr[]; line: number; column: number; endColumn: number }
  | { kind: "builtin"; name: "repeat" | "sext"; args: SrcExpr[]; line: number; column: number; endColumn: number };

interface DstTarget {
  name: string;
  pin?: string;
  pinLine?: number;
  pinColumn?: number;
  slice?: SliceSpec;
  line: number;
  column: number;
  endColumn: number;
}

interface WireStmt {
  src: SrcExpr;
  dsts: DstTarget[];
  line: number;
  column: number;
}

interface ChipSpecInfo {
  type: string;
  inputs: SignalDecl[];
  outputs: SignalDecl[];
}

function getAllowedDeviceSet(options: VerifyOptions): Set<string> {
  if (options.allowAllDevices) {
    const snap = computeProgression([
      "NOT", "AND", "OR", "XOR", "NOT8", "AND8", "OR8_REDUCE",
      "MUX2", "DMUX2", "MUX4", "DMUX4", "HALF_ADD", "FULL_ADD", "ADD8", "ALU8",
      "REG1", "REG8", "RAM8", "PC16", "REGFILE4",
      "CTRL_UNIT", "CPU_ET16",
    ]);
    const s = new Set<string>(snap.unlockedDeviceTypes);
    s.add("NAND");
    s.add("DFF");
    s.add("CTRL_UNIT");
    return s;
  }
  const snap = computeProgression(options.completedKeys ?? []);
  return new Set(snap.unlockedDeviceTypes);
}

function instantiateDevice(
  id: string,
  typeName: string,
  options: VerifyOptions,
  depth: number,
  diagnostics: Diagnostic[],
  line: number,
  col: number,
): Device | null {
  if (depth > MAX_DEVICE_DEPTH) {
    diagnostics.push(
      makeDiag(
        line,
        col,
        typeName.length,
        "RECURSION_DEPTH",
        `元件嵌套层级过深（超过 ${MAX_DEVICE_DEPTH} 层）`,
        "Design recursion too deep",
      ),
    );
    return null;
  }

  const builtin = createBuiltinDevice(id, typeName);
  if (builtin) return builtin;

  const customCode =
    options.userBestCodes?.[typeName] ??
    (typeName === "CTRL_UNIT" ? DEFAULT_CTRL_UNIT_CODE : undefined);

  if (!customCode) return null;

  const subCompiled = compileDesign(customCode, {
    ...options,
    expectedIface: getMissionByKey(typeName)?.iface,
    _depth: depth + 1,
  });

  if (subCompiled.parsed.diagnostics.some((d) => d.severity === "error")) {
    diagnostics.push(
      makeDiag(
        line,
        col,
        typeName.length,
        "CUSTOM_DEVICE_ERROR",
        `自定义元件 "${typeName}" 的内部设计存在错误，无法使用`,
        `Custom device "${typeName}" failed to compile`,
      ),
    );
    return null;
  }

  return new CustomDevice(
    id,
    subCompiled.inputPins,
    subCompiled.outputPins,
    subCompiled.devices,
    subCompiled.deviceOrder,
    subCompiled.wires.map((w) => ({ start: w.start, end: w.end })),
  );
}

function deviceMapToDecls(map: Map<string, unknown>): SignalDecl[] {
  const widths = new Map<string, number>();
  for (const key of map.keys()) {
    const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\[([0-9]+)\]$/.exec(key);
    if (m) {
      widths.set(m[1], Math.max(widths.get(m[1]) ?? 0, parseInt(m[2], 10) + 1));
    } else {
      widths.set(key, 1);
    }
  }
  return Array.from(widths.entries()).map(([name, width]) => ({ name, width, line: 1, column: 1 }));
}

function getDeviceBusWidths(dev: Device): { inputs: Map<string, number>; outputs: Map<string, number> } {
  const build = (map: Map<string, unknown>) => {
    const widths = new Map<string, number>();
    for (const key of map.keys()) {
      const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\[([0-9]+)\]$/.exec(key);
      if (m) widths.set(m[1], Math.max(widths.get(m[1]) ?? 0, parseInt(m[2], 10) + 1));
      else widths.set(key, 1);
    }
    return widths;
  };
  return { inputs: build(dev.inputs), outputs: build(dev.outputs) };
}

function checkForbiddenKeyword(tok: Token, diagnostics: Diagnostic[]): boolean {
  if (tok.kind !== "ident") return false;
  if (OLD_VERILOG_KEYWORDS.has(tok.value)) {
    diagnostics.push(
      makeDiag(
        tok.line,
        tok.column,
        tok.value.length,
        "BEHAVIORAL_CONSTRUCT_FORBIDDEN",
        `这里不需要写 "${tok.value}"：直接先声明芯片（如 "NAND n1;"），再用 "起点 -> 终点;" 连线即可`,
        `Deprecated keyword "${tok.value}"`,
      ),
    );
    return true;
  }
  if (FORBIDDEN_KEYWORDS.has(tok.value)) {
    diagnostics.push(
      makeDiag(
        tok.line,
        tok.column,
        tok.value.length,
        "BEHAVIORAL_CONSTRUCT_FORBIDDEN",
        `本实验需要用底层元件连线搭建，不能使用关键字 "${tok.value}"`,
        `Forbidden keyword "${tok.value}"`,
      ),
    );
    return true;
  }
  return false;
}

function parseSliceAfterOpenBracket(
  ts: TokenStream,
  openTok: Token,
  diagnostics: Diagnostic[],
): SliceSpec | null {
  ts.skipNewlines();
  const hiTok = ts.next();
  if (hiTok.kind !== "number" || !/^[0-9]+$/.test(hiTok.value)) {
    diagnostics.push(
      makeDiag(
        hiTok.line,
        hiTok.column,
        Math.max(1, hiTok.value.length),
        "INVALID_INDEX",
        `下标必须是 0 或正整数（例如 [0] 或 [7:4]）`,
        `Non-numeric index "${hiTok.value}"`,
      ),
    );
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
    ts.matchPunct("]");
    return null;
  }
  const hi = parseInt(hiTok.value, 10);
  ts.skipNewlines();
  let lo: number | undefined;
  let lastEnd = hiTok.endColumn;
  if (ts.matchPunct(":")) {
    ts.skipNewlines();
    const loTok = ts.next();
    if (loTok.kind !== "number" || !/^[0-9]+$/.test(loTok.value)) {
      diagnostics.push(
        makeDiag(
          loTok.line,
          loTok.column,
          Math.max(1, loTok.value.length),
          "INVALID_INDEX",
          `切片下界必须是 0 或正整数（格式为 [高位:低位]）`,
          `Non-numeric slice bound "${loTok.value}"`,
        ),
      );
      while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
      ts.matchPunct("]");
      return null;
    }
    lo = parseInt(loTok.value, 10);
    lastEnd = loTok.endColumn;
  }
  ts.skipNewlines();
  const closeTok = ts.peek();
  if (!ts.matchPunct("]")) {
    diagnostics.push(
      makeDiag(openTok.line, lastEnd, 1, "MISSING_BRACKET", `下标或切片缺少右方括号 "]"`, `Missing ']'`),
    );
  } else {
    lastEnd = closeTok.endColumn;
  }
  return { hi, lo, line: openTok.line, column: openTok.column, endColumn: lastEnd };
}

function parseSrcExpr(
  ts: TokenStream,
  diagnostics: Diagnostic[],
  insideDelim: boolean,
): SrcExpr | null {
  if (insideDelim) ts.skipNewlines();
  const t = ts.peek();

  if (t.kind === "op") {
    diagnostics.push(
      makeDiag(
        t.line,
        t.column,
        t.value.length,
        "BEHAVIORAL_OP_FORBIDDEN",
        `这里不能直接使用运算符 "${t.value}"，请声明并连接 NAND / NOT / AND / OR / XOR / ADD 等元件`,
        `Forbidden behavioral operator "${t.value}"`,
      ),
    );
    ts.next();
    return null;
  }

  let node: SrcExpr | null = null;

  if (t.kind === "number") {
    ts.next();
    node = { kind: "number", raw: t.value, line: t.line, column: t.column, endColumn: t.endColumn };
  } else if (t.kind === "punct" && t.value === "[") {
    const openTok = ts.next();
    const items: SrcExpr[] = [];
    ts.skipNewlines();
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) {
      const item = parseSrcExpr(ts, diagnostics, true);
      if (!item) break;
      items.push(item);
      ts.skipNewlines();
      if (ts.matchPunct(",")) {
        ts.skipNewlines();
        continue;
      }
      break;
    }
    const closeTok = ts.peek();
    if (!ts.matchPunct("]")) {
      diagnostics.push(
        makeDiag(openTok.line, openTok.column, 1, "MISSING_BRACKET", `拼接括号 "[" 缺少配对的 "]"`, `Missing ']'`),
      );
    }
    if (items.length === 0) {
      diagnostics.push(
        makeDiag(openTok.line, openTok.column, 2, "EMPTY_CONCAT", `拼接括号 [] 不能为空`, `Empty concatenation`),
      );
      return null;
    }
    node = {
      kind: "concat",
      items,
      line: openTok.line,
      column: openTok.column,
      endColumn: closeTok.kind === "punct" && closeTok.value === "]" ? closeTok.endColumn : openTok.endColumn,
    };
  } else if (t.kind === "ident") {
    if (checkForbiddenKeyword(t, diagnostics)) {
      ts.next();
      return null;
    }
    const idTok = ts.next();

    // Builtin wire helpers: repeat(src, n) / sext(src, width)
    if (ts.peek().kind === "punct" && ts.peek().value === "(") {
      if (idTok.value === "repeat" || idTok.value === "sext") {
        const openTok = ts.next();
        const args: SrcExpr[] = [];
        ts.skipNewlines();
        while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === ")")) {
          const arg = parseSrcExpr(ts, diagnostics, true);
          if (!arg) break;
          args.push(arg);
          ts.skipNewlines();
          if (ts.matchPunct(",")) {
            ts.skipNewlines();
            continue;
          }
          break;
        }
        const closeTok = ts.peek();
        if (!ts.matchPunct(")")) {
          diagnostics.push(
            makeDiag(openTok.line, openTok.column, 1, "MISSING_PAREN", `"${idTok.value}(...)" 缺少右括号 ")"`, `Missing ')'`),
          );
        }
        node = {
          kind: "builtin",
          name: idTok.value,
          args,
          line: idTok.line,
          column: idTok.column,
          endColumn: closeTok.kind === "punct" && closeTok.value === ")" ? closeTok.endColumn : openTok.endColumn,
        };
      } else {
        diagnostics.push(
          makeDiag(
            idTok.line,
            idTok.column,
            idTok.value.length,
            "CALL_STYLE_FORBIDDEN",
            `这里使用连线语法：请先写 "${idTok.value.toUpperCase()} u1;" 声明芯片，再用 "输入 -> u1.引脚;" 和 "u1.输出 -> ..." 连接`,
            `Function call syntax "${idTok.value}(...)" is not used in wire syntax`,
          ),
        );
        return null;
      }
    } else {
      // signal or inst.pin with optional [idx] / [hi:lo]
      let pin: string | undefined;
      let pinLine: number | undefined;
      let pinColumn: number | undefined;
      let endCol = idTok.endColumn;
      if (ts.matchPunct(".")) {
        const pTok = ts.next();
        if (pTok.kind !== "ident") {
          diagnostics.push(
            makeDiag(idTok.line, idTok.endColumn, 1, "EXPECTED_PIN", `点号 "." 后缺少引脚名，例如 ${idTok.value}.out`, `Expected pin name after '.'`),
          );
          return null;
        }
        pin = pTok.value;
        pinLine = pTok.line;
        pinColumn = pTok.column;
        endCol = pTok.endColumn;
      }
      let slice: SliceSpec | undefined;
      if (ts.peek().kind === "punct" && ts.peek().value === "[") {
        const openTok = ts.next();
        const parsedSlice = parseSliceAfterOpenBracket(ts, openTok, diagnostics);
        if (!parsedSlice) return null;
        slice = parsedSlice;
        endCol = parsedSlice.endColumn;
      }
      node = {
        kind: "signal",
        name: idTok.value,
        pin,
        pinLine,
        pinColumn,
        slice,
        line: idTok.line,
        column: idTok.column,
        endColumn: endCol,
      };
    }
  } else {
    diagnostics.push(
      makeDiag(
        t.line,
        t.column,
        Math.max(1, t.value.length),
        "EXPECTED_EXPR",
        `这里需要一个信号、元件输出引脚（如 n1.out）或数字，但遇到了 "${t.value || "换行/结尾"}"`,
        `Expected wire source, got "${t.value}"`,
      ),
    );
    return null;
  }

  // Trailing forbidden operator right after expression
  if (node && ts.peek().kind === "op") {
    const opTok = ts.peek();
    diagnostics.push(
      makeDiag(
        opTok.line,
        opTok.column,
        opTok.value.length,
        "BEHAVIORAL_OP_FORBIDDEN",
        `这里不能直接使用运算符 "${opTok.value}"，请声明并连接逻辑或算术元件`,
        `Forbidden behavioral operator "${opTok.value}"`,
      ),
    );
    return null;
  }

  return node;
}

function parseDstTarget(ts: TokenStream, diagnostics: Diagnostic[]): DstTarget | null {
  ts.skipNewlines();
  const idTok = ts.peek();
  if (idTok.kind !== "ident") {
    diagnostics.push(
      makeDiag(
        idTok.line,
        idTok.column,
        Math.max(1, idTok.value.length),
        "EXPECTED_TARGET",
        `箭头 "->" 后面需要写输出端口名或元件输入引脚（如 n1.in1）`,
        `Expected wire destination, got "${idTok.value}"`,
      ),
    );
    return null;
  }
  if (checkForbiddenKeyword(idTok, diagnostics)) {
    ts.next();
    return null;
  }
  ts.next();

  let pin: string | undefined;
  let pinLine: number | undefined;
  let pinColumn: number | undefined;
  let endCol = idTok.endColumn;
  if (ts.matchPunct(".")) {
    const pTok = ts.next();
    if (pTok.kind !== "ident") {
      diagnostics.push(
        makeDiag(idTok.line, idTok.endColumn, 1, "EXPECTED_PIN", `点号 "." 后缺少引脚名，例如 ${idTok.value}.in1`, `Expected pin name after '.'`),
      );
      return null;
    }
    pin = pTok.value;
    pinLine = pTok.line;
    pinColumn = pTok.column;
    endCol = pTok.endColumn;
  }

  let slice: SliceSpec | undefined;
  if (ts.peek().kind === "punct" && ts.peek().value === "[") {
    const openTok = ts.next();
    const parsedSlice = parseSliceAfterOpenBracket(ts, openTok, diagnostics);
    if (!parsedSlice) return null;
    slice = parsedSlice;
    endCol = parsedSlice.endColumn;
  }

  return {
    name: idTok.value,
    pin,
    pinLine,
    pinColumn,
    slice,
    line: idTok.line,
    column: idTok.column,
    endColumn: endCol,
  };
}

function parseInlineHeaderDecls(
  ts: TokenStream,
  inputDecls: SignalDecl[],
  outputDecls: SignalDecl[],
  seenIds: Set<string>,
  diagnostics: Diagnostic[],
  forbidInline: boolean,
): void {
  while (ts.peek().kind !== "eof") {
    ts.skipStmtSeparators();
    const t = ts.peek();
    if (
      t.kind === "ident" &&
      (t.value === "in" || t.value === "out") &&
      ts.peek(1).kind === "punct" &&
      ts.peek(1).value === ":"
    ) {
      const dirTok = ts.next();
      ts.next(); // consume ':'
      if (forbidInline) {
        diagnostics.push(
          makeDiag(
            dirTok.line,
            dirTok.column,
            dirTok.value.length + 1,
            "PORT_IN_BODY",
            `本关的输入/输出接口已经固定好了，不需要再写 "${dirTok.value}:"`,
            `Unexpected inline port header "${dirTok.value}:"`,
          ),
        );
        ts.syncToStmtEnd();
        continue;
      }
      const isInput = dirTok.value === "in";
      while (ts.peek().kind !== "eof" && ts.peek().kind !== "newline" && !(ts.peek().kind === "punct" && ts.peek().value === ";")) {
        const idTok = ts.peek();
        if (idTok.kind !== "ident") {
          diagnostics.push(
            makeDiag(idTok.line, idTok.column, Math.max(1, idTok.value.length), "PORT_SYNTAX", `接口声明 "${dirTok.value}:" 里期望信号名`, "Expected port name"),
          );
          ts.syncToStmtEnd();
          break;
        }
        ts.next();
        let width = 1;
        if (ts.peek().kind === "punct" && ts.peek().value === "[") {
          const openTok = ts.next();
          const slice = parseSliceAfterOpenBracket(ts, openTok, diagnostics);
          if (slice) {
            if (slice.lo === undefined || slice.lo !== 0 || slice.hi < 0 || slice.hi > 255) {
              diagnostics.push(
                makeDiag(
                  slice.line,
                  slice.column,
                  slice.endColumn - slice.column,
                  "INVALID_BUS_WIDTH",
                  `总线位宽请写成 [高位:0] 格式（位宽 1~256），例如 [7:0]`,
                  `Invalid bus width syntax`,
                ),
              );
            } else {
              width = slice.hi + 1;
            }
          }
        }
        if (seenIds.has(idTok.value)) {
          diagnostics.push(
            makeDiag(idTok.line, idTok.column, idTok.value.length, "DUPLICATE_ID", `端口 "${idTok.value}" 重复声明`, `Duplicate port "${idTok.value}"`),
          );
        } else {
          seenIds.add(idTok.value);
          const decl: SignalDecl = { name: idTok.value, width, line: idTok.line, column: idTok.column };
          if (isInput) inputDecls.push(decl);
          else outputDecls.push(decl);
        }
        if (ts.matchPunct(",")) continue;
        break;
      }
      continue;
    }
    if (t.kind === "ident" && t.value.toLowerCase() === "chip" && !forbidInline) {
      ts.next();
      if (ts.peek().kind === "ident") ts.next();
      ts.syncToStmtEnd();
      continue;
    }
    break;
  }
}

/**
 * 将 C++ 风格极简连线语法（<TYPE> id1, id2; 与 src -> dst1, dst2;）
 * 编译为可仿真的器件图与中文诊断列表。零 DOM / Node 依赖。
 */
export function compileDesign(source: string, options: VerifyOptions = {}): CompiledDesign {
  const diagnostics: Diagnostic[] = [];
  const depth = options._depth ?? 0;

  const emptyCompiled = (diags: Diagnostic[]): CompiledDesign => ({
    parsed: {
      moduleName: "",
      inputs: [],
      outputs: [],
      inputDecls: [],
      outputDecls: [],
      wireDecls: [],
      parts: [],
      wires: [],
      deviceOrder: [],
      isSequential: false,
      diagnostics: diags,
    },
    devices: new Map(),
    deviceOrder: [],
    inputPins: [],
    outputPins: [],
    inputDecls: [],
    outputDecls: [],
    wires: [],
    nandCount: null,
  });

  if (typeof source !== "string") {
    return emptyCompiled([makeDiag(1, 1, 1, "INVALID_INPUT", "设计代码必须是文本字符串", "Invalid source")]);
  }
  if (source.length > MAX_CODE_LENGTH) {
    return emptyCompiled([
      makeDiag(
        1,
        1,
        1,
        "CODE_TOO_LONG",
        `代码长度超过上限（${MAX_CODE_LENGTH} 字符）`,
        "Code exceeds max length",
      ),
    ]);
  }

  const tokens = tokenize(source, diagnostics);
  const ts = new TokenStream(tokens);

  let moduleName = "";
  const inputDecls: SignalDecl[] = [];
  const outputDecls: SignalDecl[] = [];
  const seenIds = new Set<string>();

  if (options.expectedIface) {
    const parsedIface = parseModuleHeader(options.expectedIface);
    moduleName = parsedIface.moduleName;
    for (const d of parsedIface.inputs) {
      inputDecls.push(d);
      seenIds.add(d.name);
    }
    for (const d of parsedIface.outputs) {
      outputDecls.push(d);
      seenIds.add(d.name);
    }
  }

  parseInlineHeaderDecls(ts, inputDecls, outputDecls, seenIds, diagnostics, Boolean(options.expectedIface));

  const inputWidths = new Map<string, number>(inputDecls.map((d) => [d.name, d.width]));
  const outputWidths = new Map<string, number>(outputDecls.map((d) => [d.name, d.width]));

  const allowedDevices = getAllowedDeviceSet(options);
  const parts: PartDecl[] = [];
  const devices = new Map<string, Device>();
  const deviceWidths = new Map<string, { inputs: Map<string, number>; outputs: Map<string, number> }>();
  const wireStmts: WireStmt[] = [];

  // ===== Pass 1: 收集所有元件声明，并解析全部连线语句 =====
  while (ts.peek().kind !== "eof") {
    ts.skipStmtSeparators();
    if (ts.peek().kind === "eof") break;

    const firstTok = ts.peek();
    if (checkForbiddenKeyword(firstTok, diagnostics)) {
      ts.syncToStmtEnd();
      continue;
    }

    // 元件声明语句：<TYPE> id1, id2, ...;
    if (firstTok.kind === "ident" && ts.peek(1).kind === "ident") {
      const typeTok = ts.next();
      const rawType = typeTok.value;
      const canonType = rawType.toUpperCase();

      const allowed = allowedDevices.has(canonType);
      const known = isBuiltinDeviceType(canonType) || canonType === "CTRL_UNIT";
      if (!allowed) {
        const firstInstTok = ts.peek();
        diagnostics.push(
          makeDiag(
            typeTok.line,
            typeTok.column,
            rawType.length,
            known ? "LOCKED_PART_TYPE" : "UNKNOWN_PART_TYPE",
            known
              ? `元件 "${canonType}" 尚未解锁，请先完成对应前置关卡`
              : `不认识元件 "${rawType}"；如果是想连线，请写成 "${rawType} -> ${firstInstTok.value}"`,
            `Unknown or locked device type "${rawType}"`,
          ),
        );
      }

      while (ts.peek().kind !== "eof") {
        const instTok = ts.peek();
        if (instTok.kind !== "ident") {
          diagnostics.push(
            makeDiag(
              instTok.line,
              instTok.column,
              Math.max(1, instTok.value.length),
              "INVALID_ID",
              `元件声明 "${rawType}" 后面需要写芯片名字（如 ${rawType} u1, u2;）`,
              `Expected instance name after "${rawType}"`,
            ),
          );
          ts.syncToStmtEnd();
          break;
        }
        if (checkForbiddenKeyword(instTok, diagnostics)) {
          ts.syncToStmtEnd();
          break;
        }
        ts.next();
        const instId = instTok.value;

        if (allowed) {
          if (seenIds.has(instId)) {
            diagnostics.push(
              makeDiag(
                instTok.line,
                instTok.column,
                instId.length,
                "DUPLICATE_ID",
                `名字 "${instId}" 已经用过了（不能和端口或其他芯片重名）`,
                `Duplicate id "${instId}"`,
              ),
            );
          } else if (parts.length >= MAX_PART_COUNT) {
            diagnostics.push(
              makeDiag(
                instTok.line,
                instTok.column,
                instId.length,
                "TOO_MANY_PARTS",
                `元件数量超过上限（最多 ${MAX_PART_COUNT} 个）`,
                "Too many parts",
              ),
            );
          } else {
            const dev = instantiateDevice(instId, canonType, options, depth, diagnostics, typeTok.line, typeTok.column);
            if (dev) {
              seenIds.add(instId);
              parts.push({ id: instId, type: canonType, line: instTok.line, column: instTok.column, typeColumn: typeTok.column });
              devices.set(instId, dev);
              deviceWidths.set(instId, getDeviceBusWidths(dev));
            }
          }
        }

        if (ts.matchPunct(",")) {
          ts.skipNewlines();
          continue;
        }
        if (ts.peek().kind === "punct" && ts.peek().value === ";") {
          ts.next();
          break;
        }
        if (ts.peek().kind === "newline") {
          const nlIdx = ts.pos;
          ts.skipNewlines();
          if (ts.peek().kind === "punct" && ts.peek().value === ",") {
            ts.next();
            ts.skipNewlines();
            continue;
          }
          if (ts.peek().kind === "punct" && ts.peek().value === ";") {
            ts.next();
            break;
          }
          diagnostics.push(
            makeDiag(
              instTok.line,
              instTok.endColumn,
              1,
              "MISSING_SEMICOLON",
              `语句末尾缺少分号 ";"（请写成 ${rawType} ${instId};）`,
              `Missing ';' after device declaration`,
            ),
          );
          ts.pos = nlIdx;
          ts.skipNewlines();
          break;
        }
        if (ts.peek().kind === "eof") {
          diagnostics.push(
            makeDiag(
              instTok.line,
              instTok.endColumn,
              1,
              "MISSING_SEMICOLON",
              `语句末尾缺少分号 ";"（请写成 ${rawType} ${instId};）`,
              `Missing ';' after device declaration`,
            ),
          );
          break;
        }
        const badTok = ts.peek();
        diagnostics.push(
          makeDiag(
            badTok.line,
            badTok.column,
            Math.max(1, badTok.value.length),
            "PART_SYNTAX",
            `多个芯片名之间请用逗号 "," 分隔，语句末尾必须加分号 ";"`,
            `Expected ',' or ';' in device declaration`,
          ),
        );
        ts.syncToStmtEnd();
        break;
      }
      continue;
    }

    // 连线语句：<src> -> <dst1>, <dst2>, ...;
    const src = parseSrcExpr(ts, diagnostics, false);
    if (!src) {
      ts.syncToStmtEnd();
      continue;
    }

    const arrowTok = ts.peek();
    if (arrowTok.kind === "punct" && arrowTok.value === "=") {
      diagnostics.push(
        makeDiag(
          arrowTok.line,
          arrowTok.column,
          1,
          "ASSIGN_SYNTAX_FORBIDDEN",
          `请使用连线箭头 "->" 而不是 "="：先声明芯片（如 "NAND n1;"），再用 "in1 -> n1.in1;" 连接`,
          `Unexpected '=' in wire syntax`,
        ),
      );
      ts.syncToStmtEnd();
      continue;
    }
    if (arrowTok.kind !== "arrow") {
      diagnostics.push(
        makeDiag(
          arrowTok.line,
          arrowTok.column,
          Math.max(1, arrowTok.value.length),
          "MISSING_ARROW",
          `连线语句缺少箭头 "->"，正确写法例如：in1 -> n1.in1;`,
          `Expected '->' in wire statement`,
        ),
      );
      ts.syncToStmtEnd();
      continue;
    }
    ts.next(); // consume '->'

    const dsts: DstTarget[] = [];
    while (ts.peek().kind !== "eof") {
      const dst = parseDstTarget(ts, diagnostics);
      if (!dst) {
        ts.syncToStmtEnd();
        break;
      }
      dsts.push(dst);

      if (ts.matchPunct(",")) {
        ts.skipNewlines();
        continue;
      }
      if (ts.peek().kind === "arrow") {
        const extraArrow = ts.peek();
        diagnostics.push(
          makeDiag(
            extraArrow.line,
            extraArrow.column,
            2,
            "CHAINED_ARROW",
            `每条连线只能写一个 "->"，请把串联连线拆成两行`,
            `Chained '->' is not allowed`,
          ),
        );
        ts.syncToStmtEnd();
        break;
      }
      if (ts.peek().kind === "punct" && ts.peek().value === ";") {
        ts.next();
        break;
      }
      if (ts.peek().kind === "newline") {
        const nlIdx = ts.pos;
        ts.skipNewlines();
        if (ts.peek().kind === "punct" && ts.peek().value === ",") {
          ts.next();
          ts.skipNewlines();
          continue;
        }
        if (ts.peek().kind === "punct" && ts.peek().value === ";") {
          ts.next();
          break;
        }
        diagnostics.push(
          makeDiag(
            dst.line,
            dst.endColumn,
            1,
            "MISSING_SEMICOLON",
            `连线语句末尾缺少分号 ";"`,
            `Missing ';' after wire statement`,
          ),
        );
        ts.pos = nlIdx;
        ts.skipNewlines();
        break;
      }
      if (ts.peek().kind === "eof") {
        diagnostics.push(
          makeDiag(
            dst.line,
            dst.endColumn,
            1,
            "MISSING_SEMICOLON",
            `连线语句末尾缺少分号 ";"`,
            `Missing ';' after wire statement`,
          ),
        );
        break;
      }
      const badTok = ts.peek();
      if (badTok.kind === "op") {
        diagnostics.push(
          makeDiag(
            badTok.line,
            badTok.column,
            badTok.value.length,
            "BEHAVIORAL_OP_FORBIDDEN",
            `这里不能直接使用运算符 "${badTok.value}"`,
            `Forbidden operator "${badTok.value}"`,
          ),
        );
      } else {
        diagnostics.push(
          makeDiag(
            badTok.line,
            badTok.column,
            Math.max(1, badTok.value.length),
            "UNEXPECTED_TOKEN",
            `连线终点后面出现多余的内容 "${badTok.value}"；多条独立连线之间必须用分号 ";" 分隔`,
            `Unexpected token "${badTok.value}" after wire target`,
          ),
        );
      }
      ts.syncToStmtEnd();
      break;
    }

    if (dsts.length > 0) {
      wireStmts.push({ src, dsts, line: firstTok.line, column: firstTok.column });
    }
  }

  // ===== Pass 2: 校验并生成物理连线 =====
  const wires: WireDecl[] = [];
  const driverByDst = new Map<string, WireDecl>();

  const resolveSliceBits = (
    baseName: string,
    width: number,
    slice: SliceSpec,
    prefixBits: string[],
  ): string[] | null => {
    if (slice.lo === undefined) {
      if (width === 1) {
        diagnostics.push(
          makeDiag(
            slice.line,
            slice.column,
            slice.endColumn - slice.column,
            "INVALID_INDEX",
            `信号 "${baseName}" 只有 1 位，不用加下标 [${slice.hi}]，直接写 ${baseName}`,
            `Index on 1-bit signal "${baseName}"`,
          ),
        );
        return null;
      }
      if (slice.hi < 0 || slice.hi >= width) {
        diagnostics.push(
          makeDiag(
            slice.line,
            slice.column,
            slice.endColumn - slice.column,
            "INVALID_INDEX",
            `总线 "${baseName}" 共 ${width} 位（有效下标 0~${width - 1}），下标 [${slice.hi}] 越界了`,
            `Index out of bounds ${baseName}[${slice.hi}]`,
          ),
        );
        return null;
      }
      return [prefixBits[slice.hi]];
    }
    if (width === 1) {
      diagnostics.push(
        makeDiag(
          slice.line,
          slice.column,
          slice.endColumn - slice.column,
          "INVALID_INDEX",
          `信号 "${baseName}" 只有 1 位，不能切片 [${slice.hi}:${slice.lo}]`,
          `Slice on 1-bit signal "${baseName}"`,
        ),
      );
      return null;
    }
    if (slice.hi < slice.lo) {
      diagnostics.push(
        makeDiag(
          slice.line,
          slice.column,
          slice.endColumn - slice.column,
          "INVALID_INDEX",
          `切片顺序反了：请把高位写在左边，例如写成 ${baseName}[${slice.lo}:${slice.hi}]`,
          `Ascending slice ${baseName}[${slice.hi}:${slice.lo}]`,
        ),
      );
      return null;
    }
    if (slice.lo < 0 || slice.hi >= width) {
      diagnostics.push(
        makeDiag(
          slice.line,
          slice.column,
          slice.endColumn - slice.column,
          "INVALID_INDEX",
          `总线 "${baseName}" 共 ${width} 位（有效下标 0~${width - 1}），切片 [${slice.hi}:${slice.lo}] 越界了`,
          `Invalid slice ${baseName}[${slice.hi}:${slice.lo}]`,
        ),
      );
      return null;
    }
    const out: string[] = [];
    for (let i = slice.lo; i <= slice.hi; i++) out.push(prefixBits[i]);
    return out;
  };

  interface EvalBits {
    bits: string[];
    raw: string;
    line: number;
    column: number;
    endColumn: number;
  }

  const evalSrc = (expr: SrcExpr, targetWidth?: number, reportErrors = true): EvalBits | null => {
    switch (expr.kind) {
      case "number": {
        const info = parseNumberLiteral(expr.raw, expr.line, expr.column, diagnostics, reportErrors);
        if (!info) return null;
        if (targetWidth !== undefined && targetWidth >= 1) {
          if (info.value === 0n) {
            return {
              bits: new Array<string>(targetWidth).fill("0"),
              raw: expr.raw,
              line: expr.line,
              column: expr.column,
              endColumn: expr.endColumn,
            };
          }
          const maxVal = (1n << BigInt(targetWidth)) - 1n;
          if (info.value > maxVal) {
            if (reportErrors) {
              diagnostics.push(
                makeDiag(
                  expr.line,
                  expr.column,
                  expr.raw.length,
                  "BUS_WIDTH_MISMATCH",
                  `数字 "${expr.raw}" 超出了 ${targetWidth} 位能表示的最大值（${maxVal.toString()}）`,
                  `Literal "${expr.raw}" overflows ${targetWidth} bits`,
                ),
              );
            }
            return null;
          }
          return {
            bits: bigintToLsbBits(info.value, targetWidth),
            raw: expr.raw,
            line: expr.line,
            column: expr.column,
            endColumn: expr.endColumn,
          };
        }
        return {
          bits: bigintToLsbBits(info.value, info.naturalWidth),
          raw: expr.raw,
          line: expr.line,
          column: expr.column,
          endColumn: expr.endColumn,
        };
      }

      case "signal": {
        if (expr.pin !== undefined) {
          const dw = deviceWidths.get(expr.name);
          if (!dw) {
            if (reportErrors) {
              diagnostics.push(
                makeDiag(
                  expr.line,
                  expr.column,
                  expr.name.length,
                  "UNKNOWN_PART_TYPE",
                  `找不到芯片 "${expr.name}"，请先声明它（例如 "NAND ${expr.name};"）`,
                  `Unknown instance "${expr.name}"`,
                ),
              );
            }
            return null;
          }
          const outW = dw.outputs.get(expr.pin);
          const inW = dw.inputs.get(expr.pin);
          if (outW === undefined) {
            if (inW !== undefined) {
              if (reportErrors) {
                diagnostics.push(
                  makeDiag(
                    expr.pinLine ?? expr.line,
                    expr.pinColumn ?? expr.column,
                    expr.pin.length,
                    "WRONG_PIN_DIRECTION",
                    `"${expr.name}.${expr.pin}" 是输入脚，只能放在 "->" 右边，不能从它往外拉线`,
                    `Cannot read input pin "${expr.name}.${expr.pin}"`,
                  ),
                );
              }
            } else if (reportErrors) {
              const avail = Array.from(dw.outputs.keys()).join(", ");
              diagnostics.push(
                makeDiag(
                  expr.pinLine ?? expr.line,
                  expr.pinColumn ?? expr.column,
                  expr.pin.length,
                  "UNKNOWN_PIN",
                  `芯片 "${expr.name}" 没有叫 "${expr.pin}" 的输出脚（可用：${avail}）`,
                  `Unknown output pin "${expr.name}.${expr.pin}"`,
                ),
              );
            }
            return null;
          }
          const fullBits =
            outW === 1
              ? [`${expr.name}.${expr.pin}`]
              : Array.from({ length: outW }, (_, i) => `${expr.name}.${expr.pin}[${i}]`);
          if (expr.slice) {
            if (!reportErrors) return null;
            const sliced = resolveSliceBits(`${expr.name}.${expr.pin}`, outW, expr.slice, fullBits);
            if (!sliced) return null;
            const rawSlice = expr.slice.lo === undefined ? `[${expr.slice.hi}]` : `[${expr.slice.hi}:${expr.slice.lo}]`;
            return { bits: sliced, raw: `${expr.name}.${expr.pin}${rawSlice}`, line: expr.line, column: expr.column, endColumn: expr.endColumn };
          }
          return { bits: fullBits, raw: `${expr.name}.${expr.pin}`, line: expr.line, column: expr.column, endColumn: expr.endColumn };
        }

        // Plain port name
        if (inputWidths.has(expr.name)) {
          const w = inputWidths.get(expr.name)!;
          const fullBits = expandBusSignal(expr.name, w);
          if (expr.slice) {
            if (!reportErrors) return null;
            const sliced = resolveSliceBits(expr.name, w, expr.slice, fullBits);
            if (!sliced) return null;
            const rawSlice = expr.slice.lo === undefined ? `[${expr.slice.hi}]` : `[${expr.slice.hi}:${expr.slice.lo}]`;
            return { bits: sliced, raw: `${expr.name}${rawSlice}`, line: expr.line, column: expr.column, endColumn: expr.endColumn };
          }
          return { bits: fullBits, raw: expr.name, line: expr.line, column: expr.column, endColumn: expr.endColumn };
        }
        if (outputWidths.has(expr.name)) {
          if (reportErrors) {
            diagnostics.push(
              makeDiag(
                expr.line,
                expr.column,
                expr.name.length,
                "WRONG_PIN_DIRECTION",
                `"${expr.name}" 是本关的输出端口，只能放在 "->" 右边；要复用芯片算出的值，请直接从那个芯片的输出脚（如 f.q）拉线`,
                `Cannot read output port "${expr.name}"`,
              ),
            );
          }
          return null;
        }
        if (deviceWidths.has(expr.name)) {
          if (reportErrors) {
            const firstOut = Array.from(deviceWidths.get(expr.name)!.outputs.keys())[0] ?? "y";
            diagnostics.push(
              makeDiag(
                expr.line,
                expr.column,
                expr.name.length,
                "MISSING_PIN",
                `请写明要从芯片 "${expr.name}" 的哪个输出脚拉线，例如 "${expr.name}.${firstOut}"`,
                `Missing output pin on device "${expr.name}"`,
              ),
            );
          }
          return null;
        }
        if (reportErrors) {
          diagnostics.push(
            makeDiag(
              expr.line,
              expr.column,
              expr.name.length,
              "UNKNOWN_PIN",
              `找不到输入信号或芯片 "${expr.name}"，请检查拼写`,
              `Unknown signal "${expr.name}"`,
            ),
          );
        }
        return null;
      }

      case "concat": {
        const partsBits: EvalBits[] = [];
        for (const item of expr.items) {
          const ev = evalSrc(item, undefined, reportErrors);
          if (!ev) return null;
          partsBits.push(ev);
        }
        const bits: string[] = [];
        for (let i = partsBits.length - 1; i >= 0; i--) {
          bits.push(...partsBits[i].bits);
        }
        return {
          bits,
          raw: `[${partsBits.map((p) => p.raw).join(", ")}]`,
          line: expr.line,
          column: expr.column,
          endColumn: expr.endColumn,
        };
      }

      case "builtin": {
        if (expr.name === "repeat") {
          if (expr.args.length !== 2) {
            if (reportErrors) {
              diagnostics.push(
                makeDiag(expr.line, expr.column, expr.name.length, "ARG_COUNT_MISMATCH", `repeat 用法是 repeat(信号, 次数)，例如 repeat(a[7], 8)`, `Invalid repeat() args`),
              );
            }
            return null;
          }
          const base = evalSrc(expr.args[0], undefined, reportErrors);
          if (!base) return null;
          if (expr.args[1].kind !== "number") {
            if (reportErrors) {
              diagnostics.push(
                makeDiag(expr.args[1].line, expr.args[1].column, Math.max(1, expr.args[1].endColumn - expr.args[1].column), "INVALID_REPLICATION", `repeat 的第 2 个参数（次数）必须是正整数`, `repeat count must be integer`),
              );
            }
            return null;
          }
          const cnt = parseNumberLiteral(expr.args[1].raw, expr.args[1].line, expr.args[1].column, diagnostics, reportErrors);
          if (!cnt || cnt.value < 1n || cnt.value > 256n) {
            if (reportErrors) {
              diagnostics.push(
                makeDiag(expr.args[1].line, expr.args[1].column, expr.args[1].raw.length, "INVALID_REPLICATION", `repeat 次数必须在 1~256 之间`, `Invalid repeat count`),
              );
            }
            return null;
          }
          const count = Number(cnt.value);
          if (base.bits.length * count > 256) {
            if (reportErrors) {
              diagnostics.push(
                makeDiag(expr.line, expr.column, expr.endColumn - expr.column, "INVALID_BUS_WIDTH", `repeat 结果超过 256 位上限`, `repeat too wide`),
              );
            }
            return null;
          }
          const bits: string[] = [];
          for (let r = 0; r < count; r++) bits.push(...base.bits);
          return { bits, raw: `repeat(${base.raw}, ${count})`, line: expr.line, column: expr.column, endColumn: expr.endColumn };
        }

        // sext(src, width)
        if (expr.args.length !== 2) {
          if (reportErrors) {
            diagnostics.push(
              makeDiag(expr.line, expr.column, expr.name.length, "ARG_COUNT_MISMATCH", `sext 用法是 sext(信号, 目标位宽)，例如 sext(inst[7:0], 16)`, `Invalid sext() args`),
            );
          }
          return null;
        }
        const base = evalSrc(expr.args[0], undefined, reportErrors);
        if (!base) return null;
        if (expr.args[1].kind !== "number") {
          if (reportErrors) {
            diagnostics.push(
              makeDiag(expr.args[1].line, expr.args[1].column, Math.max(1, expr.args[1].endColumn - expr.args[1].column), "INVALID_BUS_WIDTH", `sext 的第 2 个参数（目标位宽）必须是正整数`, `sext width must be integer`),
            );
          }
          return null;
        }
        const wInfo = parseNumberLiteral(expr.args[1].raw, expr.args[1].line, expr.args[1].column, diagnostics, reportErrors);
        if (!wInfo || wInfo.value < 1n || wInfo.value > 256n) {
          if (reportErrors) {
            diagnostics.push(
              makeDiag(expr.args[1].line, expr.args[1].column, expr.args[1].raw.length, "INVALID_BUS_WIDTH", `sext 目标位宽必须在 1~256 之间`, `Invalid sext width`),
            );
          }
          return null;
        }
        const newW = Number(wInfo.value);
        if (newW < base.bits.length) {
          if (reportErrors) {
            diagnostics.push(
              makeDiag(expr.line, expr.column, expr.endColumn - expr.column, "BUS_WIDTH_MISMATCH", `sext 目标位宽 ${newW} 不能小于原信号位宽 ${base.bits.length}`, `sext target width smaller than source`),
            );
          }
          return null;
        }
        const signBit = base.bits[base.bits.length - 1];
        const bits = [...base.bits];
        while (bits.length < newW) bits.push(signBit);
        return { bits, raw: `sext(${base.raw}, ${newW})`, line: expr.line, column: expr.column, endColumn: expr.endColumn };
      }
    }
  };

  const resolveDst = (dst: DstTarget): { bits: string[]; raw: string } | null => {
    if (dst.pin !== undefined) {
      const dw = deviceWidths.get(dst.name);
      if (!dw) {
        diagnostics.push(
          makeDiag(
            dst.line,
            dst.column,
            dst.name.length,
            "UNKNOWN_PART_TYPE",
            `找不到芯片 "${dst.name}"，请先声明它（例如 "NAND ${dst.name};"）`,
            `Unknown instance "${dst.name}"`,
          ),
        );
        return null;
      }
      const inW = dw.inputs.get(dst.pin);
      const outW = dw.outputs.get(dst.pin);
      if (inW === undefined) {
        if (outW !== undefined) {
          diagnostics.push(
            makeDiag(
              dst.pinLine ?? dst.line,
              dst.pinColumn ?? dst.column,
              dst.pin.length,
              "WRONG_PIN_DIRECTION",
              `"${dst.name}.${dst.pin}" 是输出脚，只能放在 "->" 左边，不能往它里面连线`,
              `Cannot drive output pin "${dst.name}.${dst.pin}"`,
            ),
          );
        } else {
          const avail = Array.from(dw.inputs.keys()).join(", ");
          diagnostics.push(
            makeDiag(
              dst.pinLine ?? dst.line,
              dst.pinColumn ?? dst.column,
              dst.pin.length,
              "UNKNOWN_PIN",
              `芯片 "${dst.name}" 没有叫 "${dst.pin}" 的输入脚（可用：${avail}）`,
              `Unknown input pin "${dst.name}.${dst.pin}"`,
            ),
          );
        }
        return null;
      }
      const fullBits =
        inW === 1
          ? [`${dst.name}.${dst.pin}`]
          : Array.from({ length: inW }, (_, i) => `${dst.name}.${dst.pin}[${i}]`);
      if (dst.slice) {
        const sliced = resolveSliceBits(`${dst.name}.${dst.pin}`, inW, dst.slice, fullBits);
        if (!sliced) return null;
        const rawSlice = dst.slice.lo === undefined ? `[${dst.slice.hi}]` : `[${dst.slice.hi}:${dst.slice.lo}]`;
        return { bits: sliced, raw: `${dst.name}.${dst.pin}${rawSlice}` };
      }
      return { bits: fullBits, raw: `${dst.name}.${dst.pin}` };
    }

    // Plain output port
    if (outputWidths.has(dst.name)) {
      const w = outputWidths.get(dst.name)!;
      const fullBits = expandBusSignal(dst.name, w);
      if (dst.slice) {
        const sliced = resolveSliceBits(dst.name, w, dst.slice, fullBits);
        if (!sliced) return null;
        const rawSlice = dst.slice.lo === undefined ? `[${dst.slice.hi}]` : `[${dst.slice.hi}:${dst.slice.lo}]`;
        return { bits: sliced, raw: `${dst.name}${rawSlice}` };
      }
      return { bits: fullBits, raw: dst.name };
    }
    if (inputWidths.has(dst.name)) {
      diagnostics.push(
        makeDiag(
          dst.line,
          dst.column,
          dst.name.length,
          "WRONG_PIN_DIRECTION",
          `输入端口 "${dst.name}" 是只读的，不能放在 "->" 右边`,
          `Cannot drive input port "${dst.name}"`,
        ),
      );
      return null;
    }
    if (deviceWidths.has(dst.name)) {
      const firstIn = Array.from(deviceWidths.get(dst.name)!.inputs.keys())[0] ?? "a";
      diagnostics.push(
        makeDiag(
          dst.line,
          dst.column,
          dst.name.length,
          "MISSING_PIN",
          `请写明要连到芯片 "${dst.name}" 的哪个输入脚，例如 "${dst.name}.${firstIn}"`,
          `Missing input pin on device "${dst.name}"`,
        ),
      );
      return null;
    }
    diagnostics.push(
      makeDiag(
        dst.line,
        dst.column,
        dst.name.length,
        "UNKNOWN_PIN",
        `找不到输出端口或芯片 "${dst.name}"，请检查拼写`,
        `Unknown target "${dst.name}"`,
      ),
    );
    return null;
  };

  for (const stmt of wireStmts) {
    for (const dst of stmt.dsts) {
      const dstRes = resolveDst(dst);
      if (!dstRes) continue;
      const srcRes = evalSrc(stmt.src, dstRes.bits.length, true);
      if (!srcRes) continue;
      if (srcRes.bits.length !== dstRes.bits.length) {
        diagnostics.push(
          makeDiag(
            stmt.line,
            stmt.column,
            Math.max(1, dst.endColumn - stmt.column),
            "BUS_WIDTH_MISMATCH",
            `位宽不匹配：左边 "${srcRes.raw}" 是 ${srcRes.bits.length} 位，右边 "${dstRes.raw}" 是 ${dstRes.bits.length} 位`,
            `Width mismatch (${srcRes.bits.length} vs ${dstRes.bits.length})`,
          ),
        );
        continue;
      }
      for (let i = 0; i < dstRes.bits.length; i++) {
        const dPin = dstRes.bits[i];
        const prev = driverByDst.get(dPin);
        if (prev) {
          diagnostics.push(
            makeDiag(
              dst.line,
              dst.column,
              Math.max(1, dst.endColumn - dst.column),
              "MULTI_DRIVER",
              `"${dPin}" 被连了两次线（第 ${prev.line} 行已经连过了）`,
              `Multiple drivers on "${dPin}"`,
            ),
          );
          continue;
        }
        const wire: WireDecl = {
          startRaw: srcRes.raw,
          endRaw: dstRes.raw,
          start: srcRes.bits[i],
          end: dPin,
          line: stmt.line,
          column: stmt.column,
          endColumn: dst.endColumn,
        };
        driverByDst.set(dPin, wire);
        wires.push(wire);
      }
    }
  }

  // ===== Empty design & undriven outputs =====
  if (!diagnostics.some((d) => d.severity === "error")) {
    if (parts.length === 0 && wireStmts.length === 0 && outputDecls.length > 0) {
      diagnostics.push(
        makeDiag(1, 1, 1, "EMPTY_DESIGN", `还没有声明芯片或连线，请先写例如 "NAND n1;" 和 "in1 -> n1.in1;"`, "Empty design"),
      );
    } else {
      for (const outDecl of outputDecls) {
        const pins = expandBusSignal(outDecl.name, outDecl.width);
        const missing = pins.filter((p) => !driverByDst.has(p));
        if (missing.length > 0) {
          const hint =
            outDecl.width === 1
              ? `输出 "${outDecl.name}" 还没有连线，请用 "... -> ${outDecl.name};" 连上`
              : missing.length === outDecl.width
                ? `输出总线 "${outDecl.name}[${outDecl.width - 1}:0]" 还没有连线`
                : `输出总线 "${outDecl.name}" 还有部分位没有连线（例如 ${missing.slice(0, 4).join(", ")}${missing.length > 4 ? " ..." : ""}）`;
          diagnostics.push(
            makeDiag(1, 1, 1, "UNDRIVEN_OUTPUT", hint, `Undriven output "${outDecl.name}"`),
          );
        }
      }
    }
  }

  // ===== Topological sort & combinational cycle detection =====
  const inDegree = new Map<string, number>();
  const depsOut = new Map<string, Set<string>>();
  for (const id of devices.keys()) {
    inDegree.set(id, 0);
    depsOut.set(id, new Set());
  }
  const seenEdges = new Set<string>();
  for (const w of wires) {
    const sDot = w.start.indexOf(".");
    const eDot = w.end.indexOf(".");
    if (sDot < 0 || eDot < 0) continue;
    const sId = w.start.slice(0, sDot);
    const eId = w.end.slice(0, eDot);
    const eDev = devices.get(eId);
    if (!eDev || eDev.isSequential()) continue;
    const edgeKey = `${sId}->${eId}`;
    if (seenEdges.has(edgeKey)) continue;
    seenEdges.add(edgeKey);
    depsOut.get(sId)!.add(eId);
    inDegree.set(eId, (inDegree.get(eId) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const deviceOrder: string[] = [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    deviceOrder.push(cur);
    const nexts = depsOut.get(cur);
    if (nexts) {
      for (const nx of nexts) {
        const nextDeg = (inDegree.get(nx) ?? 0) - 1;
        inDegree.set(nx, nextDeg);
        if (nextDeg === 0) queue.push(nx);
      }
    }
  }

  if (deviceOrder.length < devices.size) {
    const cycleNodes = Array.from(devices.keys()).filter((id) => !deviceOrder.includes(id));
    const firstNode = parts.find((p) => cycleNodes.includes(p.id));
    diagnostics.push(
      makeDiag(
        firstNode?.line ?? 1,
        firstNode?.column ?? 1,
        Math.max(1, firstNode?.id.length ?? 4),
        "COMBINATIONAL_CYCLE",
        `电路里出现了非法循环反馈（涉及芯片：${cycleNodes.slice(0, 4).join("、")}）。普通逻辑门不能首尾相接成环，只有 DFF / REG 等带记忆的芯片才能反馈`,
        "Design contains illegal combinational cycles",
      ),
    );
  }

  const inputPins = inputDecls.flatMap((d) => expandBusSignal(d.name, d.width));
  const outputPins = outputDecls.flatMap((d) => expandBusSignal(d.name, d.width));
  const isSequential = Array.from(devices.values()).some((d) => d.isSequential());
  const hasErrors = diagnostics.some((d) => d.severity === "error");

  let nandCount: number | null = null;
  if (!hasErrors) {
    const unitNands = computeNandCounts(options.completedKeys ?? [], options.userBestNands ?? {});
    let total = 0;
    for (const p of parts) {
      total += unitNands[p.type] ?? 0;
    }
    nandCount = total;
  }

  return {
    parsed: {
      moduleName,
      inputs: inputPins,
      outputs: outputPins,
      inputDecls,
      outputDecls,
      wireDecls: [],
      parts,
      wires,
      deviceOrder,
      isSequential,
      diagnostics,
    },
    devices,
    deviceOrder,
    inputPins,
    outputPins,
    inputDecls,
    outputDecls,
    wires,
    nandCount,
  };
}

/**
 * 仅解析连线设计并返回包含中文行号诊断的 ParsedDesign。
 */
export function parseDesign(source: string, options: VerifyOptions = {}): ParsedDesign {
  return compileDesign(source, options).parsed;
}

/**
 * 计算设计代码的等效 NAND 门数量。
 */
export function calculateNand(source: string, options: VerifyOptions = {}): number | null {
  return compileDesign(source, options).nandCount;
}

/**
 * 返回元件类型的引脚规格元数据（供元件库面板与补全引擎复用）。
 */
export function getDevicePinSpec(
  typeName: string,
  options: VerifyOptions = {},
): DevicePinSpec | null {
  const upper = typeName.toUpperCase();
  const mission = getMissionByKey(upper);
  const dev = createBuiltinDevice("tmp", upper);
  const nands = computeNandCounts(options.completedKeys ?? [], options.userBestNands ?? {});

  if (dev) {
    return {
      type: upper,
      titleZh: mission?.titleZh ?? upper,
      inputs: deviceMapToDecls(dev.inputs),
      outputs: deviceMapToDecls(dev.outputs),
      nandCount: nands[upper] ?? mission?.referenceNand ?? 0,
      isSequential: dev.isSequential(),
      kind: mission?.kind ?? "primitive",
    };
  }

  if (mission && mission.iface) {
    const parsedIface = parseInterfaceText(mission.iface);
    return {
      type: upper,
      titleZh: mission.titleZh,
      inputs: parsedIface.inputs,
      outputs: parsedIface.outputs,
      nandCount: nands[upper] ?? mission?.referenceNand ?? 0,
      isSequential: false,
      kind: mission.kind,
    };
  }
  return null;
}
