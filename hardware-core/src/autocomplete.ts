import { getDevicePinSpec, parseModuleHeader } from "./parser.js";
import type { CompletionContext, CompletionItem, SignalDecl } from "./types.js";

function stripComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/.*$/gm, (m) => " ".repeat(m.length))
    .replace(/#.*$/gm, (m) => " ".repeat(m.length));
}

function fmtDecl(d: SignalDecl): string {
  return d.width > 1 ? `${d.name}[${d.width - 1}:0]` : d.name;
}

function extractDeclaredInstances(
  cleanSource: string,
  knownTypes: Set<string>,
): Map<string, string> {
  const instances = new Map<string, string>();
  const stmts = cleanSource.split(/[;\r\n]+/);
  for (const raw of stmts) {
    const s = raw.trim();
    if (!s || s.includes("->") || s.includes(":")) continue;
    const m = /^([a-zA-Z_][a-zA-Z0-9_]*)\s+(.+)$/.exec(s);
    if (!m) continue;
    const canonType = m[1].toUpperCase();
    if (!knownTypes.has(canonType)) continue;
    for (const seg of m[2].split(",")) {
      const id = seg.trim();
      if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id)) {
        instances.set(id, canonType);
      }
    }
  }
  return instances;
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
      detail: `第 ${i} 位（共 ${width} 位，最右为 0）`,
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
      detail: `降序切片（共 ${hi - lo + 1} 位）`,
      sortText: String(hi - lo).padStart(4, "0"),
    });
  }
  return out;
}

/**
 * 纯函数 C++ 风格连线语法代码补全引擎。
 */
export function getCompletions(
  code: string,
  cursorOffset: number,
  context: CompletionContext = {},
): CompletionItem[] {
  const safeOffset = Math.max(0, Math.min(cursorOffset, code.length));
  const lastNl = code.slice(0, safeOffset).lastIndexOf("\n");
  const rawLineBefore = code.slice(lastNl + 1, safeOffset);

  if (rawLineBefore.includes("//") || rawLineBefore.includes("#")) return [];

  const cleanFull = stripComments(code);
  const beforeClean = cleanFull.slice(0, safeOffset);
  const lineBefore = beforeClean.slice(beforeClean.lastIndexOf("\n") + 1);
  // 截取当前语句（最后一个 ';' 之后的内容）
  const lastSemi = lineBefore.lastIndexOf(";");
  const stmtBefore = lastSemi >= 0 ? lineBefore.slice(lastSemi + 1) : lineBefore;

  const unlockedTypes = context.unlockedDeviceTypes ?? ["NAND"];
  const knownTypes = new Set<string>(unlockedTypes.map((t) => t.toUpperCase()));

  const header = context.missionIface
    ? parseModuleHeader(context.missionIface)
    : parseModuleHeader(cleanFull);

  const lookupDevicePins = (typeName: string) => {
    const upper = typeName.toUpperCase();
    if (context.devicePins?.[upper]) return context.devicePins[upper];
    const spec = getDevicePinSpec(upper, { allowAllDevices: true });
    return spec ? { inputs: spec.inputs, outputs: spec.outputs } : null;
  };

  const instances = extractDeclaredInstances(cleanFull, knownTypes);

  const lookupSignalWidth = (sigOrInstPin: string): number => {
    const dotIdx = sigOrInstPin.indexOf(".");
    if (dotIdx > 0) {
      const inst = sigOrInstPin.slice(0, dotIdx);
      const pin = sigOrInstPin.slice(dotIdx + 1);
      const devType = instances.get(inst);
      if (devType) {
        const pins = lookupDevicePins(devType);
        if (pins) {
          const found = [...pins.inputs, ...pins.outputs].find((p) => p.name === pin);
          if (found) return found.width;
        }
      }
      return 0;
    }
    return (
      [...header.inputs, ...header.outputs].find((s) => s.name === sigOrInstPin)?.width ?? 0
    );
  };

  const tokenMatch = /([a-zA-Z0-9_.\[:]+)$/.exec(stmtBefore);
  const token = tokenMatch ? tokenMatch[1] : "";
  const hasClosingBracket = code[safeOffset] === "]";

  // 1. 降序切片终点建议：sig[hi: 或 inst.pin[hi:
  const sliceOpen = /^([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)\[(\d+):(\d*)$/.exec(token);
  if (sliceOpen) {
    const [, base, hiStr, loPrefix] = sliceOpen;
    const hi = parseInt(hiStr, 10);
    const width = lookupSignalWidth(base);
    if (width > 1 && hi >= 1 && hi < width) {
      return expandSliceSuggestions(base, hi, width, loPrefix, hasClosingBracket);
    }
  }

  // 2. 0-based 总线索引建议：sig[ 或 inst.pin[
  const busOpen = /^([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)\[(\d*)$/.exec(token);
  if (busOpen) {
    const [, base, idxPrefix] = busOpen;
    const width = lookupSignalWidth(base);
    if (width > 1) {
      return expandBusIndexSuggestions(base, width, idxPrefix, hasClosingBracket);
    }
  }

  const afterArrow = stmtBefore.includes("->");

  // 3. 引脚补全：inst. （箭头左侧提示输出脚，箭头右侧提示输入脚）
  const memberOpen = /^([a-zA-Z_][a-zA-Z0-9_]*)\.([a-zA-Z0-9_]*)$/.exec(token);
  if (memberOpen) {
    const [, instName, pinPrefix] = memberOpen;
    const devType = instances.get(instName);
    if (devType) {
      const pins = lookupDevicePins(devType);
      if (pins) {
        const list = afterArrow ? pins.inputs : pins.outputs;
        const dirLabel = afterArrow ? "输入脚" : "输出脚";
        const items: CompletionItem[] = list.map((p, idx) => ({
          label: p.name,
          insertText: p.name,
          kind: "pin",
          detail: `${devType} ${dirLabel} ${p.width > 1 ? `[${p.width - 1}:0]` : "(1 位)"}`,
          sortText: String(idx).padStart(3, "0"),
        }));
        return filterAndRank(items, pinPrefix);
      }
    }
    return [];
  }

  // 4. 箭头右侧（终点）：提示输出端口与已声明芯片实例
  if (afterArrow) {
    const items: CompletionItem[] = [
      ...header.outputs.map((s) => ({
        label: fmtDecl(s),
        insertText: s.name,
        kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
        detail: "输出端口",
        sortText: `0_${s.name}`,
      })),
      ...Array.from(instances.entries()).map(([instName, devType]) => ({
        label: instName,
        insertText: `${instName}.`,
        filterText: instName,
        kind: "device" as const,
        detail: `${devType} 实例（选输入脚）`,
        sortText: `1_${instName}`,
      })),
    ];
    return filterAndRank(items, token);
  }

  // 5. 箭头左侧 / 行首：提示输入端口、已声明实例、可声明的元件类型、builtin 与常量
  const items: CompletionItem[] = [
    ...header.inputs.map((s) => ({
      label: fmtDecl(s),
      insertText: s.name,
      kind: (s.width > 1 ? "bus" : "pin") as "bus" | "pin",
      detail: "输入端口",
      sortText: `0_${s.name}`,
    })),
    ...Array.from(instances.entries()).map(([instName, devType]) => ({
      label: instName,
      insertText: `${instName}.`,
      filterText: instName,
      kind: "pin" as const,
      detail: `${devType} 实例（选输出脚）`,
      sortText: `1_${instName}`,
    })),
    ...unlockedTypes.map((type) => ({
      label: type,
      insertText: `${type} `,
      filterText: type,
      kind: "device" as const,
      detail: `声明芯片：${type} 实例名;`,
      sortText: `2_${type}`,
    })),
    { label: "sext", insertText: "sext(", kind: "keyword", detail: "符号扩展 sext(信号, 位宽)", sortText: "3_sext" },
    { label: "repeat", insertText: "repeat(", kind: "keyword", detail: "重复拼接 repeat(信号, 次数)", sortText: "3_repeat" },
    { label: "0", insertText: "0", kind: "constant", detail: "低电平 / 全 0", sortText: "4_0" },
    { label: "1", insertText: "1", kind: "constant", detail: "高电平", sortText: "4_1" },
  ];
  return filterAndRank(items, token);
}
