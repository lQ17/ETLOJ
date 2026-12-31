import { Fragment, useMemo } from "react";
import PinDiagram from "./PinDiagram";

interface SpecSection {
  heading: string;
  body: string;
}

interface ParsedTruthTable {
  inputHeaders: string[];
  outputHeaders: string[];
  hasNoteCol: boolean;
  rows: Array<
    | { kind: "note"; text: string }
    | { kind: "data"; inputs: string[]; outputs: string[]; note?: string }
  >;
}

/** 去除顶部重复标题（title + === 下划线），按「标题：\n---」切分为结构化小节 */
function parseSpecText(raw: string): SpecSection[] {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  let startIdx = 0;

  // 跳过开头空行
  while (startIdx < lines.length && lines[startIdx].trim() === "") startIdx++;
  // 跳过开头重复的标题 + === 分隔线
  if (
    startIdx + 1 < lines.length &&
    /^={3,}$/.test(lines[startIdx + 1].trim())
  ) {
    startIdx += 2;
  }

  const sections: SpecSection[] = [];
  let currentHeading = "";
  let currentLines: string[] = [];

  const flush = () => {
    while (currentLines.length > 0 && currentLines[0].trim() === "") {
      currentLines.shift();
    }
    while (
      currentLines.length > 0 &&
      currentLines[currentLines.length - 1].trim() === ""
    ) {
      currentLines.pop();
    }
    const body = currentLines.join("\n");
    if (currentHeading || body.trim()) {
      sections.push({ heading: currentHeading, body });
    }
    currentLines = [];
  };

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    const nextLine = lines[i + 1];
    if (
      line.trim().endsWith("：") &&
      nextLine !== undefined &&
      /^-{3,}$/.test(nextLine.trim())
    ) {
      flush();
      currentHeading = line.trim().slice(0, -1).trim();
      i++; // 跳过 ---- 行
    } else {
      currentLines.push(line);
    }
  }
  flush();

  return sections.filter((s) => s.heading !== "接口规范");
}

/** 尝试将包含 `|` 和 `||` 的真值表/输入输出示例解析为结构化表格 */
function parseTruthTable(body: string): ParsedTruthTable | null {
  const rawLines = body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^-{3,}$/.test(l));

  const headerIdx = rawLines.findIndex(
    (l) => !l.startsWith("//") && l.includes("||"),
  );
  if (headerIdx === -1) return null;

  const splitIO = (line: string) => {
    const doubleIdx = line.indexOf("||");
    if (doubleIdx === -1) return null;
    const left = line.slice(0, doubleIdx);
    const rightFull = line.slice(doubleIdx + 2);
    const commentIdx = rightFull.indexOf("//");
    const right =
      commentIdx >= 0 ? rightFull.slice(0, commentIdx) : rightFull;
    const note =
      commentIdx >= 0 ? rightFull.slice(commentIdx + 2).trim() : undefined;
    return {
      inputs: left
        .split("|")
        .map((c) => c.trim())
        .filter((c) => c.length > 0),
      outputs: right
        .split("|")
        .map((c) => c.trim())
        .filter((c) => c.length > 0),
      note,
    };
  };

  const headerParts = splitIO(rawLines[headerIdx]);
  if (
    !headerParts ||
    headerParts.inputs.length === 0 ||
    headerParts.outputs.length === 0
  ) {
    return null;
  }

  const rows: ParsedTruthTable["rows"] = [];
  let hasNoteCol = false;

  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const line = rawLines[i];
    if (line.startsWith("//")) {
      rows.push({ kind: "note", text: line.replace(/^\/\/\s*/, "") });
      continue;
    }
    const parsed = splitIO(line);
    if (!parsed) return null;
    if (
      parsed.inputs.length !== headerParts.inputs.length ||
      parsed.outputs.length !== headerParts.outputs.length
    ) {
      return null;
    }
    if (parsed.note) hasNoteCol = true;
    rows.push({
      kind: "data",
      inputs: parsed.inputs,
      outputs: parsed.outputs,
      note: parsed.note,
    });
  }

  if (rows.length === 0) return null;
  return {
    inputHeaders: headerParts.inputs,
    outputHeaders: headerParts.outputs,
    hasNoteCol,
    rows,
  };
}

/** 渲染包含行内反引号代码的文字 */
function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

/** 检测连续的 ASCII 位字段示意图块（如 DECODER 的 bit: ... 图） */
function isBitDiagramLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return (
    /^bit:\s+/.test(trimmed) ||
    /^instr\[[^\]]+\]:\s+/.test(trimmed) ||
    /^\\__\/|^[|\\/\-\s]+$/.test(trimmed) ||
    (/--+\/$/.test(trimmed) && trimmed.includes("instr["))
  );
}

/** 结构化渲染正文小节（支持段落、无序/有序列表与内嵌位字段图） */
function renderProseBody(body: string) {
  const lines = body.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let keyCounter = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // ASCII 位字段图块
    if (isBitDiagramLine(line)) {
      const diagLines: string[] = [];
      while (
        i < lines.length &&
        (isBitDiagramLine(lines[i]) ||
          (diagLines.length > 0 && lines[i].trim().includes("--/")))
      ) {
        diagLines.push(lines[i]);
        i++;
      }
      blocks.push(
        <pre key={`diag-${keyCounter++}`} className="hw-spec-diagram">
          {diagLines.join("\n")}
        </pre>,
      );
      continue;
    }

    // 无序列表（含缩进子项）
    if (/^\s*-\s+/.test(line)) {
      const items: Array<{ text: string; nested: boolean }> = [];
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
        const cur = lines[i];
        items.push({
          text: cur.replace(/^\s*-\s+/, ""),
          nested: /^\s{2,}-/.test(cur),
        });
        i++;
      }
      blocks.push(
        <ul key={`ul-${keyCounter++}`}>
          {items.map((item, idx) => (
            <li
              key={idx}
              style={
                item.nested
                  ? { marginLeft: 16, listStyleType: "circle" }
                  : undefined
              }
            >
              {renderInlineCode(item.text)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // 有序列表
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${keyCounter++}`}>
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineCode(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // 普通段落
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^\s*-\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !isBitDiagramLine(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={`p-${keyCounter++}`}>
        {renderInlineCode(paraLines.join(" "))}
      </p>,
    );
  }

  return <div className="hw-spec-prose">{blocks}</div>;
}

function renderIfaceCard(iface: string) {
  const lines = iface.split("\n");
  return (
    <div className="hw-spec-iface">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        const m = /^(\s*)(module|input|output)\b(.*)$/.exec(line);
        if (!m) {
          return (
            <div key={idx} className="hw-spec-iface-val">
              {line}
            </div>
          );
        }
        return (
          <div key={idx} className="hw-spec-iface-line" style={{ whiteSpace: "pre" }}>
            <span>{m[1]}</span>
            <span className="hw-spec-iface-key">{m[2]}</span>
            <span className="hw-spec-iface-val">{m[3]}</span>
          </div>
        );
      })}
    </div>
  );
}

interface SpecContentProps {
  iface?: string;
  specificationZh?: string;
}

export default function SpecContent({
  iface,
  specificationZh,
}: SpecContentProps) {
  const sections = useMemo(
    () => (specificationZh ? parseSpecText(specificationZh) : []),
    [specificationZh],
  );

  return (
    <>
      {iface && (
        <>
          {renderIfaceCard(iface)}
          <PinDiagram iface={iface} />
        </>
      )}

      {sections.length === 0 ? (
        <div className="hw-spec-prose">
          <p>{specificationZh || "暂无规格说明"}</p>
        </div>
      ) : (
        sections.map((section, idx) => {
          const isDiagram = section.heading.includes("示意图");
          const isTable =
            section.heading.includes("真值表") ||
            section.heading.includes("示例");
          const parsedTable = isTable ? parseTruthTable(section.body) : null;

          return (
            <div key={idx} className="hw-spec-section">
              {section.heading && (
                <h3 className="hw-spec-section-heading">{section.heading}</h3>
              )}
              {isDiagram ? (
                <pre className="hw-spec-diagram">{section.body}</pre>
              ) : parsedTable ? (
                <div className="hw-spec-table-wrap">
                  <table className="hw-spec-table">
                    <thead>
                      <tr>
                        {parsedTable.inputHeaders.map((h, hIdx) => (
                          <th key={`in-${hIdx}`}>{h}</th>
                        ))}
                        {parsedTable.outputHeaders.map((h, hIdx) => (
                          <th
                            key={`out-${hIdx}`}
                            className={`is-out-col${hIdx === 0 ? " is-io-divider" : ""}`}
                          >
                            {h}
                          </th>
                        ))}
                        {parsedTable.hasNoteCol && (
                          <th className="is-note-col">说明</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {parsedTable.rows.map((row, rIdx) => {
                        if (row.kind === "note") {
                          const totalCols =
                            parsedTable.inputHeaders.length +
                            parsedTable.outputHeaders.length +
                            (parsedTable.hasNoteCol ? 1 : 0);
                          return (
                            <tr key={`n-${rIdx}`} className="hw-spec-table-note">
                              <td colSpan={totalCols}>{row.text}</td>
                            </tr>
                          );
                        }
                        return (
                          <tr key={`d-${rIdx}`}>
                            {row.inputs.map((cell, cIdx) => (
                              <td key={`ic-${cIdx}`}>{cell}</td>
                            ))}
                            {row.outputs.map((cell, cIdx) => (
                              <td
                                key={`oc-${cIdx}`}
                                className={`is-out-col${cIdx === 0 ? " is-io-divider" : ""}`}
                              >
                                {cell}
                              </td>
                            ))}
                            {parsedTable.hasNoteCol && (
                              <td className="is-note-col">{row.note ?? ""}</td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : isTable ? (
                <pre className="hw-spec-diagram">{section.body}</pre>
              ) : (
                renderProseBody(section.body)
              )}
            </div>
          );
        })
      )}
    </>
  );
}
