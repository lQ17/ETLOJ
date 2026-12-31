import { getDevicePinSpec, parseModuleHeader } from "./parser.js";
import type { CompletionContext, CompletionItem, SignalDecl } from "./types.js";

function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/.*$/gm, (m) => " ".repeat(m.length));
}

function fmtDecl(d: SignalDecl): string {
  return d.width > 1 ? `${d.name}[${d.width - 1}:0]` : d.name;
}

function parseWireDeclsFromSource(source: string): SignalDecl[] {
  const clean = stripComments(source);
  const out: SignalDecl[] = [];
  const re = /\bwire\s+(?:\[(\d+)\s*:\s*0\]\s*)?([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean)) !== null) {
    const width = m[1] ? parseInt(m[1], 10) + 1 : 1;
    for (const seg of m[2].split(",")) {
      const name = seg.trim();
      if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
        out.push({ name, width, line: 1, column: 1 });
      }
    }
  }
  return out;
}

function filterAndRank(items: CompletionItem[], prefix: string): CompletionItem[] {
  const lower = prefix.toLowerCase();
  let filtered: CompletionItem[];
  if (!lower) {
    filtered = items;
  } else {
    const prefixMatches = items.filter(
      (item) =>
        item.label.toLowerCase().startsWith(lower) ||
        item.insertText.toLowerCase().startsWith(lower),
    );
    filtered =
      prefixMatches.length > 0
        ? prefixMatches
        : items.filter(
            (item) =>
              item.label.toLowerCase().includes(lower) ||
              item.insertText.toLowerCase().includes(lower),
          );
  }
  const seen = new Set<string>();
  const deduped: CompletionItem[] = [];
  for (const item of filtered) {
    const key = `${item.kind}:${item.insertText}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  deduped.sort((a, b) => {
    if (a.sortText === b.sortText) return 0;
    if (a.sortText === undefined) return 1;
    if (b.sortText === undefined) return -1;
    return a.sortText.localeCompare(b.sortText);
  });
  return deduped;
}

function expandBusIndexSuggestions(
  base: string,
  width: number,
  idxPrefix: string,
  hasClosingBracket: boolean,
): CompletionItem[] {
  const out: CompletionItem[] = [];
  for (let i = width - 1; i >= 0; i--) {
    const s = String(i);
    if (idxPrefix && !s.startsWith(idxPrefix)) continue;
    out.push({
      label: `${base}[${i}]`,
      insertText: hasClosingBracket ? s : `${s}]`,
      filterText: s,
      kind: "bus",
      detail: `第 ${i} 位（0-based，共 ${width} 位）`,
      sortText: String(width - i).padStart(4, "0"),
    });
  }
  return out;
}

function expandSliceSuggestions(
  base: string,
  hi: number,
  width: number,
  loPrefix: string,
  hasClosingBracket: boolean,
): CompletionItem[] {
  const out: CompletionItem[] = [];
  for (let lo = hi - 1; lo >= 0; lo--) {
    if (hi >= width) continue;
    const s = String(lo);
    if (loPrefix && !s.startsWith(loPrefix)) continue;
    out.push({
      label: `${base}[${hi}:${lo}]`,
      insertText: hasClosingBracket ? s : `${s}]`,
      filterText: s,
      kind: "bus",
      detail: `降序切片（位宽 ${hi - lo + 1}）`,
      sortText: String(hi - lo).padStart(4, "0"),
    });
  }
  return out;
}

/**
 * 查找光标是否位于某个模块实例化 `TYPE inst ( ... )` 的端口连接括号内。
 */
function findEnclosingInstantiation(beforeClean: string): {
  type: string;
  instName: string;
  bodyText: string;
  insidePortArg: boolean;
  connectedPorts: Set<string>;
} | null {
  // 向上回溯寻找未闭合的 '('
  let depth = 0;
  let openIdx = -1;
  for (let i = beforeClean.length - 1; i >= 0; i--) {
    const ch = beforeClean[i];
    if (ch === ")") depth++;
    else if (ch === "(") {
      if (depth === 0) {
        openIdx = i;
        break;
      }
      depth--;
    } else if (ch === ";" && depth === 0) {
      return null;
    }
  }
  if (openIdx < 0) return null;

  const prefix = beforeClean.slice(0, openIdx).trimEnd();
  // 如果当前 '(' 属于 `.portName(`，再向外层寻找真正的实例化 '('
  const portArgMatch = /\.([a-zA-Z_][a-zA-Z0-9_]*)$/.exec(prefix);
  if (portArgMatch) {
    const outer = findEnclosingInstantiation(beforeClean.slice(0, openIdx - portArgMatch[0].length));
    if (outer) {
      return { ...outer, insidePortArg: true };
    }
    return null;
  }

  const instMatch = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s+([a-zA-Z_][a-zA-Z0-9_]*)$/.exec(prefix);
  if (!instMatch) return null;
  const rawType = instMatch[1];
  const instName = instMatch[2];
  if (rawType === "module" || rawType === "wire" || rawType === "assign") return null;

  const bodyText = beforeClean.slice(openIdx + 1);
  const connectedPorts = new Set<string>();
  const portRe = /\.([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g;
  let pm: RegExpExecArray | null;
  while ((pm = portRe.exec(bodyText)) !== null) {
    connectedPorts.add(pm[1]);
  }
  return {
    type: rawType.toUpperCase(),
    instName,
    bodyText,
    insidePortArg: false,
    connectedPorts,
  };
}

/**
 * 纯函数 ET-HDL（结构级 Verilog）代码补全引擎。
 */
export function getCompletions(
  code: string,
  cursorOffset: number,
  context: CompletionContext = {},
): CompletionItem[] {
  const safeOffset = Math.max(0, Math.min(cursorOffset, code.length));
  const cleanFull = stripComments(code);
  const beforeClean = cleanFull.slice(0, safeOffset);

  // 忽略单行注释内部
  const lastNl = code.slice(0, safeOffset).lastIndexOf("\n");
  if (code.slice(lastNl + 1, safeOffset).includes("//")) return [];

  const unlockedTypes = context.unlockedDeviceTypes ?? ["NAND"];
  const header = parseModuleHeader(cleanFull);
  const wires = parseWireDeclsFromSource(cleanFull);

  const lookupDevicePins = (typeName: string) => {
    const upper = typeName.toUpperCase();
    if (context.devicePins?.[upper]) return context.devicePins[upper];
    const spec = getDevicePinSpec(upper, { allowAllDevices: true });
    return spec ? { inputs: spec.inputs, outputs: spec.outputs } : null;
  };

  const allSignals = [...header.inputs, ...header.outputs, ...wires];
  const lookupSignalWidth = (name: string): number =>
    allSignals.find((s) => s.name === name)?.width ?? 0;

  const lineBefore = beforeClean.slice(beforeClean.lastIndexOf("\n") + 1);
  const tokenMatch = /([a-zA-Z0-9_.\[:]+)$/.exec(lineBefore);
  const token = tokenMatch ? tokenMatch[1] : "";
  const hasClosingBracket = code[safeOffset] === "]";

  // 1. 降序切片终点建议：sig[hi:
  const sliceOpen = /^([a-zA-Z_][a-zA-Z0-9_]*)\[(\d+):(\d*)$/.exec(token);
  if (sliceOpen) {
    const [, base, hiStr, loPrefix] = sliceOpen;
    const hi = parseInt(hiStr, 10);
    const width = lookupSignalWidth(base);
    if (width > 1 && hi >= 1 && hi < width) {
      return expandSliceSuggestions(base, hi, width, loPrefix, hasClosingBracket);
    }
  }

  // 2. 0-based 总线索引建议：sig[
  const busOpen = /^([a-zA-Z_][a-zA-Z0-9_]*)\[(\d*)$/.exec(token);
  if (busOpen) {
    const [, base, idxPrefix] = busOpen;
    const width = lookupSignalWidth(base);
    if (width > 1) {
      return expandBusIndexSuggestions(base, width, idxPrefix, hasClosingBracket);
    }
  }

  // 3. 元件实例化括号内：.端口名 建议 or 端口参数信号建议
  const instCtx = findEnclosingInstantiation(beforeClean);
  if (instCtx) {
    if (!instCtx.insidePortArg) {
      if (token.startsWith(".") || lineBefore.trimEnd().endsWith("(") || lineBefore.trimEnd().endsWith(",")) {
        const pins = lookupDevicePins(instCtx.type);
        if (pins) {
          const prefix = token.startsWith(".") ? token.slice(1) : "";
          const items: CompletionItem[] = [];
          let idx = 0;
          for (const p of pins.inputs) {
            if (instCtx.connectedPorts.has(p.name)) continue;
            items.push({
              label: `.${p.name}`,
              insertText: token.startsWith(".") ? `${p.name}()` : `.${p.name}()`,
              filterText: p.name,
              kind: "pin",
              detail: `input ${p.width > 1 ? `[${p.width - 1}:0]` : "(1-bit)"}`,
              sortText: `0_${String(idx++).padStart(3, "0")}`,
            });
          }
          for (const p of pins.outputs) {
            if (instCtx.connectedPorts.has(p.name)) continue;
            items.push({
              label: `.${p.name}`,
              insertText: token.startsWith(".") ? `${p.name}()` : `.${p.name}()`,
              filterText: p.name,
              kind: "pin",
              detail: `output ${p.width > 1 ? `[${p.width - 1}:0]` : "(1-bit)"}`,
              sortText: `1_${String(idx++).padStart(3, "0")}`,
            });
          }
          return filterAndRank(items, prefix);
        }
      }
      return [];
    }

    // 在 .port( 内部提示模块端口、wire 和常用字面量
    const items: CompletionItem[] = [
      ...header.inputs.map((s) => ({
        label: fmtDecl(s),
        insertText: s.name,
        kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
        detail: "输入端口",
        sortText: `0_${s.name}`,
      })),
      ...wires.map((s) => ({
        label: fmtDecl(s),
        insertText: s.name,
        kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
        detail: "内部线网 wire",
        sortText: `1_${s.name}`,
      })),
      ...header.outputs.map((s) => ({
        label: fmtDecl(s),
        insertText: s.name,
        kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
        detail: "输出端口（仅用于元件输出端）",
        sortText: `2_${s.name}`,
      })),
      { label: "1'b0", insertText: "1'b0", kind: "constant", detail: "1 位低电平", sortText: "3_0" },
      { label: "1'b1", insertText: "1'b1", kind: "constant", detail: "1 位高电平", sortText: "3_1" },
    ];
    return filterAndRank(items, token);
  }

  // 4. assign 语句内部
  const lastSemi = beforeClean.lastIndexOf(";");
  const stmtBefore = beforeClean.slice(lastSemi + 1);
  if (/^\s*assign\b/.test(stmtBefore)) {
    const eqIdx = stmtBefore.indexOf("=");
    if (eqIdx < 0) {
      // assign 左侧：output 与 wire
      const items: CompletionItem[] = [
        ...header.outputs.map((s) => ({
          label: fmtDecl(s),
          insertText: s.name,
          kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
          detail: "输出端口",
          sortText: `0_${s.name}`,
        })),
        ...wires.map((s) => ({
          label: fmtDecl(s),
          insertText: s.name,
          kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
          detail: "内部线网 wire",
          sortText: `1_${s.name}`,
        })),
      ];
      return filterAndRank(items, token);
    }
    // assign 右侧：input、wire 与常量
    const items: CompletionItem[] = [
      ...header.inputs.map((s) => ({
        label: fmtDecl(s),
        insertText: s.name,
        kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
        detail: "输入端口",
        sortText: `0_${s.name}`,
      })),
      ...wires.map((s) => ({
        label: fmtDecl(s),
        insertText: s.name,
        kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
        detail: "内部线网 wire",
        sortText: `1_${s.name}`,
      })),
      { label: "1'b0", insertText: "1'b0", kind: "constant", detail: "1 位低电平", sortText: "2_0" },
      { label: "1'b1", insertText: "1'b1", kind: "constant", detail: "1 位高电平", sortText: "2_1" },
    ];
    return filterAndRank(items, token);
  }

  // 5. 模块体内行首 / 语句起始：提示关键字与已解锁元件
  const items: CompletionItem[] = [
    { label: "wire", insertText: "wire ", kind: "keyword", detail: "声明内部连线", sortText: "0_0" },
    { label: "assign", insertText: "assign ", kind: "keyword", detail: "连续连线赋值", sortText: "0_1" },
    { label: "endmodule", insertText: "endmodule", kind: "keyword", detail: "结束模块定义", sortText: "0_2" },
    ...unlockedTypes.map((t, idx) => {
      const pins = lookupDevicePins(t);
      const detail = pins
        ? `(${pins.inputs.map(fmtDecl).join(", ")}) → (${pins.outputs.map(fmtDecl).join(", ")})`
        : "已解锁元件";
      return {
        label: t,
        insertText: t,
        kind: "device" as const,
        detail,
        sortText: `1_${String(idx).padStart(3, "0")}`,
      };
    }),
  ];
  return filterAndRank(items, token);
}
