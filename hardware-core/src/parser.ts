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
  | "sized_literal"
  | "punct"
  | "op"
  | "eof";

interface Token {
  kind: TokenKind;
  value: string;
  line: number;
  column: number;
  endColumn: number;
}

const BEHAVIORAL_KEYWORDS = new Set([
  "reg",
  "always",
  "initial",
  "integer",
  "task",
  "function",
  "if",
  "else",
  "case",
  "for",
  "while",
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
    if (/\s/.test(ch)) {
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

    // Number or sized literal like 8'b0000_1111, 16'h00FF, 8'd15
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < stripped.length && /[0-9]/.test(stripped[j])) j++;
      if (stripped[j] === "'") {
        let k = j + 1;
        if (k < stripped.length && /[bBhHdD]/.test(stripped[k])) {
          k++;
          while (k < stripped.length && /[0-9a-fA-F_]/.test(stripped[k])) k++;
          const value = stripped.slice(i, k);
          advance(k - i);
          tokens.push({
            kind: "sized_literal",
            value,
            line: startLine,
            column: startCol,
            endColumn: col,
          });
          continue;
        }
        const value = stripped.slice(i, k);
        advance(k - i);
        diagnostics.push(
          makeDiag(
            startLine,
            startCol,
            value.length,
            "INVALID_LITERAL",
            `位宽字面量 "${value}" 格式错误，应类似 1'b0、8'b0000_1111、16'h00FF 或 8'd15`,
            `Invalid literal "${value}"`,
          ),
        );
        tokens.push({ kind: "sized_literal", value, line: startLine, column: startCol, endColumn: col });
        continue;
      }
      const value = stripped.slice(i, j);
      advance(j - i);
      tokens.push({ kind: "number", value, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Two-character operators
    const two = stripped.slice(i, i + 2);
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

    // Single-character punctuation
    if ("(),.;:[]{}".includes(ch)) {
      advance(1);
      tokens.push({ kind: "punct", value: ch, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Single-character '=' (assign) or forbidden operators
    if ("=~&|^+-*/%?!<>".includes(ch)) {
      advance(1);
      tokens.push({ kind: "op", value: ch, line: startLine, column: startCol, endColumn: col });
      continue;
    }

    // Unknown character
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

  matchPunct(p: string): boolean {
    const t = this.peek();
    if (t.kind === "punct" && t.value === p) {
      this.next();
      return true;
    }
    return false;
  }

  matchIdent(name: string): boolean {
    const t = this.peek();
    if (t.kind === "ident" && t.value === name) {
      this.next();
      return true;
    }
    return false;
  }

  syncToSemiOrEnd(): void {
    while (this.peek().kind !== "eof") {
      const t = this.peek();
      if (t.kind === "punct" && t.value === ";") {
        this.next();
        return;
      }
      if (t.kind === "ident" && t.value === "endmodule") return;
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

function parseSizedLiteral(
  raw: string,
  line: number,
  col: number,
  diagnostics: Diagnostic[],
): string[] | null {
  const m = /^([0-9]+)'([bBhHdD])([0-9a-fA-F_]+)$/.exec(raw);
  if (!m) {
    diagnostics.push(
      makeDiag(
        line,
        col,
        raw.length,
        "INVALID_LITERAL",
        `位宽字面量 "${raw}" 格式错误，应类似 1'b0、8'b0000_1111、16'h00FF 或 8'd15`,
        `Invalid literal "${raw}"`,
      ),
    );
    return null;
  }
  const width = parseInt(m[1], 10);
  const baseChar = m[2].toLowerCase();
  const digits = m[3].replace(/_/g, "");
  if (width < 1 || width > 256) {
    diagnostics.push(
      makeDiag(
        line,
        col,
        raw.length,
        "INVALID_BUS_WIDTH",
        `字面量 "${raw}" 的位宽 ${width} 不合法（需在 1~256 之间）`,
        `Invalid literal width ${width}`,
      ),
    );
    return null;
  }
  if (!digits) {
    diagnostics.push(
      makeDiag(line, col, raw.length, "INVALID_LITERAL", `位宽字面量 "${raw}" 缺少数值`, `Empty literal "${raw}"`),
    );
    return null;
  }

  let bigVal = 0n;
  if (baseChar === "b") {
    if (!/^[01]+$/.test(digits)) {
      diagnostics.push(
        makeDiag(
          line,
          col,
          raw.length,
          "INVALID_LITERAL",
          `二进制字面量 "${raw}" 只能包含 0 和 1`,
          `Invalid binary literal "${raw}"`,
        ),
      );
      return null;
    }
    bigVal = BigInt(`0b${digits}`);
  } else if (baseChar === "h") {
    if (!/^[0-9a-fA-F]+$/.test(digits)) {
      diagnostics.push(
        makeDiag(
          line,
          col,
          raw.length,
          "INVALID_LITERAL",
          `十六进制字面量 "${raw}" 包含非法字符`,
          `Invalid hex literal "${raw}"`,
        ),
      );
      return null;
    }
    bigVal = BigInt(`0x${digits}`);
  } else {
    if (!/^[0-9]+$/.test(digits)) {
      diagnostics.push(
        makeDiag(
          line,
          col,
          raw.length,
          "INVALID_LITERAL",
          `十进制字面量 "${raw}" 只能包含数字 0-9`,
          `Invalid decimal literal "${raw}"`,
        ),
      );
      return null;
    }
    bigVal = BigInt(digits);
  }

  // LSB-first expansion
  const out: string[] = [];
  for (let i = 0; i < width; i++) {
    out.push(((bigVal >> BigInt(i)) & 1n) === 1n ? "1" : "0");
  }
  return out;
}

/**
 * 解析端口或 wire 的位宽声明，必须为 [hi:0]（hi >= 0，位宽为 hi + 1）
 */
function parseWidthDecl(ts: TokenStream, diagnostics: Diagnostic[]): number | null {
  if (!ts.matchPunct("[")) return 1;
  const startTok = ts.peek(-1);
  const hiTok = ts.next();
  if (hiTok.kind !== "number") {
    diagnostics.push(
      makeDiag(
        hiTok.line,
        hiTok.column,
        Math.max(1, hiTok.value.length),
        "INVALID_BUS_WIDTH",
        `总线位宽必须写成降序 0-based 格式 [高位:0]，例如 [7:0]`,
        `Invalid bus range start "${hiTok.value}"`,
      ),
    );
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
    ts.matchPunct("]");
    return null;
  }
  if (!ts.matchPunct(":")) {
    diagnostics.push(
      makeDiag(
        startTok.line,
        startTok.column,
        Math.max(1, hiTok.endColumn - startTok.column + 1),
        "INVALID_BUS_WIDTH",
        `总线位宽缺少冒号，必须写成 0-based 降序区间（如 [${Math.max(0, parseInt(hiTok.value, 10) - 1)}:0]）`,
        `Missing ':' in bus range`,
      ),
    );
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
    ts.matchPunct("]");
    return null;
  }
  const loTok = ts.next();
  if (loTok.kind !== "number") {
    diagnostics.push(
      makeDiag(
        loTok.line,
        loTok.column,
        Math.max(1, loTok.value.length),
        "INVALID_BUS_WIDTH",
        `总线位宽下界必须为 0，格式应为 [高位:0]`,
        `Invalid bus range end "${loTok.value}"`,
      ),
    );
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
    ts.matchPunct("]");
    return null;
  }
  const closeOk = ts.matchPunct("]");
  if (!closeOk) {
    diagnostics.push(
      makeDiag(loTok.line, loTok.endColumn, 1, "MISSING_BRACKET", `位宽声明缺少右括号 "]"`, `Missing ']'`),
    );
  }
  const hi = parseInt(hiTok.value, 10);
  const lo = parseInt(loTok.value, 10);
  if (lo !== 0 || hi < 0 || hi > 255) {
    diagnostics.push(
      makeDiag(
        startTok.line,
        startTok.column,
        Math.max(1, loTok.endColumn - startTok.column + 1),
        "INVALID_BUS_WIDTH",
        `总线位宽 [${hi}:${lo}] 不合法：请使用 0-based 降序范围 [高位:0]（位宽 1~256，例如 [7:0]）`,
        `Invalid bus range [${hi}:${lo}]`,
      ),
    );
    return null;
  }
  return hi + 1;
}

export function parseModuleHeader(ifaceText: string): {
  moduleName: string;
  inputs: SignalDecl[];
  outputs: SignalDecl[];
} {
  const diags: Diagnostic[] = [];
  const tokens = tokenize(ifaceText, diags);
  const ts = new TokenStream(tokens);
  let moduleName = "";
  const inputs: SignalDecl[] = [];
  const outputs: SignalDecl[] = [];

  if (ts.matchIdent("module")) {
    const nameTok = ts.next();
    if (nameTok.kind === "ident") moduleName = nameTok.value;
    ts.matchPunct("(");
  }

  let curDir: "input" | "output" | null = null;
  let curWidth = 1;
  while (ts.peek().kind !== "eof") {
    const t = ts.peek();
    if (t.kind === "punct" && (t.value === ")" || t.value === ";")) break;
    if (t.kind === "punct" && t.value === ",") {
      ts.next();
      continue;
    }
    if (t.kind === "ident" && (t.value === "input" || t.value === "output")) {
      curDir = t.value;
      ts.next();
      const w = parseWidthDecl(ts, diags);
      curWidth = w ?? 1;
      continue;
    }
    if (t.kind === "ident" && curDir) {
      const idTok = ts.next();
      const decl: SignalDecl = {
        name: idTok.value,
        width: curWidth,
        line: idTok.line,
        column: idTok.column,
      };
      if (curDir === "input") inputs.push(decl);
      else outputs.push(decl);
      continue;
    }
    ts.next();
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
        `自定义元件 "${typeName}" 的内部设计存在错误，无法实例化`,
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

function getDeviceBusWidths(dev: Device): { inputs: Map<string, number>; outputs: Map<string, number> } {
  const build = (map: Map<string, unknown>) => {
    const widths = new Map<string, number>();
    for (const key of map.keys()) {
      const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\[([0-9]+)\]$/.exec(key);
      if (m) {
        const base = m[1];
        const idx = parseInt(m[2], 10);
        widths.set(base, Math.max(widths.get(base) ?? 0, idx + 1));
      } else {
        widths.set(key, 1);
      }
    }
    return widths;
  };
  return { inputs: build(dev.inputs), outputs: build(dev.outputs) };
}

interface ExprResult {
  /** LSB-first 展开比特：'0' | '1' | 输入引脚名 | wire 比特名 */
  bits: string[];
  raw: string;
  line: number;
  column: number;
  endColumn: number;
  /** 若原始表达式是单独无位宽字面量 "0"，允许在赋值/端口处零扩展到目标位宽 */
  isZeroLiteral?: boolean;
}

interface SignalScopes {
  inputs: Map<string, number>;
  outputs: Map<string, number>;
  wires: Map<string, number>;
}

function parseSignalRef(
  ts: TokenStream,
  role: "expr" | "lvalue",
  scopes: SignalScopes,
  diagnostics: Diagnostic[],
): ExprResult | null {
  const idTok = ts.next();
  const name = idTok.value;
  let endCol = idTok.endColumn;

  const isInput = scopes.inputs.has(name);
  const isOutput = scopes.outputs.has(name);
  const isWire = scopes.wires.has(name);

  let width: number | undefined;
  if (role === "expr") {
    if (isInput) width = scopes.inputs.get(name);
    else if (isWire) width = scopes.wires.get(name);
    else if (isOutput) {
      diagnostics.push(
        makeDiag(
          idTok.line,
          idTok.column,
          name.length,
          "WRONG_PIN_DIRECTION",
          `输出端口 "${name}" 不能作为信号源读取；如需中间值，请声明 wire 并同时驱动 "${name}"`,
          `Cannot read output port "${name}"`,
        ),
      );
      width = undefined;
    } else {
      diagnostics.push(
        makeDiag(
          idTok.line,
          idTok.column,
          name.length,
          "UNKNOWN_PIN",
          `未声明的信号或线网 "${name}"`,
          `Unknown signal "${name}"`,
        ),
      );
      width = undefined;
    }
  } else {
    if (isOutput) width = scopes.outputs.get(name);
    else if (isWire) width = scopes.wires.get(name);
    else if (isInput) {
      diagnostics.push(
        makeDiag(
          idTok.line,
          idTok.column,
          name.length,
          "WRONG_PIN_DIRECTION",
          `输入端口 "${name}" 是只读的，不能作为赋值或元件输出的目标`,
          `Cannot drive input port "${name}"`,
        ),
      );
      width = undefined;
    } else {
      diagnostics.push(
        makeDiag(
          idTok.line,
          idTok.column,
          name.length,
          "UNKNOWN_PIN",
          `未声明的输出端口或线网 "${name}"`,
          `Unknown target "${name}"`,
        ),
      );
      width = undefined;
    }
  }

  // Optional [idx] or [hi:lo]
  if (ts.matchPunct("[")) {
    const hiTok = ts.next();
    if (hiTok.kind !== "number") {
      diagnostics.push(
        makeDiag(
          hiTok.line,
          hiTok.column,
          Math.max(1, hiTok.value.length),
          "INVALID_INDEX",
          `信号 "${name}" 的下标必须是数字（0-based）`,
          `Non-numeric index on "${name}"`,
        ),
      );
      while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
      ts.matchPunct("]");
      return null;
    }
    const hi = parseInt(hiTok.value, 10);
    if (ts.matchPunct(":")) {
      const loTok = ts.next();
      if (loTok.kind !== "number") {
        diagnostics.push(
          makeDiag(
            loTok.line,
            loTok.column,
            Math.max(1, loTok.value.length),
            "INVALID_INDEX",
            `总线 "${name}" 的切片下界必须是数字（0-based）`,
            `Non-numeric slice bound on "${name}"`,
          ),
        );
        while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "]")) ts.next();
        ts.matchPunct("]");
        return null;
      }
      const lo = parseInt(loTok.value, 10);
      const closeTok = ts.peek();
      if (!ts.matchPunct("]")) {
        diagnostics.push(
          makeDiag(loTok.line, loTok.endColumn, 1, "MISSING_BRACKET", `切片 "${name}[${hi}:${lo}" 缺少 "]"`, `Missing ']'`),
        );
      } else {
        endCol = closeTok.endColumn;
      }
      if (width === undefined) return null;
      if (width === 1) {
        diagnostics.push(
          makeDiag(
            idTok.line,
            idTok.column,
            endCol - idTok.column,
            "INVALID_INDEX",
            `信号 "${name}" 是单比特，不能使用切片 [${hi}:${lo}]`,
            `Slice on 1-bit signal "${name}"`,
          ),
        );
        return null;
      }
      if (lo < 0 || hi < lo || hi >= width) {
        diagnostics.push(
          makeDiag(
            idTok.line,
            idTok.column,
            endCol - idTok.column,
            "INVALID_INDEX",
            `总线 "${name}"（位宽 ${width}，有效下标 0~${width - 1}）的切片 [${hi}:${lo}] 越界或非降序`,
            `Invalid slice ${name}[${hi}:${lo}]`,
          ),
        );
        return null;
      }
      const bits: string[] = [];
      for (let i = lo; i <= hi; i++) bits.push(`${name}[${i}]`);
      return { bits, raw: `${name}[${hi}:${lo}]`, line: idTok.line, column: idTok.column, endColumn: endCol };
    }

    const closeTok = ts.peek();
    if (!ts.matchPunct("]")) {
      diagnostics.push(
        makeDiag(hiTok.line, hiTok.endColumn, 1, "MISSING_BRACKET", `索引 "${name}[${hi}" 缺少 "]"`, `Missing ']'`),
      );
    } else {
      endCol = closeTok.endColumn;
    }
    if (width === undefined) return null;
    if (width === 1) {
      diagnostics.push(
        makeDiag(
          idTok.line,
          idTok.column,
          endCol - idTok.column,
          "INVALID_INDEX",
          `信号 "${name}" 是单比特，不能使用下标 [${hi}]`,
          `Index on 1-bit signal "${name}"`,
        ),
      );
      return null;
    }
    if (hi < 0 || hi >= width) {
      diagnostics.push(
        makeDiag(
          idTok.line,
          idTok.column,
          endCol - idTok.column,
          "INVALID_INDEX",
          `总线 "${name}"（位宽 ${width}）的下标 [${hi}] 越界（有效范围 0~${width - 1}）`,
          `Index out of bounds ${name}[${hi}]`,
        ),
      );
      return null;
    }
    return { bits: [`${name}[${hi}]`], raw: `${name}[${hi}]`, line: idTok.line, column: idTok.column, endColumn: endCol };
  }

  if (width === undefined) return null;
  return {
    bits: expandBusSignal(name, width),
    raw: name,
    line: idTok.line,
    column: idTok.column,
    endColumn: endCol,
  };
}

function parseExprOrLvalue(
  ts: TokenStream,
  role: "expr" | "lvalue",
  scopes: SignalScopes,
  diagnostics: Diagnostic[],
  allowTopLevelZeroExtend = false,
): ExprResult | null {
  const t = ts.peek();

  // Check forbidden unary operators like ~, &, |, ^, !, +, -
  if (t.kind === "op" && t.value !== "=") {
    diagnostics.push(
      makeDiag(
        t.line,
        t.column,
        t.value.length,
        "BEHAVIORAL_OP_FORBIDDEN",
        `本实验为结构级数字电路设计，禁止使用行为级运算符 "${t.value}"，请实例化 NAND/NOT/AND/OR/XOR/ADD 等元件搭建`,
        `Forbidden behavioral operator "${t.value}"`,
      ),
    );
    return null;
  }

  // Concatenation {a, b} or replication {N{a}}
  if (t.kind === "punct" && t.value === "{") {
    const openTok = ts.next();
    if (role === "expr" && ts.peek().kind === "number" && ts.peek(1).kind === "punct" && ts.peek(1).value === "{") {
      // Replication {N{expr}}
      const countTok = ts.next();
      const count = parseInt(countTok.value, 10);
      ts.matchPunct("{");
      if (count < 1 || count > 256) {
        diagnostics.push(
          makeDiag(
            countTok.line,
            countTok.column,
            countTok.value.length,
            "INVALID_REPLICATION",
            `复制拼接次数 ${count} 不合法（需在 1~256 之间）`,
            `Invalid replication count ${count}`,
          ),
        );
        return null;
      }
      const innerParts: ExprResult[] = [];
      while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "}")) {
        const part = parseExprOrLvalue(ts, "expr", scopes, diagnostics, false);
        if (part) innerParts.push(part);
        if (!ts.matchPunct(",")) break;
      }
      if (!ts.matchPunct("}")) {
        diagnostics.push(
          makeDiag(openTok.line, openTok.column, 1, "MISSING_BRACE", `复制拼接缺少内层 "}"`, `Missing inner '}'`),
        );
      }
      const closeTok = ts.peek();
      if (!ts.matchPunct("}")) {
        diagnostics.push(
          makeDiag(openTok.line, openTok.column, 1, "MISSING_BRACE", `复制拼接缺少外层 "}"`, `Missing outer '}'`),
        );
      }
      if (innerParts.length === 0) return null;
      const singleBits: string[] = [];
      for (let i = innerParts.length - 1; i >= 0; i--) {
        singleBits.push(...innerParts[i].bits);
      }
      const repeated: string[] = [];
      for (let r = 0; r < count; r++) repeated.push(...singleBits);
      return {
        bits: repeated,
        raw: `{${count}{${innerParts.map((p) => p.raw).join(", ")}}}`,
        line: openTok.line,
        column: openTok.column,
        endColumn: closeTok.endColumn,
      };
    }

    const parts: ExprResult[] = [];
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === "}")) {
      const part = parseExprOrLvalue(ts, role, scopes, diagnostics, false);
      if (part) parts.push(part);
      else break;
      if (!ts.matchPunct(",")) break;
    }
    const closeTok = ts.peek();
    if (!ts.matchPunct("}")) {
      diagnostics.push(
        makeDiag(openTok.line, openTok.column, 1, "MISSING_BRACE", `拼接表达式缺少右花括号 "}"`, `Missing '}'`),
      );
    }
    if (parts.length === 0) return null;
    // MSB -> LSB written left-to-right, convert to LSB-first
    const bits: string[] = [];
    for (let i = parts.length - 1; i >= 0; i--) {
      bits.push(...parts[i].bits);
    }
    return {
      bits,
      raw: `{${parts.map((p) => p.raw).join(", ")}}`,
      line: openTok.line,
      column: openTok.column,
      endColumn: closeTok.endColumn,
    };
  }

  // Sized literal
  if (role === "expr" && t.kind === "sized_literal") {
    ts.next();
    const bits = parseSizedLiteral(t.value, t.line, t.column, diagnostics);
    if (!bits) return null;
    return { bits, raw: t.value, line: t.line, column: t.column, endColumn: t.endColumn };
  }

  // Plain 0 or 1 literal
  if (role === "expr" && t.kind === "number") {
    ts.next();
    if (t.value !== "0" && t.value !== "1") {
      diagnostics.push(
        makeDiag(
          t.line,
          t.column,
          t.value.length,
          "INVALID_LITERAL",
          `无位宽常量只能为 0 或 1；多位常量请注明位宽（如 8'd${t.value} 或 16'h...）`,
          `Invalid unsized literal "${t.value}"`,
        ),
      );
      return null;
    }
    const result: ExprResult = {
      bits: [t.value],
      raw: t.value,
      line: t.line,
      column: t.column,
      endColumn: t.endColumn,
      isZeroLiteral: allowTopLevelZeroExtend && t.value === "0",
    };
    return result;
  }

  // Signal reference
  if (t.kind === "ident") {
    const ref = parseSignalRef(ts, role, scopes, diagnostics);
    if (!ref) return null;
    // Detect trailing binary behavioral operator right after operand
    const nextTok = ts.peek();
    if (role === "expr" && nextTok.kind === "op") {
      diagnostics.push(
        makeDiag(
          nextTok.line,
          nextTok.column,
          nextTok.value.length,
          "BEHAVIORAL_OP_FORBIDDEN",
          `本实验为结构级数字电路设计，禁止使用行为级运算符 "${nextTok.value}"，请实例化逻辑或算术元件搭建`,
          `Forbidden behavioral operator "${nextTok.value}"`,
        ),
      );
      return null;
    }
    return ref;
  }

  diagnostics.push(
    makeDiag(
      t.line,
      t.column,
      Math.max(1, t.value.length),
      "EXPECTED_EXPR",
      role === "expr"
        ? `此处需要有效的信号、常量（如 1'b0 / 8'b0）或拼接表达式，但遇到了 "${t.value || "文件结尾"}"`
        : `此处需要可赋值的输出端口或线网，但遇到了 "${t.value || "文件结尾"}"`,
      `Unexpected token "${t.value}"`,
    ),
  );
  return null;
}

function compareInterfaces(
  actualIn: SignalDecl[],
  actualOut: SignalDecl[],
  expectedIn: SignalDecl[],
  expectedOut: SignalDecl[],
): boolean {
  const sig = (list: SignalDecl[]) =>
    list
      .map((d) => `${d.name}[${d.width}]`)
      .sort()
      .join(",");
  return sig(actualIn) === sig(expectedIn) && sig(actualOut) === sig(expectedOut);
}

/**
 * 将结构级 Verilog (ET-HDL) 源码编译为可仿真的器件图与诊断列表。
 * 零 DOM / Node 依赖。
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

  if (!ts.matchIdent("module")) {
    const t = ts.peek();
    diagnostics.push(
      makeDiag(
        t.line,
        t.column,
        Math.max(1, t.value.length),
        "MISSING_MODULE",
        `设计必须以 "module 模块名 ( ... );" 开头`,
        "Missing module header",
      ),
    );
    return emptyCompiled(diagnostics);
  }

  const modNameTok = ts.next();
  const moduleName = modNameTok.kind === "ident" ? modNameTok.value : "";
  if (modNameTok.kind !== "ident") {
    diagnostics.push(
      makeDiag(
        modNameTok.line,
        modNameTok.column,
        Math.max(1, modNameTok.value.length),
        "INVALID_ID",
        `模块名 "${modNameTok.value}" 不合法，只能以字母或下划线开头`,
        `Invalid module name "${modNameTok.value}"`,
      ),
    );
  }

  if (!ts.matchPunct("(")) {
    const t = ts.peek();
    diagnostics.push(
      makeDiag(t.line, t.column, Math.max(1, t.value.length), "MISSING_PAREN", `模块名后缺少端口列表左括号 "("`, "Missing '('"),
    );
  }

  const inputDecls: SignalDecl[] = [];
  const outputDecls: SignalDecl[] = [];
  const wireDecls: SignalDecl[] = [];
  const inputWidths = new Map<string, number>();
  const outputWidths = new Map<string, number>();
  const wireWidths = new Map<string, number>();
  const seenIds = new Set<string>();

  // Parse port list inside (...)
  let curDir: "input" | "output" | null = null;
  let curWidth = 1;
  while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === ")")) {
    const t = ts.peek();
    if (t.kind === "punct" && t.value === ",") {
      ts.next();
      continue;
    }
    if (t.kind === "punct" && t.value === ";") {
      diagnostics.push(
        makeDiag(t.line, t.column, 1, "PORT_SYNTAX", `端口列表内部请使用逗号 "," 分隔，不要使用分号 ";"`, `Semicolon inside port list`),
      );
      ts.next();
      continue;
    }
    if (t.kind === "ident" && (t.value === "input" || t.value === "output")) {
      curDir = t.value;
      ts.next();
      // Reject "output reg ..."
      if (ts.peek().kind === "ident" && ts.peek().value === "reg") {
        const regTok = ts.next();
        diagnostics.push(
          makeDiag(
            regTok.line,
            regTok.column,
            regTok.value.length,
            "BEHAVIORAL_CONSTRUCT_FORBIDDEN",
            `本实验为结构级数字电路设计，禁止使用 "reg"，请使用 "wire" 与 DFF/REG 元件构建时序逻辑`,
            `Forbidden keyword "reg"`,
          ),
        );
      }
      // Reject "input wire ..." silently or allow gracefully
      if (ts.peek().kind === "ident" && ts.peek().value === "wire") {
        ts.next();
      }
      const w = parseWidthDecl(ts, diagnostics);
      curWidth = w ?? 1;
      continue;
    }
    if (t.kind === "ident") {
      const idTok = ts.next();
      if (!curDir) {
        diagnostics.push(
          makeDiag(
            idTok.line,
            idTok.column,
            idTok.value.length,
            "PORT_SYNTAX",
            `端口 "${idTok.value}" 缺少方向关键字（input 或 output）`,
            `Port "${idTok.value}" missing direction`,
          ),
        );
        continue;
      }
      if (BEHAVIORAL_KEYWORDS.has(idTok.value)) {
        diagnostics.push(
          makeDiag(
            idTok.line,
            idTok.column,
            idTok.value.length,
            "BEHAVIORAL_CONSTRUCT_FORBIDDEN",
            `本实验为结构级数字电路设计，禁止使用关键字 "${idTok.value}"`,
            `Forbidden keyword "${idTok.value}"`,
          ),
        );
        continue;
      }
      if (seenIds.has(idTok.value)) {
        diagnostics.push(
          makeDiag(
            idTok.line,
            idTok.column,
            idTok.value.length,
            "DUPLICATE_ID",
            `端口 "${idTok.value}" 被重复声明`,
            `Duplicate port "${idTok.value}"`,
          ),
        );
        continue;
      }
      seenIds.add(idTok.value);
      const decl: SignalDecl = { name: idTok.value, width: curWidth, line: idTok.line, column: idTok.column };
      if (curDir === "input") {
        inputDecls.push(decl);
        inputWidths.set(idTok.value, curWidth);
      } else {
        outputDecls.push(decl);
        outputWidths.set(idTok.value, curWidth);
      }
      continue;
    }
    diagnostics.push(
      makeDiag(t.line, t.column, Math.max(1, t.value.length), "PORT_SYNTAX", `端口列表中出现意外符号 "${t.value}"`, `Unexpected "${t.value}" in port list`),
    );
    ts.next();
  }

  if (!ts.matchPunct(")")) {
    const t = ts.peek();
    diagnostics.push(
      makeDiag(t.line, t.column, 1, "MISSING_PAREN", `端口列表缺少右括号 ")"`, `Missing ')'`),
    );
  }
  if (!ts.matchPunct(";")) {
    const t = ts.peek();
    diagnostics.push(
      makeDiag(t.line, t.column, Math.max(1, t.value.length), "MISSING_SEMICOLON", `模块头端口列表 ")" 后缺少分号 ";"`, `Missing ';' after module header`),
    );
  }

  // Validate interface against mission specification
  if (options.expectedIface) {
    const expected = parseModuleHeader(options.expectedIface);
    const nameMismatch =
      expected.moduleName && moduleName && expected.moduleName.toUpperCase() !== moduleName.toUpperCase();
    const ioMismatch = !compareInterfaces(inputDecls, outputDecls, expected.inputs, expected.outputs);
    if (nameMismatch || ioMismatch) {
      diagnostics.push(
        makeDiag(
          modNameTok.line,
          modNameTok.column,
          Math.max(1, moduleName.length || 6),
          "IFACE_MISMATCH",
          nameMismatch
            ? `模块名 "${moduleName}" 与规格要求的 "${expected.moduleName}" 不一致`
            : `模块端口名称或位宽与规格说明书不一致，请检查 input / output 定义`,
          `Interface mismatch against specification`,
        ),
      );
    }
  }

  const scopes: SignalScopes = {
    inputs: inputWidths,
    outputs: outputWidths,
    wires: wireWidths,
  };

  interface RawDriver {
    src: string; // '0' | '1' | inputPin | inst.outPin | wireBit
    dst: string; // outputPin | inst.inPin | wireBit
    raw: string;
    line: number;
    column: number;
    endColumn: number;
  }

  const rawDrivers: RawDriver[] = [];
  const driverByDst = new Map<string, RawDriver>();
  const wireReadLocs = new Map<string, { line: number; column: number; endColumn: number; raw: string }>();
  const parts: PartDecl[] = [];
  const devices = new Map<string, Device>();
  const deviceWidths = new Map<string, { inputs: Map<string, number>; outputs: Map<string, number> }>();
  const allowedDevices = getAllowedDeviceSet(options);

  const recordDriver = (drv: RawDriver) => {
    const prev = driverByDst.get(drv.dst);
    if (prev) {
      diagnostics.push(
        makeDiag(
          drv.line,
          drv.column,
          Math.max(1, drv.endColumn - drv.column),
          "MULTI_DRIVER",
          `信号 "${drv.dst}" 存在多个驱动源（此前已在第 ${prev.line} 行被驱动）`,
          `Multiple drivers on "${drv.dst}"`,
        ),
      );
      return;
    }
    driverByDst.set(drv.dst, drv);
    rawDrivers.push(drv);
  };

  const isWireBit = (bit: string): boolean => {
    if (bit === "0" || bit === "1") return false;
    const base = bit.split("[")[0];
    return wireWidths.has(base);
  };

  const recordRead = (bit: string, line: number, column: number, endColumn: number, raw: string) => {
    if (isWireBit(bit) && !wireReadLocs.has(bit)) {
      wireReadLocs.set(bit, { line, column, endColumn, raw });
    }
  };

  // Parse module body
  let foundEndmodule = false;
  while (ts.peek().kind !== "eof") {
    const t = ts.peek();
    if (t.kind === "ident" && t.value === "endmodule") {
      foundEndmodule = true;
      ts.next();
      break;
    }

    if (t.kind !== "ident") {
      diagnostics.push(
        makeDiag(
          t.line,
          t.column,
          Math.max(1, t.value.length),
          "UNEXPECTED_TOKEN",
          `模块体内出现无法解析的符号 "${t.value}"`,
          `Unexpected token "${t.value}"`,
        ),
      );
      ts.syncToSemiOrEnd();
      continue;
    }

    // Forbidden behavioral constructs
    if (BEHAVIORAL_KEYWORDS.has(t.value)) {
      diagnostics.push(
        makeDiag(
          t.line,
          t.column,
          t.value.length,
          "BEHAVIORAL_CONSTRUCT_FORBIDDEN",
          `本实验为结构级数字电路设计，禁止使用 "${t.value}"；请使用 wire 与 DFF/REG/MUX 等元件搭建`,
          `Forbidden keyword "${t.value}"`,
        ),
      );
      ts.syncToSemiOrEnd();
      continue;
    }

    // Wire declaration: wire [hi:0] w1, w2;
    if (t.value === "wire") {
      ts.next();
      const w = parseWidthDecl(ts, diagnostics);
      const width = w ?? 1;
      let count = 0;
      while (ts.peek().kind !== "eof") {
        const idTok = ts.peek();
        if (idTok.kind !== "ident") {
          diagnostics.push(
            makeDiag(
              idTok.line,
              idTok.column,
              Math.max(1, idTok.value.length),
              "INVALID_ID",
              `wire 声明中期望线网名称，但遇到了 "${idTok.value}"`,
              `Expected wire name`,
            ),
          );
          break;
        }
        ts.next();
        count++;
        if (seenIds.has(idTok.value)) {
          diagnostics.push(
            makeDiag(
              idTok.line,
              idTok.column,
              idTok.value.length,
              "DUPLICATE_ID",
              `标识符 "${idTok.value}" 被重复声明`,
              `Duplicate id "${idTok.value}"`,
            ),
          );
        } else {
          seenIds.add(idTok.value);
          wireDecls.push({ name: idTok.value, width, line: idTok.line, column: idTok.column });
          wireWidths.set(idTok.value, width);
        }
        if (ts.matchPunct(",")) continue;
        if (ts.matchPunct(";")) break;
        const badTok = ts.peek();
        diagnostics.push(
          makeDiag(
            badTok.line,
            badTok.column,
            Math.max(1, badTok.value.length),
            "MISSING_SEMICOLON",
            `wire 声明缺少分号 ";" 或逗号 ","`,
            `Missing ';' after wire declaration`,
          ),
        );
        ts.syncToSemiOrEnd();
        break;
      }
      if (count === 0) ts.syncToSemiOrEnd();
      continue;
    }

    // Continuous assignment: assign lhs = expr;
    if (t.value === "assign") {
      const assignTok = ts.next();
      const lhs = parseExprOrLvalue(ts, "lvalue", scopes, diagnostics, false);
      if (!lhs) {
        ts.syncToSemiOrEnd();
        continue;
      }
      const eqTok = ts.peek();
      if (!(eqTok.kind === "op" && eqTok.value === "=")) {
        diagnostics.push(
          makeDiag(
            eqTok.line,
            eqTok.column,
            Math.max(1, eqTok.value.length),
            "EXPECTED_ASSIGN_EQ",
            `assign 语句左侧 "${lhs.raw}" 后缺少 "="`,
            `Expected '=' in assign`,
          ),
        );
        ts.syncToSemiOrEnd();
        continue;
      }
      ts.next();
      const rhs = parseExprOrLvalue(ts, "expr", scopes, diagnostics, true);
      if (!rhs) {
        ts.syncToSemiOrEnd();
        continue;
      }
      if (!ts.matchPunct(";")) {
        const errTok = ts.peek();
        diagnostics.push(
          makeDiag(
            errTok.line,
            errTok.column,
            Math.max(1, errTok.value.length),
            "MISSING_SEMICOLON",
            `assign 语句结尾缺少分号 ";"`,
            `Missing ';' after assign`,
          ),
        );
        ts.syncToSemiOrEnd();
      }

      let rhsBits = rhs.bits;
      if (rhs.isZeroLiteral && lhs.bits.length > 1) {
        rhsBits = new Array<string>(lhs.bits.length).fill("0");
      }
      if (lhs.bits.length !== rhsBits.length) {
        diagnostics.push(
          makeDiag(
            assignTok.line,
            assignTok.column,
            Math.max(1, rhs.endColumn - assignTok.column),
            "BUS_WIDTH_MISMATCH",
            `assign 位宽不匹配：左端 "${lhs.raw}" 为 ${lhs.bits.length} 位，右端 "${rhs.raw}" 为 ${rhsBits.length} 位`,
            `Width mismatch in assign (${lhs.bits.length} vs ${rhsBits.length})`,
          ),
        );
        continue;
      }
      for (let i = 0; i < lhs.bits.length; i++) {
        recordRead(rhsBits[i], rhs.line, rhs.column, rhs.endColumn, rhs.raw);
        recordDriver({
          src: rhsBits[i],
          dst: lhs.bits[i],
          raw: `${rhs.raw} -> ${lhs.raw}`,
          line: assignTok.line,
          column: assignTok.column,
          endColumn: rhs.endColumn,
        });
      }
      continue;
    }

    // Disallow input/output re-declarations inside module body
    if (t.value === "input" || t.value === "output") {
      diagnostics.push(
        makeDiag(
          t.line,
          t.column,
          t.value.length,
          "PORT_IN_BODY",
          `请将 "${t.value}" 端口声明写在模块头 module NAME ( ... ); 的括号内部`,
          `Port declaration inside module body`,
        ),
      );
      ts.syncToSemiOrEnd();
      continue;
    }

    // Module instantiation: TYPE inst_name ( .port(expr), ... );
    const typeTok = ts.next();
    const rawType = typeTok.value;
    const canonType = rawType.toUpperCase();
    const instTok = ts.peek();
    if (instTok.kind !== "ident") {
      diagnostics.push(
        makeDiag(
          typeTok.line,
          typeTok.column,
          typeTok.value.length,
          "PART_SYNTAX",
          `无法解析语句 "${rawType}"：元件实例化格式应为「元件类型 实例名(.端口(信号));」，例如 NAND u1(.a(a), .b(b), .y(y));`,
          `Invalid statement or instantiation "${rawType}"`,
        ),
      );
      ts.syncToSemiOrEnd();
      continue;
    }
    ts.next();
    const instId = instTok.value;

    if (!ts.matchPunct("(")) {
      const badTok = ts.peek();
      diagnostics.push(
        makeDiag(
          badTok.line,
          badTok.column,
          Math.max(1, badTok.value.length),
          "PART_SYNTAX",
          `元件实例 "${instId}" 后缺少端口连接左括号 "("`,
          `Missing '(' in instantiation "${instId}"`,
        ),
      );
      ts.syncToSemiOrEnd();
      continue;
    }

    let instValid = true;
    if (seenIds.has(instId)) {
      diagnostics.push(
        makeDiag(
          instTok.line,
          instTok.column,
          instId.length,
          "DUPLICATE_ID",
          `实例名或标识符 "${instId}" 被重复声明`,
          `Duplicate id "${instId}"`,
        ),
      );
      instValid = false;
    } else if (!allowedDevices.has(canonType)) {
      const known = isBuiltinDeviceType(canonType) || canonType === "CTRL_UNIT";
      diagnostics.push(
        makeDiag(
          typeTok.line,
          typeTok.column,
          rawType.length,
          known ? "LOCKED_PART_TYPE" : "UNKNOWN_PART_TYPE",
          known
            ? `元件类型 "${canonType}" 尚未解锁，请先完成对应前置实验`
            : `未知的元件类型 "${rawType}"，请检查拼写`,
          `Unknown or locked device type "${rawType}"`,
        ),
      );
      instValid = false;
    } else if (parts.length >= MAX_PART_COUNT) {
      diagnostics.push(
        makeDiag(
          typeTok.line,
          typeTok.column,
          rawType.length,
          "TOO_MANY_PARTS",
          `元件数量超过上限（最多 ${MAX_PART_COUNT} 个）`,
          "Too many parts",
        ),
      );
      instValid = false;
    }

    let dev: Device | null = null;
    let dw: { inputs: Map<string, number>; outputs: Map<string, number> } | null = null;
    if (instValid) {
      dev = instantiateDevice(instId, canonType, options, depth, diagnostics, typeTok.line, typeTok.column);
      if (!dev) {
        diagnostics.push(
          makeDiag(
            typeTok.line,
            typeTok.column,
            rawType.length,
            "UNKNOWN_PART_TYPE",
            `无法创建元件类型 "${canonType}"`,
            `Failed to create device "${canonType}"`,
          ),
        );
        instValid = false;
      } else {
        seenIds.add(instId);
        parts.push({ id: instId, type: canonType, line: instTok.line, column: instTok.column, typeColumn: typeTok.column });
        devices.set(instId, dev);
        dw = getDeviceBusWidths(dev);
        deviceWidths.set(instId, dw);
      }
    }

    // Parse named port connections: .port(expr)
    const connectedPorts = new Set<string>();
    while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === ")")) {
      const dotTok = ts.peek();
      if (!ts.matchPunct(".")) {
        diagnostics.push(
          makeDiag(
            dotTok.line,
            dotTok.column,
            Math.max(1, dotTok.value.length),
            "PORT_CONN_SYNTAX",
            `端口连接必须使用具名格式 ".端口名(信号)"，例如 .a(in_a)`,
            `Expected named port connection`,
          ),
        );
        while (
          ts.peek().kind !== "eof" &&
          !(ts.peek().kind === "punct" && (ts.peek().value === "," || ts.peek().value === ")"))
        ) {
          ts.next();
        }
        ts.matchPunct(",");
        continue;
      }

      const pTok = ts.next();
      if (pTok.kind !== "ident") {
        diagnostics.push(
          makeDiag(pTok.line, pTok.column, Math.max(1, pTok.value.length), "PORT_CONN_SYNTAX", `点号 "." 后缺少端口名称`, `Missing port name after '.'`),
        );
        continue;
      }
      const portName = pTok.value;
      if (!ts.matchPunct("(")) {
        diagnostics.push(
          makeDiag(pTok.line, pTok.endColumn, 1, "MISSING_PAREN", `端口 ".${portName}" 后缺少左括号 "("`, `Missing '(' after port name`),
        );
        continue;
      }

      const inWidth = dw?.inputs.get(portName);
      const outWidth = dw?.outputs.get(portName);

      if (connectedPorts.has(portName)) {
        diagnostics.push(
          makeDiag(
            pTok.line,
            pTok.column,
            portName.length,
            "DUPLICATE_PORT_CONN",
            `实例 "${instId}" 的端口 ".${portName}" 被重复连接`,
            `Duplicate port connection ".${portName}"`,
          ),
        );
      }
      connectedPorts.add(portName);

      // Empty connection: .port()
      if (ts.matchPunct(")")) {
        if (inWidth !== undefined && dw) {
          // 未连接的输入端保持默认低电平 0
        }
        if (ts.matchPunct(",")) continue;
        break;
      }

      if (dw && inWidth === undefined && outWidth === undefined) {
        diagnostics.push(
          makeDiag(
            pTok.line,
            pTok.column,
            portName.length,
            "UNKNOWN_PIN",
            `元件 "${canonType}" 不存在端口 "${portName}"`,
            `Unknown port "${portName}" on "${canonType}"`,
          ),
        );
        while (ts.peek().kind !== "eof" && !(ts.peek().kind === "punct" && ts.peek().value === ")")) ts.next();
        ts.matchPunct(")");
        if (!ts.matchPunct(",")) break;
        continue;
      }

      if (dw && inWidth !== undefined) {
        const expr = parseExprOrLvalue(ts, "expr", scopes, diagnostics, true);
        if (!ts.matchPunct(")")) {
          const bad = ts.peek();
          diagnostics.push(
            makeDiag(
              bad.line,
              bad.column,
              Math.max(1, bad.value.length),
              "MISSING_PAREN",
              `端口 ".${portName}(...)" 缺少右括号 ")"`,
              `Missing ')' in port connection`,
            ),
          );
          while (
            ts.peek().kind !== "eof" &&
            !(ts.peek().kind === "punct" && (ts.peek().value === "," || ts.peek().value === ")"))
          ) {
            ts.next();
          }
        }
        if (expr) {
          let srcBits = expr.bits;
          if (expr.isZeroLiteral && inWidth > 1) {
            srcBits = new Array<string>(inWidth).fill("0");
          }
          if (srcBits.length !== inWidth) {
            diagnostics.push(
              makeDiag(
                pTok.line,
                pTok.column,
                Math.max(1, expr.endColumn - pTok.column),
                "BUS_WIDTH_MISMATCH",
                `端口 "${instId}.${portName}" 位宽为 ${inWidth}，但连接表达式 "${expr.raw}" 位宽为 ${srcBits.length}`,
                `Width mismatch on port "${instId}.${portName}"`,
              ),
            );
          } else {
            for (let i = 0; i < inWidth; i++) {
              const dstPin = inWidth === 1 ? `${instId}.${portName}` : `${instId}.${portName}[${i}]`;
              recordRead(srcBits[i], expr.line, expr.column, expr.endColumn, expr.raw);
              recordDriver({
                src: srcBits[i],
                dst: dstPin,
                raw: `${expr.raw} -> ${dstPin}`,
                line: pTok.line,
                column: pTok.column,
                endColumn: expr.endColumn,
              });
            }
          }
        }
      } else if (dw && outWidth !== undefined) {
        const lval = parseExprOrLvalue(ts, "lvalue", scopes, diagnostics, false);
        if (!ts.matchPunct(")")) {
          const bad = ts.peek();
          diagnostics.push(
            makeDiag(
              bad.line,
              bad.column,
              Math.max(1, bad.value.length),
              "MISSING_PAREN",
              `端口 ".${portName}(...)" 缺少右括号 ")"`,
              `Missing ')' in port connection`,
            ),
          );
          while (
            ts.peek().kind !== "eof" &&
            !(ts.peek().kind === "punct" && (ts.peek().value === "," || ts.peek().value === ")"))
          ) {
            ts.next();
          }
        }
        if (lval) {
          if (lval.bits.length !== outWidth) {
            diagnostics.push(
              makeDiag(
                pTok.line,
                pTok.column,
                Math.max(1, lval.endColumn - pTok.column),
                "BUS_WIDTH_MISMATCH",
                `输出端口 "${instId}.${portName}" 位宽为 ${outWidth}，但连接目标 "${lval.raw}" 位宽为 ${lval.bits.length}`,
                `Width mismatch on output port "${instId}.${portName}"`,
              ),
            );
          } else {
            for (let i = 0; i < outWidth; i++) {
              const srcPin = outWidth === 1 ? `${instId}.${portName}` : `${instId}.${portName}[${i}]`;
              recordDriver({
                src: srcPin,
                dst: lval.bits[i],
                raw: `${srcPin} -> ${lval.bits[i]}`,
                line: pTok.line,
                column: pTok.column,
                endColumn: lval.endColumn,
              });
            }
          }
        }
      } else {
        // 元件类型本身无效，跳过括号内内容
        let parenDepth = 1;
        while (ts.peek().kind !== "eof" && parenDepth > 0) {
          const tk = ts.next();
          if (tk.kind === "punct" && tk.value === "(") parenDepth++;
          else if (tk.kind === "punct" && tk.value === ")") parenDepth--;
        }
      }

      if (ts.matchPunct(",")) continue;
      break;
    }

    if (!ts.matchPunct(")")) {
      const bad = ts.peek();
      diagnostics.push(
        makeDiag(
          bad.line,
          bad.column,
          Math.max(1, bad.value.length),
          "MISSING_PAREN",
          `元件实例 "${instId}" 缺少右括号 ")"`,
          `Missing ')' after instantiation`,
        ),
      );
    }
    if (!ts.matchPunct(";")) {
      const bad = ts.peek();
      diagnostics.push(
        makeDiag(
          bad.line,
          bad.column,
          Math.max(1, bad.value.length),
          "MISSING_SEMICOLON",
          `元件实例 "${instId}" 结尾缺少分号 ";"`,
          `Missing ';' after instantiation`,
        ),
      );
      ts.syncToSemiOrEnd();
    }
  }

  if (!foundEndmodule) {
    const eof = ts.peek();
    diagnostics.push(
      makeDiag(eof.line, Math.max(1, eof.column), 1, "MISSING_ENDMODULE", `模块 "${moduleName}" 缺少结尾关键字 "endmodule"`, `Missing endmodule`),
    );
  }

  // Collapse wire chains to physical sources with cycle and undriven-wire checks
  const resolvedCache = new Map<string, string | null>();
  const visiting = new Set<string>();
  const reportedUndriven = new Set<string>();
  const reportedWireCycle = new Set<string>();

  const resolveSource = (sig: string): string | null => {
    if (!isWireBit(sig)) return sig;
    if (resolvedCache.has(sig)) return resolvedCache.get(sig)!;
    if (visiting.has(sig)) {
      if (!reportedWireCycle.has(sig)) {
        reportedWireCycle.add(sig);
        const loc = driverByDst.get(sig) ?? wireReadLocs.get(sig);
        diagnostics.push(
          makeDiag(
            loc?.line ?? 1,
            loc?.column ?? 1,
            Math.max(1, (loc?.endColumn ?? 2) - (loc?.column ?? 1)),
            "COMBINATIONAL_CYCLE",
            `线网 "${sig}" 存在循环驱动环路`,
            `Wire cycle involving "${sig}"`,
          ),
        );
      }
      resolvedCache.set(sig, null);
      return null;
    }
    const drv = driverByDst.get(sig);
    if (!drv) {
      if (!reportedUndriven.has(sig)) {
        reportedUndriven.add(sig);
        const loc = wireReadLocs.get(sig);
        diagnostics.push(
          makeDiag(
            loc?.line ?? 1,
            loc?.column ?? 1,
            Math.max(1, (loc?.endColumn ?? 2) - (loc?.column ?? 1)),
            "UNDRIVEN_WIRE",
            `线网 "${sig}" 被使用，但没有任何驱动源连接给它`,
            `Undriven wire "${sig}"`,
          ),
        );
      }
      resolvedCache.set(sig, null);
      return null;
    }
    visiting.add(sig);
    const resolved = resolveSource(drv.src);
    visiting.delete(sig);
    resolvedCache.set(sig, resolved);
    return resolved;
  };

  // Build final flattened physical wires (module outputs and device inputs only)
  const wires: WireDecl[] = [];
  for (const drv of rawDrivers) {
    if (isWireBit(drv.dst)) continue;
    const physSrc = resolveSource(drv.src);
    if (physSrc === null) continue;
    wires.push({
      startRaw: drv.src,
      endRaw: drv.dst,
      start: physSrc,
      end: drv.dst,
      line: drv.line,
      column: drv.column,
      endColumn: drv.endColumn,
    });
  }

  // Also check any wire read that wasn't part of a physical target chain
  for (const [wireBit] of wireReadLocs.entries()) {
    resolveSource(wireBit);
  }

  // Topological sort & combinational cycle detection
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
        1,
        Math.max(1, firstNode?.type.length ?? 4),
        "COMBINATIONAL_CYCLE",
        `电路存在非法组合环路（涉及元件：${cycleNodes.slice(0, 6).join(", ")}），组合逻辑之间不能形成循环依赖`,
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
      wireDecls,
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
 * 仅解析结构级 Verilog 设计并返回包含中文行号诊断的 ParsedDesign。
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

  const toDecls = (map: Map<string, unknown>): SignalDecl[] => {
    const widths = new Map<string, number>();
    for (const key of map.keys()) {
      const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\[([0-9]+)\]$/.exec(key);
      if (m) widths.set(m[1], Math.max(widths.get(m[1]) ?? 0, parseInt(m[2], 10) + 1));
      else widths.set(key, 1);
    }
    return Array.from(widths.entries()).map(([name, width]) => ({ name, width, line: 1, column: 1 }));
  };

  if (dev) {
    return {
      type: upper,
      titleZh: mission?.titleZh ?? upper,
      inputs: toDecls(dev.inputs),
      outputs: toDecls(dev.outputs),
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
      nandCount: nands[upper] ?? mission.referenceNand ?? 0,
      isSequential: false,
      kind: mission.kind,
    };
  }
  return null;
}
