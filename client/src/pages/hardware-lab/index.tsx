import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  Drawer,
  Empty,
  Input,
  Radio,
  Tooltip,
} from "@arco-design/web-react";
import {
  IconApps,
  IconArrowRight,
  IconBook,
  IconCheckCircleFill,
  IconDown,
  IconLock,
  IconSearch,
} from "@arco-design/web-react/icon";
import {
  CATEGORY_LABELS_ZH,
  MISSIONS,
  type DocDef,
  type MissionDef,
} from "hardware-core";
import { useHardwareProgress } from "./useHardwareProgress";
import { DeviceLibraryView, DocsBrowser } from "./ReferencePanels";
import "./hardware-lab.css";

const STAGE_ORDER = ["tutorial", "logic", "advanced", "memory", "cpu"] as const;
const CATEGORY_ORDER = ["all", ...STAGE_ORDER] as const;

export default function HardwareLabListPage() {
  const navigate = useNavigate();
  const { user, progression } = useHardwareProgress();

  const [category, setCategory] = useState<string>("all");
  const [keyword, setKeyword] = useState<string>("");
  const [drawerMode, setDrawerMode] = useState<"docs" | "devices" | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DocDef | null>(null);
  const [collapsedStages, setCollapsedStages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "芯源计划：计算机底层探索平台 - ETLOJ";
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const submittableMissions = useMemo(
    () => MISSIONS.filter((m) => m.kind === "tutorial" || m.kind === "task"),
    [],
  );

  // 自动推荐下一步可开始但尚未完成的实验
  const nextMission = useMemo<MissionDef | null>(() => {
    const firstUnlockedPending = submittableMissions.find((m) => {
      const info = progression.missions[m.key];
      return info?.unlocked && !info?.completed;
    });
    if (firstUnlockedPending) return firstUnlockedPending;
    return submittableMissions[submittableMissions.length - 1] ?? null;
  }, [submittableMissions, progression]);

  const anyCompleted = useMemo(
    () =>
      submittableMissions.some((m) => progression.missions[m.key]?.completed),
    [submittableMissions, progression],
  );

  const filteredMissions = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return submittableMissions.filter((m) => {
      if (category !== "all" && m.category !== category) return false;
      if (
        kw &&
        !m.key.toLowerCase().includes(kw) &&
        !m.titleZh.toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [submittableMissions, category, keyword]);

  const stageGroups = useMemo(() => {
    const kw = keyword.trim();
    return STAGE_ORDER.map((stageKey) => {
      const items = filteredMissions.filter((m) => m.category === stageKey);
      const completedCount = items.filter(
        (m) => progression.missions[m.key]?.completed,
      ).length;
      return {
        key: stageKey,
        label: CATEGORY_LABELS_ZH[stageKey] ?? stageKey,
        items,
        completedCount,
        allDone: items.length > 0 && completedCount === items.length,
        forceExpanded: kw.length > 0 || category !== "all",
      };
    }).filter((g) => g.items.length > 0);
  }, [filteredMissions, progression, keyword, category]);

  const pct =
    progression.coreTotalCount > 0
      ? Math.round(
          (progression.coreCompletedCount / progression.coreTotalCount) * 100,
        )
      : 0;

  const toggleStage = (stageKey: string) => {
    setCollapsedStages((prev) => ({ ...prev, [stageKey]: !prev[stageKey] }));
  };

  const nextMissionDone = nextMission
    ? Boolean(progression.missions[nextMission.key]?.completed)
    : false;
  const ctaLabel = nextMission
    ? nextMissionDone
      ? `回顾：${nextMission.titleZh}`
      : anyCompleted
        ? `继续：${nextMission.titleZh}`
        : `开始：${nextMission.titleZh}`
    : "";

  return (
    <div className="hw-list-page">
      {/* Compact Header */}
      <header className="hw-header">
        <div className="hw-header-top">
          <div className="hw-header-title-wrap">
            <h1 className="hw-header-title">芯源计划</h1>
            <p className="hw-header-subtitle">
              从最基础的与非门 NAND 出发，摆出芯片、拉上导线，逐级搭出你的 16 位处理器
            </p>
          </div>
          <div className="hw-header-actions">
            {nextMission && (
              <Button
                type="primary"
                className="hw-header-cta"
                icon={<IconArrowRight />}
                onClick={() =>
                  navigate(`/hardware-lab/${nextMission.key.toLowerCase()}`)
                }
              >
                {ctaLabel}
              </Button>
            )}
            <Button
              icon={<IconBook />}
              onClick={() => {
                setSelectedDoc(null);
                setDrawerMode("docs");
              }}
            >
              手册
            </Button>
            <Button
              icon={<IconApps />}
              onClick={() => setDrawerMode("devices")}
            >
              元件库 ({progression.unlockedDeviceTypes.length})
            </Button>
          </div>
        </div>

        <div className="hw-progress-row">
          <div className="hw-progress-track" aria-label={`核心实验进度 ${pct}%`}>
            <div className="hw-progress-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="hw-progress-meta">
            核心实验 <strong>{progression.coreCompletedCount}</strong> /{" "}
            {progression.coreTotalCount}
            {!user && (
              <Tooltip content="未登录时进度保存在本地浏览器，登录后可云端同步">
                <span className="hw-local-hint">· 本地保存</span>
              </Tooltip>
            )}
          </span>
        </div>
      </header>

      {/* Filters */}
      <div className="hw-filter-bar">
        <Radio.Group
          type="button"
          value={category}
          onChange={(v) => setCategory(v)}
          style={{ flexWrap: "wrap" }}
        >
          {CATEGORY_ORDER.map((cat) => (
            <Radio key={cat} value={cat}>
              {cat === "all"
                ? `全部 (${submittableMissions.length})`
                : CATEGORY_LABELS_ZH[cat]}
            </Radio>
          ))}
        </Radio.Group>

        <Input
          allowClear
          style={{ width: 220 }}
          prefix={<IconSearch />}
          placeholder="搜索实验代号或名称"
          value={keyword}
          onChange={setKeyword}
        />
      </div>

      {/* Grouped Minimal Mission List */}
      {stageGroups.length === 0 ? (
        <div
          style={{
            padding: "56px 16px",
            border: "1px solid var(--color-border-2)",
            borderRadius: 10,
            background: "var(--color-bg-1)",
          }}
        >
          <Empty description="未找到匹配的实验任务" />
        </div>
      ) : (
        <div className="hw-stage-list">
          {stageGroups.map((group) => {
            const isCollapsed =
              !group.forceExpanded && Boolean(collapsedStages[group.key]);
            return (
              <section key={group.key} className="hw-stage-group">
                <button
                  type="button"
                  className="hw-stage-header"
                  onClick={() => {
                    if (!group.forceExpanded) toggleStage(group.key);
                  }}
                  aria-expanded={!isCollapsed}
                >
                  <span className="hw-stage-title-wrap">
                    {!group.forceExpanded && (
                      <span
                        className={`hw-stage-chevron${isCollapsed ? " is-collapsed" : ""}`}
                      >
                        <IconDown />
                      </span>
                    )}
                    <span>{group.label}</span>
                  </span>
                  <span
                    className={`hw-stage-progress${group.allDone ? " is-done" : ""}`}
                  >
                    {group.allDone ? (
                      <>
                        <IconCheckCircleFill />
                        已完成
                      </>
                    ) : (
                      `${group.completedCount} / ${group.items.length}`
                    )}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="hw-stage-items">
                    {group.items.map((m) => {
                      const info = progression.missions[m.key];
                      const completed = Boolean(info?.completed);
                      const unlocked = Boolean(info?.unlocked);
                      const isNext =
                        !completed &&
                        unlocked &&
                        nextMission?.key === m.key;
                      const missingPrereqs = m.prerequisites.filter(
                        (p) => !progression.missions[p]?.completed,
                      );

                      return (
                        <div
                          key={m.key}
                          role="button"
                          tabIndex={0}
                          className={`hw-mission-row${!unlocked ? " is-locked" : ""}${isNext ? " is-next" : ""}`}
                          onClick={() =>
                            navigate(`/hardware-lab/${m.key.toLowerCase()}`)
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              navigate(`/hardware-lab/${m.key.toLowerCase()}`);
                            }
                          }}
                        >
                          <span className="hw-row-status">
                            {completed ? (
                              <IconCheckCircleFill className="hw-row-done-icon" />
                            ) : unlocked ? (
                              <span
                                className={`hw-status-dot${isNext ? " is-next" : ""}`}
                              />
                            ) : (
                              <IconLock
                                style={{
                                  color: "var(--color-text-3)",
                                  fontSize: 14,
                                }}
                              />
                            )}
                          </span>

                          <span className="hw-row-title">{m.titleZh}</span>

                          <span className="hw-row-meta">
                            {!unlocked && missingPrereqs.length > 0 ? (
                              <span>
                                需先完成 {missingPrereqs.join("、")}
                              </span>
                            ) : completed ? (
                              <span className="hw-row-done-text">已通过</span>
                            ) : isNext ? (
                              <span className="hw-row-badge-next">下一步</span>
                            ) : null}
                            <span className="hw-row-arrow">
                              {unlocked ? "进入" : "预览"} <IconArrowRight />
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Docs / Device Library Drawer */}
      <Drawer
        visible={drawerMode !== null}
        placement="right"
        width={520}
        footer={null}
        title={drawerMode === "docs" ? "技术手册与实验导读" : "已解锁元件库"}
        onCancel={() => {
          setDrawerMode(null);
          setSelectedDoc(null);
        }}
        bodyStyle={{ padding: 0 }}
      >
        {drawerMode === "docs" && (
          <DocsBrowser
            progression={progression}
            selectedDoc={selectedDoc}
            onSelectDoc={setSelectedDoc}
          />
        )}
        {drawerMode === "devices" && (
          <DeviceLibraryView progression={progression} />
        )}
      </Drawer>
    </div>
  );
}
