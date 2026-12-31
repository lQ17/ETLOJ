import { Alert, Tag } from "@arco-design/web-react";
import { IconCheckCircleFill, IconLock } from "@arco-design/web-react/icon";
import type { DocDef, MissionDef, MissionProgressInfo } from "hardware-core";
import SpecContent from "./SpecContent";

interface SpecPanelProps {
  mission: MissionDef | null;
  missionProgress?: MissionProgressInfo;
  doc: DocDef | null;
  hideLockAlert?: boolean;
  onCloseDoc: () => void;
}

export default function SpecPanel({
  mission,
  missionProgress,
  doc,
  hideLockAlert = false,
  onCloseDoc,
}: SpecPanelProps) {
  if (doc) {
    return (
      <div className="hw-spec-scroll">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
            borderBottom: "1px solid var(--color-border-2)",
            paddingBottom: 8,
            gap: 8,
          }}
        >
          <span style={{ fontSize: 16, fontWeight: 700 }}>{doc.titleZh}</span>
          <a
            style={{
              fontSize: 12,
              cursor: "pointer",
              color: "var(--hw-brand-text)",
              flexShrink: 0,
            }}
            onClick={onCloseDoc}
          >
            返回实验规格
          </a>
        </div>
        <pre className="hw-doc-body">{doc.contentZh || "暂无内容"}</pre>
      </div>
    );
  }

  if (!mission) {
    return (
      <div style={{ padding: 20, color: "var(--color-text-3)" }}>
        请在左侧选择一项实验任务
      </div>
    );
  }

  const locked = Boolean(missionProgress && !missionProgress.unlocked);
  const done = Boolean(missionProgress?.completed);
  const hasBestNand =
    done &&
    missionProgress?.bestNand !== null &&
    missionProgress?.bestNand !== undefined;

  return (
    <div className="hw-spec-scroll">
      {/* Compact Header */}
      <div className="hw-spec-header">
        <div className="hw-spec-title-row">
          <span className="hw-spec-title">{mission.titleZh}</span>
          {done && (
            <Tag size="small" color="green" icon={<IconCheckCircleFill />}>
              已通过
            </Tag>
          )}
          {locked && (
            <Tag size="small" color="gray" icon={<IconLock />}>
              未解锁
            </Tag>
          )}
        </div>
        {mission.autoUnlocks.length > 0 && (
          <div className="hw-spec-unlocks">
            完成后自动解锁：{mission.autoUnlocks.join("、")}
          </div>
        )}
      </div>

      {locked && !hideLockAlert && mission.prerequisites.length > 0 && (
        <Alert
          type="warning"
          style={{ marginBottom: 14 }}
          content={`当前处于只读预览模式，需先完成前置实验：${mission.prerequisites.join("、")}。`}
        />
      )}

      {/* Structured Interface + Sections */}
      <SpecContent
        iface={mission.iface}
        specificationZh={mission.specificationZh}
      />

      {/* Subtle NAND Scale Footnote */}
      {mission.referenceNand !== null && (
        <div className="hw-spec-footnote">
          {hasBestNand
            ? `当前实现：${missionProgress?.bestNand} NAND · 参考规模约 ${mission.referenceNand} NAND`
            : `参考规模约 ${mission.referenceNand} NAND`}
        </div>
      )}
    </div>
  );
}
