import type { Diagnostic } from "./types.js";

function stripCommentsLine(line: string): string {
  const idx = line.indexOf("//");
  return idx >= 0 ? line.slice(0, idx) : line;
}

export function makeDiag(
  line: number,
  column: number,
  length: number,
  code: string,
  messageZh: string,
  rawMessage: string,
  severity: "error" | "warning" = "error",
): Diagnostic {
  const safeLine = Math.max(1, line);
  const safeCol = Math.max(1, column);
  const safeLen = Math.max(1, length);
  return {
    line: safeLine,
    column: safeCol,
    endLine: safeLine,
    endColumn: safeCol + safeLen,
    code,
    messageZh: `第 ${safeLine} 行：${messageZh}`,
    rawMessage,
    severity,
  };
}

export function findIdentifierPos(
  source: string,
  identifier: string,
  fromLine = 1,
): { line: number; column: number } {
  const lines = source.split(/\r?\n/);
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![A-Za-z0-9_])${escaped}(?![A-Za-z0-9_])`);
  for (let i = Math.max(0, fromLine - 1); i < lines.length; i++) {
    const clean = stripCommentsLine(lines[i]);
    const m = re.exec(clean);
    if (m) return { line: i + 1, column: m.index + 1 };
  }
  return { line: Math.max(1, fromLine), column: 1 };
}

export function formatSignalWidth(name: string, width: number): string {
  return width > 1 ? `${name}[${width - 1}:0]` : name;
}
