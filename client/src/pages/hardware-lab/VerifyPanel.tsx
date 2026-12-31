import { useMemo, useState } from "react";
import { Alert, Button, Empty, Radio, Space, Table, Tag, Tooltip } from "@arco-design/web-react";
import {
  IconCheckCircleFill,
  IconCloseCircleFill,
  IconDown,
  IconExclamationCircleFill,
  IconUp,
} from "@arco-design/web-react/icon";
import type { Diagnostic, TestRowResult, VerifyResult } from "hardware-core";

interface VerifyPanelProps {
  result: VerifyResult | null;
  verifying: boolean;
  sourceLabel: "local" | "server" | null;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onJumpToDiagnostic: (d: Diagnostic) => void;
}

export default function VerifyPanel({
  result,
  verifying,
  sourceLabel,
  collapsed = false,
  onToggleCollapse,
  onJumpToDiagnostic,
}: VerifyPanelProps) {
  const [filterMode, setFilterMode] = useState<"all" | "failed">("all");
  const [outputView, setOutputView] = useState<"compare" | "actual" | "expected">("compare");

  const filteredRows = useMemo<TestRowResult[]>(() => {
    if (!result) return [];
    if (filterMode === "failed") return result.testResults.filter((r) => !r.passed);
    return result.testResults;
  }, [result, filterMode]);

  // 折叠态紧凑底栏
  if (collapsed) {
    return (
      <div
        className="hw-verify-collapsed-bar"
        role="button"
        tabIndex={0}
        onClick={onToggleCollapse}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleCollapse?.();
          }
        }}
      >
        <div className="hw-verify-collapsed-left">
          {verifying ? (
            <span>正在执行仿真测试...</span>
          ) : !result ? (
            <span>仿真验证 · 按 Ctrl+Enter 运行</span>
          ) : (
            <>
              {result.passed ? (
                <Tag size="small" color="green" icon={<IconCheckCircleFill />}>
                  通过
                </Tag>
              ) : result.compiled ? (
                <Tag size="small" color="red" icon={<IconCloseCircleFill />}>
                  未通过
                </Tag>
              ) : (
                <Tag size="small" color="orange" icon={<IconExclamationCircleFill />}>
                  编译错误
                </Tag>
              )}
              {result.compiled && (
                <span>
                  {result.passedTests} / {result.totalTests} 通过
                </span>
              )}
            </>
          )}
        </div>
        <Button
          type="text"
          size="mini"
          icon={<IconUp />}
          style={{ color: "var(--color-text-3)" }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse?.();
          }}
        >
          展开
        </Button>
      </div>
    );
  }

  if (verifying) {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 12px",
            background: "var(--color-bg-2)",
            borderBottom: "1px solid var(--color-border-2)",
          }}
        >
          <span style={{ fontSize: 12.5, color: "var(--color-text-2)" }}>仿真验证</span>
          {onToggleCollapse && (
            <Button
              type="text"
              size="mini"
              icon={<IconDown />}
              onClick={onToggleCollapse}
              style={{ color: "var(--color-text-3)" }}
            />
          )}
        </div>
        <div style={{ padding: 20, textAlign: "center", color: "var(--color-text-3)" }}>
          正在执行电路解析与逻辑仿真...
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
        {onToggleCollapse && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "6px 12px",
              background: "var(--color-bg-2)",
              borderBottom: "1px solid var(--color-border-2)",
            }}
          >
            <span style={{ fontSize: 12.5, color: "var(--color-text-2)" }}>仿真验证</span>
            <Button
              type="text"
              size="mini"
              icon={<IconDown />}
              onClick={onToggleCollapse}
              style={{ color: "var(--color-text-3)" }}
            />
          </div>
        )}
        <div style={{ padding: 20 }}>
          <Empty description="点击「运行仿真」或按 Ctrl+Enter 运行测试" />
        </div>
      </div>
    );
  }

  const columns = [
    {
      title: "#",
      dataIndex: "index",
      width: 60,
      fixed: "left" as const,
    },
    {
      title: "状态",
      dataIndex: "passed",
      width: 86,
      render: (ok: boolean) =>
        ok ? (
          <Tag size="small" color="green">
            通过
          </Tag>
        ) : (
          <Tag size="small" color="red">
            未通过
          </Tag>
        ),
    },
    ...result.inputSignals.map((sig) => ({
      title: sig.width > 1 ? `${sig.name}[${sig.width - 1}:0]` : sig.name,
      key: `in_${sig.name}`,
      render: (_: unknown, row: TestRowResult) => {
        const g = row.inputGroups.find((x) => x.name === sig.name);
        return <span style={{ fontFamily: "monospace", fontSize: 12 }}>{g?.value ?? "-"}</span>;
      },
    })),
    ...result.outputSignals.map((sig) => ({
      title: sig.width > 1 ? `输出 ${sig.name}[${sig.width - 1}:0]` : `输出 ${sig.name}`,
      key: `out_${sig.name}`,
      render: (_: unknown, row: TestRowResult) => {
        const act = row.actualGroups.find((x) => x.name === sig.name)?.value ?? "-";
        const exp = row.expectedGroups.find((x) => x.name === sig.name)?.value ?? "-";
        const mismatch =
          exp !== "-" &&
          act.split("").some((ch, i) => exp[i] !== "-" && ch !== exp[i]);

        if (outputView === "actual") {
          return (
            <span
              style={{
                fontFamily: "monospace",
                fontSize: 12,
                color: mismatch ? "#f53f3f" : "inherit",
                fontWeight: mismatch ? 700 : 400,
              }}
            >
              {act}
            </span>
          );
        }
        if (outputView === "expected") {
          return <span style={{ fontFamily: "monospace", fontSize: 12 }}>{exp}</span>;
        }
        return (
          <span style={{ fontFamily: "monospace", fontSize: 12 }}>
            <span style={{ color: mismatch ? "#f53f3f" : "var(--hw-success)", fontWeight: mismatch ? 700 : 400 }}>
              {act}
            </span>
            {exp !== "-" && (
              <span style={{ color: "var(--color-text-3)" }}> / 期望 {exp}</span>
            )}
          </span>
        );
      },
    })),
  ];

  const nandNode =
    result.nandCount !== null ? (
      result.referenceNand !== null ? (
        <Tooltip content={`参考规模约 ${result.referenceNand} NAND`}>
          <span className="hw-verify-nand-muted">规模：{result.nandCount} NAND</span>
        </Tooltip>
      ) : (
        <span className="hw-verify-nand-muted">规模：{result.nandCount} NAND</span>
      )
    ) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
      {/* Summary bar */}
      <div
        className="hw-verify-header"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "7px 12px",
          background: "var(--color-bg-2)",
          borderBottom: "1px solid var(--color-border-2)",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <Space size={10} wrap>
          {result.passed ? (
            <Tag color="green" icon={<IconCheckCircleFill />}>
              验证通过
            </Tag>
          ) : result.compiled ? (
            <Tag color="red" icon={<IconCloseCircleFill />}>
              仿真未通过
            </Tag>
          ) : (
            <Tag color="orange" icon={<IconExclamationCircleFill />}>
              编译诊断错误
            </Tag>
          )}
          {sourceLabel && (
            <Tag size="small" color={sourceLabel === "server" ? "green" : "gray"}>
              {sourceLabel === "server" ? "平台提交" : "本地仿真"}
            </Tag>
          )}
          {result.compiled && (
            <span style={{ fontSize: 12, color: "var(--color-text-2)" }}>
              {result.passedTests} / {result.totalTests} 通过
            </span>
          )}
          {nandNode}
        </Space>

        <Space size={8} wrap>
          {result.compiled && result.testResults.length > 0 && (
            <>
              <Radio.Group
                type="button"
                size="mini"
                value={filterMode}
                onChange={(v) => setFilterMode(v)}
              >
                <Radio value="all">全部 ({result.testResults.length})</Radio>
                <Radio value="failed">仅失败 ({result.failedTests})</Radio>
              </Radio.Group>
              <Radio.Group
                type="button"
                size="mini"
                value={outputView}
                onChange={(v) => setOutputView(v)}
              >
                <Radio value="compare">对比</Radio>
                <Radio value="actual">实际</Radio>
                <Radio value="expected">期望</Radio>
              </Radio.Group>
            </>
          )}
          {onToggleCollapse && (
            <Tooltip content="收起验证面板">
              <Button
                type="text"
                size="mini"
                icon={<IconDown />}
                onClick={onToggleCollapse}
                style={{ color: "var(--color-text-3)" }}
              />
            </Tooltip>
          )}
        </Space>
      </div>

      {/* Diagnostics or test table */}
      <div style={{ flex: 1, overflowY: "auto", padding: "8px 12px" }}>
        {result.diagnostics.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            {result.diagnostics.map((d, idx) => (
              <div
                key={idx}
                onClick={() => onJumpToDiagnostic(d)}
                style={{
                  padding: "6px 10px",
                  marginBottom: 6,
                  borderRadius: 6,
                  cursor: "pointer",
                  fontSize: 12.5,
                  background: d.severity === "error" ? "rgba(245, 63, 63, 0.08)" : "rgba(255, 125, 0, 0.08)",
                  border: `1px solid ${d.severity === "error" ? "rgba(245, 63, 63, 0.3)" : "rgba(255, 125, 0, 0.3)"}`,
                  color: "var(--color-text-1)",
                }}
              >
                <Tag size="small" color={d.severity === "error" ? "red" : "orange"} style={{ marginRight: 8 }}>
                  第 {d.line} 行
                </Tag>
                {d.messageZh.replace(/^第\s*\d+\s*行：/, "")}
              </div>
            ))}
          </div>
        )}

        {result.truncated && (
          <Alert
            type="info"
            style={{ marginBottom: 8 }}
            content={`测试用例共 ${result.totalTests} 条，已显示前序样本及全部失败用例。`}
          />
        )}

        {result.compiled && (
          <Table
            rowKey="index"
            size="small"
            columns={columns}
            data={filteredRows}
            scroll={{ x: true }}
            pagination={{ pageSize: 50, size: "small", simple: false }}
            noDataElement={<Empty description={filterMode === "failed" ? "全部测试用例均已通过" : "暂无测试数据"} />}
          />
        )}
      </div>
    </div>
  );
}
