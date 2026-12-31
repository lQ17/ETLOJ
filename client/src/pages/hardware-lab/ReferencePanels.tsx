import { useMemo, useState } from "react";
import { Button, Empty, Input, Message, Tag, Tooltip } from "@arco-design/web-react";
import {
  IconCopy,
  IconDown,
  IconLeft,
  IconLock,
  IconRight,
  IconSearch,
} from "@arco-design/web-react/icon";
import {
  CATEGORY_LABELS_ZH,
  DOCS,
  getDevicePinSpec,
  getMissionByKey,
  MISSIONS,
  type DevicePinSpec,
  type DocDef,
  type ProgressionSnapshot,
} from "hardware-core";
import SpecContent from "./SpecContent";

interface DocsBrowserProps {
  progression: ProgressionSnapshot;
  selectedDoc: DocDef | null;
  onSelectDoc: (doc: DocDef | null) => void;
}

export function DocsBrowser({ progression, selectedDoc, onSelectDoc }: DocsBrowserProps) {
  if (selectedDoc) {
    return (
      <div style={{ padding: "16px 20px", height: "100%", overflowY: "auto" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 14,
            borderBottom: "1px solid var(--color-border-2)",
            paddingBottom: 8,
            gap: 8,
          }}
        >
          <span style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text-1)" }}>
            {selectedDoc.titleZh}
          </span>
          <a
            style={{ fontSize: 12, cursor: "pointer", color: "var(--hw-brand-text)", flexShrink: 0 }}
            onClick={() => onSelectDoc(null)}
          >
            返回目录
          </a>
        </div>
        <pre className="hw-doc-body">{selectedDoc.contentZh || "暂无内容"}</pre>
      </div>
    );
  }

  return (
    <div style={{ padding: "12px 14px", height: "100%", overflowY: "auto" }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-3)", padding: "4px 6px" }}>
        技术手册
      </div>
      {DOCS.filter((d) => d.kind === "manual").map((d) => (
        <div
          key={d.key}
          onClick={() => onSelectDoc(d)}
          style={{
            padding: "9px 12px",
            margin: "5px 0",
            borderRadius: 6,
            cursor: "pointer",
            background: "var(--color-fill-1)",
            border: "1px solid var(--color-border-2)",
            fontSize: 13,
            color: "var(--color-text-1)",
          }}
        >
          {d.titleZh}
        </div>
      ))}
      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--color-text-3)", padding: "14px 6px 4px" }}>
        实验导读
      </div>
      {DOCS.filter((d) => d.kind === "briefing").map((d) => {
        const unlocked = progression.unlockedDocKeys.includes(d.key);
        return (
          <div
            key={d.key}
            onClick={() => onSelectDoc(d)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              padding: "9px 12px",
              margin: "5px 0",
              borderRadius: 6,
              cursor: "pointer",
              background: "var(--color-fill-1)",
              border: "1px solid var(--color-border-2)",
              fontSize: 13,
              opacity: unlocked ? 1 : 0.65,
              color: "var(--color-text-1)",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
              {!unlocked && <IconLock style={{ fontSize: 12, color: "var(--color-text-3)", flexShrink: 0 }} />}
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {d.titleZh}
              </span>
            </span>
            {!unlocked && (
              <Tag size="small" color="gray">
                待解锁
              </Tag>
            )}
          </div>
        );
      })}
    </div>
  );
}

const DEVICE_STAGE_ORDER = ["logic", "advanced", "memory", "cpu"] as const;

const ALL_REUSABLE_DEVICES = MISSIONS.filter(
  (m) => m.kind !== "tutorial" && m.key !== "CPU_ET16",
);

/** 去除中文标题末尾重复的英文代号，如 "与非门 NAND" -> "与非门" */
function stripDeviceKeyFromTitle(titleZh: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const stripped = titleZh.replace(new RegExp(`\\s+${escaped}$`, "i"), "").trim();
  return stripped || titleZh;
}

function buildHdlSnippet(spec: DevicePinSpec): {
  partDecl: string;
  fullExample: string;
} {
  const inst = `u_${spec.type.toLowerCase()}`;
  const fmtPinArg = (name: string, width: number) =>
    width > 1 ? `.${name}(/* [${width - 1}:0] */)` : `.${name}()`;
  const allPorts = [
    ...spec.inputs.map((i) => fmtPinArg(i.name, i.width)),
    ...spec.outputs.map((o) => fmtPinArg(o.name, o.width)),
  ];
  const partDecl = `${spec.type} ${inst} (${allPorts.join(", ")});`;
  const lines = [
    ...spec.inputs.map((i) => `  .${i.name}(${i.name})`),
    ...spec.outputs.map((o) => `  .${o.name}(${o.name})`),
  ];
  const fullExample = `${spec.type} ${inst} (\n${lines.join(",\n")}\n);`;
  return { partDecl, fullExample };
}

async function copyText(text: string, successMsg: string) {
  try {
    await navigator.clipboard.writeText(text);
    Message.success(successMsg);
  } catch {
    Message.error("复制失败，请手动选中复制");
  }
}

interface DeviceLibraryViewProps {
  progression: ProgressionSnapshot;
}

export function DeviceLibraryView({ progression }: DeviceLibraryViewProps) {
  const [keyword, setKeyword] = useState("");
  const [selectedDeviceKey, setSelectedDeviceKey] = useState<string | null>(null);
  const [lockedExpanded, setLockedExpanded] = useState(false);

  const unlockedSet = useMemo(
    () => new Set(progression.unlockedDeviceTypes.map((t) => t.toUpperCase())),
    [progression.unlockedDeviceTypes],
  );

  const unlockedDevices = useMemo(() => {
    return progression.unlockedDeviceTypes
      .map((type) => {
        const spec = getDevicePinSpec(type, {
          completedKeys: progression.completedKeys,
          userBestNands: progression.nandCounts,
        });
        if (!spec) return null;
        const mission = getMissionByKey(type);
        const shortName = mission
          ? stripDeviceKeyFromTitle(mission.titleZh, spec.type)
          : spec.type;
        const category = mission?.category ?? "logic";
        return { spec, mission, shortName, category };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [progression]);

  const kw = keyword.trim().toLowerCase();

  const groupedUnlocked = useMemo(() => {
    const filtered = unlockedDevices.filter(({ spec, shortName }) => {
      if (!kw) return true;
      return (
        spec.type.toLowerCase().includes(kw) ||
        shortName.toLowerCase().includes(kw)
      );
    });
    return DEVICE_STAGE_ORDER.map((cat) => ({
      key: cat,
      label: CATEGORY_LABELS_ZH[cat] ?? cat,
      items: filtered.filter((d) => d.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [unlockedDevices, kw]);

  const lockedDevices = useMemo(() => {
    return ALL_REUSABLE_DEVICES.filter((m) => !unlockedSet.has(m.key))
      .map((m) => ({
        mission: m,
        shortName: stripDeviceKeyFromTitle(m.titleZh, m.key),
      }))
      .filter(({ mission, shortName }) => {
        if (!kw) return true;
        return (
          mission.key.toLowerCase().includes(kw) ||
          shortName.toLowerCase().includes(kw)
        );
      });
  }, [unlockedSet, kw]);

  const selectedEntry = useMemo(() => {
    if (!selectedDeviceKey) return null;
    return (
      unlockedDevices.find(
        (d) => d.spec.type.toUpperCase() === selectedDeviceKey.toUpperCase(),
      ) ?? null
    );
  }, [selectedDeviceKey, unlockedDevices]);

  // ===== 元件 Datasheet 详情态 =====
  if (selectedEntry) {
    const { spec, mission, shortName } = selectedEntry;
    const { partDecl, fullExample } = buildHdlSnippet(spec);
    return (
      <div className="hw-spec-scroll">
        <div className="hw-device-detail-bar">
          <Button
            type="text"
            size="mini"
            icon={<IconLeft />}
            onClick={() => setSelectedDeviceKey(null)}
            style={{ color: "var(--color-text-2)", padding: "0 6px" }}
          >
            返回元件库
          </Button>
          <Button
            size="mini"
            icon={<IconCopy />}
            onClick={() => copyText(partDecl, `已复制声明：${partDecl}`)}
          >
            复制声明
          </Button>
        </div>

        <div className="hw-spec-header">
          <div className="hw-spec-title-row">
            <span className="hw-spec-title" style={{ fontFamily: "monospace" }}>
              {spec.type}
            </span>
            <span className="hw-device-detail-name">{shortName}</span>
            {spec.isSequential && (
              <Tag size="small" color="orange">
                时序
              </Tag>
            )}
            {mission?.kind === "auto_derived" && (
              <Tag size="small" color="gray">
                自动派生
              </Tag>
            )}
          </div>
        </div>

        <SpecContent
          iface={mission?.iface}
          specificationZh={mission?.specificationZh}
        />

        <div className="hw-spec-section">
          <div className="hw-device-snippet-head">
            <h3 className="hw-spec-section-heading" style={{ margin: 0, borderBottom: 0, paddingBottom: 0 }}>
              HDL 调用示例
            </h3>
            <Button
              type="text"
              size="mini"
              icon={<IconCopy />}
              onClick={() => copyText(fullExample, "已复制 HDL 调用示例")}
              style={{ color: "var(--color-text-2)" }}
            >
              复制
            </Button>
          </div>
          <pre className="hw-spec-diagram">{fullExample}</pre>
        </div>

        <div className="hw-spec-footnote">
          等效规模：{spec.nandCount} NAND
        </div>
      </div>
    );
  }

  // ===== 元件库列表态 =====
  const hasMatches = groupedUnlocked.length > 0 || lockedDevices.length > 0;
  const showLockedList =
    lockedDevices.length > 0 && (lockedExpanded || kw.length > 0);

  return (
    <div className="hw-device-lib">
      {/* 顶部搜索与统计 */}
      <div className="hw-device-toolbar">
        <Input
          size="small"
          allowClear
          prefix={<IconSearch />}
          placeholder="搜索元件代号或名称"
          value={keyword}
          onChange={setKeyword}
          style={{ flex: 1, minWidth: 0 }}
        />
        <span className="hw-device-count">
          已解锁 <strong>{unlockedDevices.length}</strong> / {ALL_REUSABLE_DEVICES.length}
        </span>
      </div>

      {!hasMatches ? (
        <div style={{ padding: "40px 12px" }}>
          <Empty description="未找到匹配的元件" />
        </div>
      ) : (
        <>
          {/* 已解锁元件分组 */}
          {groupedUnlocked.map((group) => (
            <div key={group.key} className="hw-device-group">
              <div className="hw-device-group-title">
                <span>{group.label}</span>
                <span>{group.items.length}</span>
              </div>
              {group.items.map(({ spec, shortName }) => {
                const { partDecl } = buildHdlSnippet(spec);
                return (
                  <div
                    key={spec.type}
                    role="button"
                    tabIndex={0}
                    className="hw-device-card"
                    onClick={() => setSelectedDeviceKey(spec.type)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedDeviceKey(spec.type);
                      }
                    }}
                  >
                    <div className="hw-device-card-head">
                      <div className="hw-device-card-title">
                        <span className="hw-device-key">{spec.type}</span>
                        <span className="hw-device-name">{shortName}</span>
                        {spec.isSequential && (
                          <span className="hw-device-seq-tag">时序</span>
                        )}
                      </div>
                      <div className="hw-device-card-actions">
                        <Tooltip content={`复制声明：${partDecl}`}>
                          <Button
                            type="text"
                            size="mini"
                            icon={<IconCopy />}
                            className="hw-device-copy-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              copyText(partDecl, `已复制声明：${partDecl}`);
                            }}
                          />
                        </Tooltip>
                        <IconRight className="hw-device-chevron" />
                      </div>
                    </div>

                    <div className="hw-device-pins">
                      <div className="hw-pin-row">
                        <span className="hw-pin-dir">IN</span>
                        <div className="hw-pin-list">
                          {spec.inputs.map((pin) => (
                            <span
                              key={pin.name}
                              className={`hw-pin-chip${pin.width > 1 ? " is-bus" : ""}`}
                            >
                              {pin.width > 1 ? `${pin.name}[${pin.width - 1}:0]` : pin.name}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="hw-pin-row">
                        <span className="hw-pin-dir">OUT</span>
                        <div className="hw-pin-list">
                          {spec.outputs.map((pin) => (
                            <span
                              key={pin.name}
                              className={`hw-pin-chip is-out${pin.width > 1 ? " is-bus" : ""}`}
                            >
                              {pin.width > 1 ? `${pin.name}[${pin.width - 1}:0]` : pin.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {/* 底部默认折叠的待解锁元件概览 */}
          {lockedDevices.length > 0 && (
            <div className="hw-device-locked-box">
              <button
                type="button"
                className="hw-device-locked-toggle"
                onClick={() => setLockedExpanded((v) => !v)}
                aria-expanded={showLockedList}
              >
                <span className="hw-device-locked-title">
                  <span
                    className={`hw-stage-chevron${!showLockedList ? " is-collapsed" : ""}`}
                  >
                    <IconDown />
                  </span>
                  <span>待解锁元件 ({lockedDevices.length})</span>
                </span>
                <span className="hw-device-locked-hint">随实验进度解锁</span>
              </button>
              {showLockedList && (
                <div className="hw-device-locked-list">
                  {lockedDevices.map(({ mission, shortName }) => {
                    const prereqText =
                      mission.kind === "task"
                        ? "完成对应实验"
                        : mission.prerequisites.length > 0
                          ? `完成 ${mission.prerequisites.join("、")}`
                          : "基础内置";
                    return (
                      <div key={mission.key} className="hw-device-locked-item">
                        <span className="hw-device-locked-left">
                          <IconLock
                            style={{
                              fontSize: 12,
                              color: "var(--color-text-3)",
                              flexShrink: 0,
                            }}
                          />
                          <span className="hw-device-locked-key">{mission.key}</span>
                          <span className="hw-device-locked-name">{shortName}</span>
                        </span>
                        <span className="hw-device-locked-req">{prereqText}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
