import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Empty, Message, Tabs, Tag, Tooltip } from "@arco-design/web-react";
import { IconArrowRight, IconLeft, IconLock, IconRight } from "@arco-design/web-react/icon";
import {
  getMissionByKey,
  MISSIONS,
  type Diagnostic,
  type DocDef,
  type VerifyResult,
} from "hardware-core";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { usePanelResize } from "../../hooks/usePanelResize";
import ResizeHandle from "../../components/ResizeHandle";
import { hardwareApi } from "../../api/hardware";
import SpecPanel from "./SpecPanel";
import HdlEditor from "./HdlEditor";
import VerifyPanel from "./VerifyPanel";
import { DeviceLibraryView, DocsBrowser } from "./ReferencePanels";
import { defaultMissionCode, useHardwareProgress } from "./useHardwareProgress";
import { loadLocalHardwareState } from "./storage";
import type { HardwareWorkerRequest, HardwareWorkerResponse } from "./worker";
import "./hardware-lab.css";

type LeftTab = "spec" | "docs" | "devices";

const ORDERED_TASKS = MISSIONS.filter(
  (m) => m.kind === "tutorial" || m.kind === "task",
);

export default function HardwareLabDetailPage() {
  const { key: rawKey } = useParams<{ key: string }>();
  const missionKey = rawKey ? (getMissionByKey(rawKey)?.key ?? "") : "";
  return <HardwareLabDetailInner key={missionKey || "__missing__"} rawKey={rawKey} />;
}

function HardwareLabDetailInner({ rawKey }: { rawKey?: string }) {
  const navigate = useNavigate();
  const { isMobile } = useMediaQuery();

  const activeMission = useMemo(
    () => (rawKey ? (getMissionByKey(rawKey) ?? null) : null),
    [rawKey],
  );
  const missionKey = activeMission?.key ?? "";

  const {
    user,
    serverDrafts,
    progression,
    effectiveCompletedKeys,
    effectiveBestNands,
    effectiveBestCodes,
    applyServerProgressSnapshot,
    updateLocalDraft,
    recordLocalPassState,
  } = useHardwareProgress();

  const [leftTab, setLeftTab] = useState<LeftTab>("spec");
  const [selectedDoc, setSelectedDoc] = useState<DocDef | null>(null);

  const [code, setCode] = useState<string>(() => {
    if (!missionKey) return "";
    if (user) return serverDrafts[missionKey] ?? defaultMissionCode(missionKey);
    const local = loadLocalHardwareState();
    return local[missionKey]?.savedCode ?? defaultMissionCode(missionKey);
  });
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "local">("idle");
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);
  const [resultSource, setResultSource] = useState<"local" | "server" | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyExpanded, setVerifyExpanded] = useState(false);
  const [focusPosition, setFocusPosition] = useState<{
    line: number;
    column: number;
    nonce: number;
  } | null>(null);

  const missionProgress = progression.missions[activeMission?.key ?? ""];
  const missionUnlocked = Boolean(missionProgress?.unlocked);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const draftTimerRef = useRef<number | null>(null);
  const codeRef = useRef(code);
  const userRef = useRef(user);
  const missionKeyRef = useRef(missionKey);
  const missionUnlockedRef = useRef(missionUnlocked);

  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    missionKeyRef.current = missionKey;
  }, [missionKey]);

  useEffect(() => {
    missionUnlockedRef.current = missionUnlocked;
  }, [missionUnlocked]);

  useEffect(() => {
    if (!activeMission) return;
    const prevTitle = document.title;
    document.title = `${activeMission.titleZh} - 芯源计划 - ETLOJ`;
    return () => {
      document.title = prevTitle;
    };
  }, [activeMission]);

  const [userEdited, setUserEdited] = useState(false);
  const syncedServerDraft =
    user && missionKey && !userEdited ? serverDrafts[missionKey] : undefined;
  const displayedCode = syncedServerDraft !== undefined ? syncedServerDraft : code;

  useEffect(() => {
    codeRef.current = displayedCode;
  }, [displayedCode]);

  const splitViewRef = useRef<HTMLDivElement>(null);
  const {
    percent: leftWidthPercent,
    dragging: resizingHorizontal,
    startDrag: startHorizontalDrag,
    reset: resetHorizontalSplit,
  } = usePanelResize({
    storageKey: "etloj_hw_left_width",
    defaultPercent: 42,
    minPercent: 25,
    maxPercent: 70,
  });

  const rightSplitRef = useRef<HTMLDivElement>(null);
  const {
    percent: editorHeightPercent,
    dragging: resizingVertical,
    startDrag: startVerticalDrag,
    reset: resetVerticalSplit,
  } = usePanelResize({
    storageKey: "etloj_hw_editor_height",
    defaultPercent: 58,
    minPercent: 28,
    maxPercent: 80,
  });

  useEffect(() => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<HardwareWorkerResponse>) => {
      const { requestId, result, error } = event.data;
      if (requestId !== reqIdRef.current) return;
      setVerifying(false);
      if (error) {
        Message.error(`本地仿真失败：${error}`);
        return;
      }
      if (result) {
        setVerifyResult(result);
        setResultSource("local");
        setVerifyExpanded(true);
        if (result.passed && !userRef.current && missionUnlockedRef.current) {
          recordLocalPassState(result.missionKey, codeRef.current, result.nandCount);
          Message.success("仿真通过！");
        } else if (result.passed && userRef.current) {
          Message.success("仿真通过！可点击「提交」保存进度。");
        }
      }
    };
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [recordLocalPassState]);

  const persistDraft = useCallback(
    (targetKey: string, value: string, immediate = false) => {
      if (!targetKey) return;
      updateLocalDraft(targetKey, value);
      setSaveStatus(user ? "saving" : "local");

      if (draftTimerRef.current) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }

      if (!user) return;
      const runSave = () => {
        hardwareApi
          .saveDraft(targetKey, value)
          .then(() => setSaveStatus("saved"))
          .catch(() => setSaveStatus("local"));
      };
      if (immediate) runSave();
      else draftTimerRef.current = window.setTimeout(runSave, 600);
    },
    [user, updateLocalDraft],
  );

  useEffect(() => {
    return () => {
      if (draftTimerRef.current) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
    };
  }, []);

  const handleCodeChange = useCallback(
    (val: string) => {
      setUserEdited(true);
      setCode(val);
      persistDraft(missionKeyRef.current, val, false);
    },
    [persistDraft],
  );

  const handleLocalVerify = useCallback(() => {
    if (!workerRef.current || !missionKeyRef.current || !missionUnlockedRef.current) return;
    setVerifying(true);
    setVerifyExpanded(true);
    const reqId = ++reqIdRef.current;
    const payload: HardwareWorkerRequest = {
      requestId: reqId,
      missionKey: missionKeyRef.current,
      code: codeRef.current,
      completedKeys: effectiveCompletedKeys,
      userBestNands: effectiveBestNands,
      userBestCodes: effectiveBestCodes,
    };
    workerRef.current.postMessage(payload);
  }, [effectiveCompletedKeys, effectiveBestNands, effectiveBestCodes]);

  const handleServerSubmit = useCallback(async () => {
    if (!user) {
      Message.warning("请先登录后再提交");
      return;
    }
    if (!missionKeyRef.current) return;
    setSubmitting(true);
    setVerifyExpanded(true);
    try {
      const res = await hardwareApi.submit(missionKeyRef.current, codeRef.current);
      setVerifyResult(res.result);
      setResultSource("server");
      if (res.progress) {
        applyServerProgressSnapshot(res.progress);
      }
      if (res.passed) {
        Message.success("提交通过！已保存进度。");
      } else if (res.result.compiled) {
        Message.error(`仿真未通过（${res.result.passedTests}/${res.result.totalTests} 通过）`);
      } else {
        Message.error("编译诊断发现错误，请查看下方中文提示");
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "";
      Message.error(msg || "提交失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  }, [user, applyServerProgressSnapshot]);

  const handleResetTemplate = useCallback(() => {
    if (!missionKeyRef.current) return;
    const tpl = defaultMissionCode(missionKeyRef.current);
    setUserEdited(true);
    setCode(tpl);
    persistDraft(missionKeyRef.current, tpl, true);
    setVerifyResult(null);
    setResultSource(null);
    setVerifyExpanded(false);
    Message.info("已恢复初始模板代码");
  }, [persistDraft]);

  const handleJumpToDiagnostic = useCallback((d: Diagnostic) => {
    setFocusPosition({ line: d.line, column: d.column, nonce: Date.now() });
  }, []);

  const navigateToMission = useCallback(
    (targetKey: string) => {
      if (missionKeyRef.current) {
        persistDraft(missionKeyRef.current, codeRef.current, true);
      }
      navigate(`/hardware-lab/${targetKey.toLowerCase()}`);
    },
    [navigate, persistDraft],
  );

  const navigateBackToList = useCallback(() => {
    if (missionKeyRef.current) {
      persistDraft(missionKeyRef.current, codeRef.current, true);
    }
    navigate("/hardware-lab");
  }, [navigate, persistDraft]);

  if (!activeMission || (activeMission.kind !== "tutorial" && activeMission.kind !== "task")) {
    return (
      <div style={{ padding: "80px 24px", textAlign: "center" }}>
        <Empty description={`未找到实验任务 "${rawKey ?? ""}"`} />
        <Button
          type="primary"
          className="hw-primary-btn"
          style={{ marginTop: 16 }}
          onClick={() => navigate("/hardware-lab")}
        >
          返回实验列表
        </Button>
      </div>
    );
  }

  const missionIdx = ORDERED_TASKS.findIndex((m) => m.key === activeMission.key);
  const prevMission = missionIdx > 0 ? ORDERED_TASKS[missionIdx - 1] : null;
  const nextMission =
    missionIdx >= 0 && missionIdx < ORDERED_TASKS.length - 1
      ? ORDERED_TASKS[missionIdx + 1]
      : null;

  const missingPrereqs = activeMission.prerequisites
    .filter((p) => !progression.missions[p]?.completed)
    .map((p) => {
      const m = getMissionByKey(p);
      return {
        key: p,
        titleZh: m?.titleZh ?? p,
        unlocked: Boolean(progression.missions[p]?.unlocked),
      };
    });

  const recommendedMission =
    ORDERED_TASKS.find((m) => {
      const info = progression.missions[m.key];
      return info?.unlocked && !info?.completed;
    }) ?? null;

  const hasRecommendedCta =
    recommendedMission !== null &&
    recommendedMission.key !== activeMission.key &&
    !missingPrereqs.some(
      (p) => p.unlocked && p.key === recommendedMission.key,
    );

  const lockedRightPanel = (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <div className="hw-locked-toolbar">
        <Tag size="small" color="gray" style={{ fontFamily: "monospace" }}>
          {activeMission.key}
        </Tag>
        <span style={{ fontSize: 12, color: "var(--color-text-3)" }}>
          只读预览
        </span>
      </div>
      <div className="hw-locked-panel">
        <div className="hw-locked-icon">
          <IconLock />
        </div>
        <h2 className="hw-locked-title">实验尚未解锁</h2>
        <p className="hw-locked-desc">
          数字电路按依赖顺序逐级构建，完成前置实验即可解锁所需元件并开始设计。
        </p>

        {missingPrereqs.length > 0 && (
          <div className="hw-locked-prereqs">
            {missingPrereqs.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`hw-locked-prereq-item${!item.unlocked ? " is-locked" : ""}`}
                onClick={() => navigateToMission(item.key)}
              >
                <span className="hw-locked-prereq-left">
                  {item.unlocked ? (
                    <span className="hw-status-dot is-next" />
                  ) : (
                    <IconLock style={{ fontSize: 13, color: "var(--color-text-3)", flexShrink: 0 }} />
                  )}
                  <span className="hw-locked-prereq-title">{item.titleZh}</span>
                </span>
                <span className={`hw-locked-prereq-action${item.unlocked ? " is-ready" : ""}`}>
                  {item.unlocked ? "去完成" : "查看规格"} <IconArrowRight />
                </span>
              </button>
            ))}
          </div>
        )}

        {hasRecommendedCta && recommendedMission && (
          <Button
            type="primary"
            className="hw-header-cta"
            icon={<IconArrowRight />}
            onClick={() => navigateToMission(recommendedMission.key)}
            style={{ marginTop: 18 }}
          >
            前往当前进度：{recommendedMission.titleZh}
          </Button>
        )}
      </div>
    </div>
  );

  const leftTabs: Array<{ key: LeftTab; label: string }> = [
    { key: "spec", label: "规格" },
    { key: "docs", label: "手册" },
    { key: "devices", label: "元件库" },
  ];

  // Mobile layout
  if (isMobile) {
    return (
      <div style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 112px)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 8px",
            borderBottom: "1px solid var(--color-border-2)",
            gap: 8,
          }}
        >
          <Button size="mini" icon={<IconLeft />} onClick={navigateBackToList}>
            列表
          </Button>
          <span
            style={{
              fontSize: 13,
              fontWeight: 700,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {activeMission.titleZh}
          </span>
          <div style={{ width: 42 }} />
        </div>

        <Tabs
          defaultActiveTab={missionUnlocked ? "editor" : "spec"}
          size="small"
          style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}
        >
          <Tabs.TabPane key="spec" title="规格">
            <div style={{ height: "calc(100vh - 200px)", overflow: "auto" }}>
              <SpecPanel
                mission={activeMission}
                missionProgress={missionProgress}
                doc={selectedDoc}
                hideLockAlert={!missionUnlocked}
                onCloseDoc={() => setSelectedDoc(null)}
              />
            </div>
          </Tabs.TabPane>
          <Tabs.TabPane key="editor" title="电路编辑">
            <div style={{ height: "calc(100vh - 200px)" }}>
              {missionUnlocked ? (
                <HdlEditor
                  missionKey={activeMission.key}
                  missionIface={activeMission.iface}
                  code={displayedCode}
                  onChange={handleCodeChange}
                  diagnostics={verifyResult?.diagnostics ?? []}
                  progression={progression}
                  verifying={verifying}
                  submitting={submitting}
                  isLoggedIn={Boolean(user)}
                  missionUnlocked={missionUnlocked}
                  saveStatus={saveStatus}
                  focusPosition={focusPosition}
                  onLocalVerify={handleLocalVerify}
                  onServerSubmit={handleServerSubmit}
                  onResetTemplate={handleResetTemplate}
                />
              ) : (
                lockedRightPanel
              )}
            </div>
          </Tabs.TabPane>
          {missionUnlocked && (
            <Tabs.TabPane key="verify" title="验证结果">
              <div style={{ height: "calc(100vh - 200px)" }}>
                <VerifyPanel
                  result={verifyResult}
                  verifying={verifying}
                  sourceLabel={resultSource}
                  onJumpToDiagnostic={handleJumpToDiagnostic}
                />
              </div>
            </Tabs.TabPane>
          )}
          <Tabs.TabPane key="docs" title="手册">
            <div style={{ height: "calc(100vh - 200px)", overflow: "auto" }}>
              <DocsBrowser
                progression={progression}
                selectedDoc={selectedDoc}
                onSelectDoc={setSelectedDoc}
              />
            </div>
          </Tabs.TabPane>
          <Tabs.TabPane key="devices" title="元件库">
            <div style={{ height: "calc(100vh - 200px)", overflow: "auto" }}>
              <DeviceLibraryView progression={progression} />
            </div>
          </Tabs.TabPane>
        </Tabs>
      </div>
    );
  }

  // Desktop layout — full-width 2-pane split without redundant 124px left sidebar
  return (
    <div
      className="problem-detail-layout"
      style={{ display: "flex", height: "calc(100vh - 112px)", fontSize: 15 }}
    >
      <div
        ref={splitViewRef}
        className={`problem-split-view${resizingHorizontal ? " is-resizing" : ""}`}
        style={{ display: "flex", width: "100%", height: "100%", minWidth: 0, minHeight: 0 }}
      >
        {/* Left: Compact topbar + Spec / Docs / Device Library */}
        <div
          className="problem-split-left"
          style={{
            flex: `0 0 ${leftWidthPercent}%`,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            minWidth: 0,
            border: "1px solid var(--color-border-2)",
            borderRadius: 8,
            background: "var(--color-bg-1)",
          }}
        >
          <div className="hw-left-topbar">
            <Button
              type="text"
              size="mini"
              icon={<IconLeft />}
              onClick={navigateBackToList}
              style={{ color: "var(--color-text-2)", padding: "0 6px" }}
            >
              列表
            </Button>

            <div className="hw-left-tabs" role="tablist">
              {leftTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={leftTab === tab.key}
                  className={`hw-left-tab-btn${leftTab === tab.key ? " is-active" : ""}`}
                  onClick={() => {
                    setLeftTab(tab.key);
                    if (tab.key === "spec") setSelectedDoc(null);
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="hw-left-nav-arrows">
              <Tooltip content={prevMission ? `上一实验：${prevMission.titleZh}` : "已是第一项"}>
                <Button
                  type="text"
                  size="mini"
                  icon={<IconLeft />}
                  disabled={!prevMission}
                  onClick={() => prevMission && navigateToMission(prevMission.key)}
                />
              </Tooltip>
              <Tooltip content={nextMission ? `下一实验：${nextMission.titleZh}` : "已是最后一项"}>
                <Button
                  type="text"
                  size="mini"
                  icon={<IconRight />}
                  disabled={!nextMission}
                  onClick={() => nextMission && navigateToMission(nextMission.key)}
                />
              </Tooltip>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
            {leftTab === "spec" && (
              <SpecPanel
                mission={activeMission}
                missionProgress={missionProgress}
                doc={selectedDoc}
                hideLockAlert={!missionUnlocked}
                onCloseDoc={() => setSelectedDoc(null)}
              />
            )}
            {leftTab === "docs" && (
              <DocsBrowser
                progression={progression}
                selectedDoc={selectedDoc}
                onSelectDoc={setSelectedDoc}
              />
            )}
            {leftTab === "devices" && <DeviceLibraryView progression={progression} />}
          </div>
        </div>

        <ResizeHandle
          direction="col"
          dragging={resizingHorizontal}
          className="problem-h-resize-handle"
          onPointerDown={(e) => startHorizontalDrag(e, splitViewRef.current, "x")}
          onDoubleClick={resetHorizontalSplit}
        />

        {/* Right: HDL Editor (top) + Collapsible Verify Panel (bottom), or Locked Panel */}
        <div
          ref={rightSplitRef}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            minWidth: 0,
            minHeight: 0,
            overflow: "hidden",
            border: "1px solid var(--color-border-2)",
            borderRadius: 8,
            background: "var(--color-bg-1)",
          }}
        >
          {missionUnlocked ? (
            <>
              <div
                style={
                  verifyExpanded
                    ? { flex: `0 0 ${editorHeightPercent}%`, minHeight: 180, overflow: "hidden" }
                    : { flex: 1, minHeight: 0, overflow: "hidden" }
                }
              >
                <HdlEditor
                  missionKey={activeMission.key}
                  missionIface={activeMission.iface}
                  code={displayedCode}
                  onChange={handleCodeChange}
                  diagnostics={verifyResult?.diagnostics ?? []}
                  progression={progression}
                  verifying={verifying}
                  submitting={submitting}
                  isLoggedIn={Boolean(user)}
                  missionUnlocked={missionUnlocked}
                  saveStatus={saveStatus}
                  focusPosition={focusPosition}
                  onLocalVerify={handleLocalVerify}
                  onServerSubmit={handleServerSubmit}
                  onResetTemplate={handleResetTemplate}
                />
              </div>

              {verifyExpanded && (
                <ResizeHandle
                  direction="row"
                  dragging={resizingVertical}
                  onPointerDown={(e) => startVerticalDrag(e, rightSplitRef.current, "y")}
                  onDoubleClick={resetVerticalSplit}
                />
              )}

              <div
                style={
                  verifyExpanded
                    ? { flex: 1, minHeight: 140, overflow: "hidden" }
                    : { flex: "0 0 auto" }
                }
              >
                <VerifyPanel
                  result={verifyResult}
                  verifying={verifying}
                  sourceLabel={resultSource}
                  collapsed={!verifyExpanded}
                  onToggleCollapse={() => setVerifyExpanded((v) => !v)}
                  onJumpToDiagnostic={handleJumpToDiagnostic}
                />
              </div>
            </>
          ) : (
            lockedRightPanel
          )}
        </div>
      </div>
    </div>
  );
}
