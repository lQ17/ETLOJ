import { useMemo } from "react";
import { parseModuleHeader, type SignalDecl } from "hardware-core";

function fmtPin(sig: SignalDecl): string {
  return sig.width > 1 ? `${sig.name}[${sig.width - 1}:0]` : sig.name;
}

interface PinDiagramProps {
  iface: string;
  moduleName?: string;
}

/**
 * 基于模块接口定义自动渲染矢量 SVG 芯片引脚框图（替代 ASCII 字符画）。
 */
export default function PinDiagram({ iface, moduleName: fallbackName }: PinDiagramProps) {
  const parsed = useMemo(() => parseModuleHeader(iface), [iface]);

  const moduleName = parsed.moduleName || fallbackName || "";
  const { inputs, outputs } = parsed;
  if (inputs.length === 0 && outputs.length === 0) return null;

  const rows = Math.max(inputs.length, outputs.length, 1);
  const rowHeight = 24;
  const padY = 20;
  const boxHeight = Math.max(64, rows * rowHeight + padY * 2);

  const maxInChars = Math.max(4, ...inputs.map((s) => fmtPin(s).length));
  const maxOutChars = Math.max(4, ...outputs.map((s) => fmtPin(s).length));
  const sideLabelW = Math.max(maxInChars, maxOutChars) * 7.2 + 12;
  const wireLen = 28;
  const boxWidth = Math.max(118, (moduleName.length || 6) * 10 + 36);

  const totalWidth = Math.ceil(sideLabelW * 2 + wireLen * 2 + boxWidth + 16);
  const totalHeight = boxHeight + 16;

  const boxX = 8 + sideLabelW + wireLen;
  const boxY = 8;

  const getPinY = (idx: number, count: number) => {
    if (count === 1) return boxY + boxHeight / 2;
    const span = boxHeight - padY * 2;
    return boxY + padY + (idx * span) / (count - 1);
  };

  return (
    <div
      style={{
        margin: "10px 0 14px",
        padding: "12px 14px",
        borderRadius: 8,
        background: "var(--color-surface-soft, #f8f9fa)",
        border: "1px solid var(--color-border-2)",
        overflowX: "auto",
        display: "flex",
        justifyContent: "center",
      }}
    >
      <svg
        width={totalWidth}
        height={totalHeight}
        viewBox={`0 0 ${totalWidth} ${totalHeight}`}
        role="img"
        aria-label={`${moduleName || "模块"} 引脚框图`}
        style={{ maxWidth: "100%", height: "auto", display: "block" }}
      >
        {/* Chip body */}
        <rect
          x={boxX}
          y={boxY}
          width={boxWidth}
          height={boxHeight}
          rx={10}
          fill="var(--color-bg-1)"
          stroke="var(--hw-brand-text)"
          strokeWidth={1.75}
        />
        <text
          x={boxX + boxWidth / 2}
          y={boxY + boxHeight / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--color-text-1)"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
          fontSize={13.5}
          fontWeight={700}
        >
          {moduleName || "MODULE"}
        </text>

        {/* Input pins */}
        {inputs.map((sig, i) => {
          const y = getPinY(i, inputs.length);
          const isBus = sig.width > 1;
          return (
            <g key={`in-${sig.name}`}>
              <line
                x1={boxX - wireLen}
                y1={y}
                x2={boxX}
                y2={y}
                stroke={isBus ? "var(--hw-brand-text)" : "var(--color-text-3)"}
                strokeWidth={isBus ? 2.4 : 1.4}
              />
              {isBus && (
                <line
                  x1={boxX - wireLen / 2 - 3}
                  y1={y + 4}
                  x2={boxX - wireLen / 2 + 3}
                  y2={y - 4}
                  stroke="var(--hw-brand-text)"
                  strokeWidth={1.3}
                />
              )}
              <circle cx={boxX} cy={y} r={2.5} fill="var(--hw-brand-text)" />
              <text
                x={boxX - wireLen - 6}
                y={y}
                textAnchor="end"
                dominantBaseline="central"
                fill="var(--color-text-2)"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize={11.5}
              >
                {fmtPin(sig)}
              </text>
            </g>
          );
        })}

        {/* Output pins */}
        {outputs.map((sig, i) => {
          const y = getPinY(i, outputs.length);
          const isBus = sig.width > 1;
          const xStart = boxX + boxWidth;
          return (
            <g key={`out-${sig.name}`}>
              <line
                x1={xStart}
                y1={y}
                x2={xStart + wireLen}
                y2={y}
                stroke={isBus ? "var(--hw-brand-text)" : "var(--color-text-3)"}
                strokeWidth={isBus ? 2.4 : 1.4}
              />
              {isBus && (
                <line
                  x1={xStart + wireLen / 2 - 3}
                  y1={y + 4}
                  x2={xStart + wireLen / 2 + 3}
                  y2={y - 4}
                  stroke="var(--hw-brand-text)"
                  strokeWidth={1.3}
                />
              )}
              <circle cx={xStart} cy={y} r={2.5} fill="var(--hw-success)" />
              <text
                x={xStart + wireLen + 6}
                y={y}
                textAnchor="start"
                dominantBaseline="central"
                fill="var(--hw-brand-text)"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                fontSize={11.5}
                fontWeight={600}
              >
                {fmtPin(sig)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
