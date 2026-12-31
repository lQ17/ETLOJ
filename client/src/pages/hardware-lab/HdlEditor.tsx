import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  InputNumber,
  Popconfirm,
  Popover,
  Radio,
  Select,
  Space,
  Tag,
  Tooltip,
} from "@arco-design/web-react";
import { IconPlayArrow, IconRefresh, IconSettings, IconUpload } from "@arco-design/web-react/icon";
import Editor from "@monaco-editor/react";
import { getDevicePinSpec, parseModuleHeader, type Diagnostic, type ProgressionSnapshot, type SignalDecl } from "hardware-core";
import {
  ET_HDL_LANGUAGE_ID,
  HDL_DARK_THEME_ID,
  HDL_LIGHT_THEME_ID,
  registerEtHdlLanguage,
  setEtHdlCompletionContextGetter,
} from "../../editor/languages/et-hdl";

const FONT_SIZE_STORAGE_KEY = "etloj_hw_editor_fontSize";
const TAB_SIZE_STORAGE_KEY = "etloj_hw_editor_tabSize";
const THEME_STORAGE_KEY = "etloj_hw_editor_theme";
const COMPLETION_STORAGE_KEY = "etloj_hw_editor_codeCompletion";

type HwEditorTheme = "vs" | "vs-dark" | "auto";

const clampFontSize = (v: number) => Math.min(48, Math.max(12, Math.round(v)));

function loadInitialFontSize(): number {
  try {
    const saved = localStorage.getItem(FONT_SIZE_STORAGE_KEY);
    const parsed = saved ? Number(saved) : Number.NaN;
    return Number.isFinite(parsed) ? clampFontSize(parsed) : 14;
  } catch {
    return 14;
  }
}

function loadInitialTabSize(): number {
  try {
    const saved = localStorage.getItem(TAB_SIZE_STORAGE_KEY);
    const parsed = saved ? Number(saved) : Number.NaN;
    return parsed === 2 || parsed === 4 || parsed === 8 ? parsed : 2;
  } catch {
    return 2;
  }
}

function loadInitialTheme(): HwEditorTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "vs" || saved === "vs-dark" || saved === "auto" ? saved : "auto";
  } catch {
    return "auto";
  }
}

function loadInitialCodeCompletion(): boolean {
  try {
    return localStorage.getItem(COMPLETION_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

interface HdlEditorProps {
  missionKey: string;
  missionIface?: string;
  code: string;
  onChange: (value: string) => void;
  diagnostics: Diagnostic[];
  progression: ProgressionSnapshot;
  verifying: boolean;
  submitting: boolean;
  isLoggedIn: boolean;
  missionUnlocked: boolean;
  saveStatus: "idle" | "saving" | "saved" | "local";
  focusPosition: { line: number; column: number; nonce: number } | null;
  onLocalVerify: () => void;
  onServerSubmit: () => void;
  onResetTemplate: () => void;
}

export default function HdlEditor({
  missionKey,
  missionIface,
  code,
  onChange,
  diagnostics,
  progression,
  verifying,
  submitting,
  isLoggedIn,
  missionUnlocked,
  saveStatus,
  focusPosition,
  onLocalVerify,
  onServerSubmit,
  onResetTemplate,
}: HdlEditorProps) {
  const editorRef = useRef<{
    getModel: () => unknown;
    getDomNode: () => HTMLElement | null;
    revealLineInCenter: (line: number) => void;
    setPosition: (pos: { lineNumber: number; column: number }) => void;
    focus: () => void;
    addCommand: (keybinding: number, handler: () => void) => void;
    trigger: (source: string, handlerId: string, payload: Record<string, unknown>) => void;
    onDidDispose: (listener: () => void) => { dispose: () => void };
  } | null>(null);
  const monacoRef = useRef<{
    MarkerSeverity: { Error: number; Warning: number };
    KeyMod: { CtrlCmd: number; Alt: number };
    KeyCode: { Enter: number; Slash: number };
    editor: { setModelMarkers: (model: unknown, owner: string, markers: unknown[]) => void };
  } | null>(null);
  const onLocalVerifyRef = useRef(onLocalVerify);
  const progressionRef = useRef(progression);

  useEffect(() => {
    onLocalVerifyRef.current = onLocalVerify;
  }, [onLocalVerify]);

  useEffect(() => {
    progressionRef.current = progression;
  }, [progression]);

  const [fontSize, setFontSize] = useState<number>(loadInitialFontSize);
  const [editorTabSize, setEditorTabSize] = useState<number>(loadInitialTabSize);
  const [editorTheme, setEditorTheme] = useState<HwEditorTheme>(loadInitialTheme);
  const [codeCompletion, setCodeCompletion] = useState<boolean>(loadInitialCodeCompletion);
  const fontSizeRef = useRef(fontSize);

  useEffect(() => {
    fontSizeRef.current = fontSize;
  }, [fontSize]);

  const [systemTheme, setSystemTheme] = useState(() =>
    document.body.getAttribute("arco-theme") === "dark" ? "vs-dark" : "vs",
  );

  const resolvedTheme = editorTheme === "auto" ? systemTheme : editorTheme;
  const monacoTheme = resolvedTheme === "vs-dark" ? HDL_DARK_THEME_ID : HDL_LIGHT_THEME_ID;

  const updateFontSize = (raw: number) => {
    const next = clampFontSize(raw);
    fontSizeRef.current = next;
    setFontSize(next);
    try {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  };

  const updateTabSize = (next: number) => {
    setEditorTabSize(next);
    try {
      localStorage.setItem(TAB_SIZE_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  };

  const updateTheme = (next: HwEditorTheme) => {
    setEditorTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota errors gracefully
    }
  };

  const updateCodeCompletion = (next: boolean) => {
    setCodeCompletion(next);
    try {
      localStorage.setItem(COMPLETION_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  };

  useEffect(() => {
    const sync = () =>
      setSystemTheme(document.body.getAttribute("arco-theme") === "dark" ? "vs-dark" : "vs");
    window.addEventListener("theme-change", sync);
    return () => window.removeEventListener("theme-change", sync);
  }, []);

  useEffect(() => {
    setEtHdlCompletionContextGetter(() => {
      const snap = progressionRef.current;
      const devicePins: Record<string, { inputs: SignalDecl[]; outputs: SignalDecl[] }> = {};
      for (const t of snap.unlockedDeviceTypes) {
        const spec = getDevicePinSpec(t, {
          completedKeys: snap.completedKeys,
          userBestNands: snap.nandCounts,
        });
        if (spec) devicePins[t] = { inputs: spec.inputs, outputs: spec.outputs };
      }
      return {
        missionIface,
        unlockedDeviceTypes: snap.unlockedDeviceTypes,
        devicePins,
      };
    });
  }, [progression, missionIface]);

  const parsedIface = useMemo(
    () => (missionIface ? parseModuleHeader(missionIface) : null),
    [missionIface],
  );

  useEffect(() => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    if (!monaco || !editor) return;
    const model = editor.getModel();
    if (!model) return;
    const markers = diagnostics.map((d) => ({
      severity: d.severity === "error" ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
      message: d.messageZh,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.endLine),
      endColumn: Math.max(2, d.endColumn),
    }));
    monaco.editor.setModelMarkers(model, "et-hdl-diag", markers);
  }, [diagnostics, missionKey]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !focusPosition) return;
    editor.revealLineInCenter(focusPosition.line);
    editor.setPosition({ lineNumber: focusPosition.line, column: focusPosition.column });
    editor.focus();
  }, [focusPosition]);

  const handleMount = (editor: unknown, monaco: unknown) => {
    const typedEditor = editor as NonNullable<typeof editorRef.current>;
    const typedMonaco = monaco as NonNullable<typeof monacoRef.current>;
    editorRef.current = typedEditor;
    monacoRef.current = typedMonaco;
    registerEtHdlLanguage(monaco as Parameters<typeof registerEtHdlLanguage>[0]);

    typedEditor.addCommand(typedMonaco.KeyMod.CtrlCmd | typedMonaco.KeyCode.Enter, () => {
      onLocalVerifyRef.current();
    });

    typedEditor.addCommand(typedMonaco.KeyMod.Alt | typedMonaco.KeyCode.Slash, () => {
      typedEditor.trigger("keyboard", "editor.action.triggerSuggest", {});
    });

    const domNode = typedEditor.getDomNode();
    if (domNode) {
      const handleWheel = (e: WheelEvent) => {
        if (!e.ctrlKey && !e.metaKey) return;
        e.preventDefault();
        if (e.deltaY === 0) return;
        const delta = e.deltaY > 0 ? -1 : 1;
        const next = clampFontSize(fontSizeRef.current + delta);
        fontSizeRef.current = next;
        setFontSize(next);
        try {
          localStorage.setItem(FONT_SIZE_STORAGE_KEY, String(next));
        } catch {
          // Ignore storage quota errors gracefully
        }
      };
      domNode.addEventListener("wheel", handleWheel, { passive: false });
      typedEditor.onDidDispose(() => {
        domNode.removeEventListener("wheel", handleWheel);
      });
    }
  };

  const canSubmit = isLoggedIn && missionUnlocked;
  const saveLabel =
    saveStatus === "saving"
      ? "保存中..."
      : saveStatus === "saved"
        ? "已同步"
        : saveStatus === "local"
          ? "本地已存"
          : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 44,
          padding: "0 12px",
          background: "var(--color-bg-2)",
          borderBottom: "1px solid var(--color-border-2)",
          gap: 8,
          flexShrink: 0,
        }}
      >
        <Space size={8}>
          <Tag size="small" color="gray" style={{ fontFamily: "monospace" }}>
            {missionKey}
          </Tag>
          {saveLabel && (
            <span style={{ fontSize: 11.5, color: "var(--color-text-3)" }}>
              {saveLabel}
            </span>
          )}
        </Space>

        <Space size={8}>
          <Popconfirm
            title="确定将当前代码重置为初始模板吗？"
            onOk={onResetTemplate}
            okText="重置"
            cancelText="取消"
          >
            <Button
              size="small"
              type="text"
              icon={<IconRefresh />}
              style={{ color: "var(--color-text-2)" }}
            >
              重置
            </Button>
          </Popconfirm>

          <Tooltip content="运行本地仿真（快捷键 Ctrl+Enter，编辑器内按 Alt+/ 触发补全）">
            <Button
              size="small"
              type={canSubmit ? "secondary" : "primary"}
              className={canSubmit ? undefined : "hw-primary-btn"}
              icon={<IconPlayArrow />}
              loading={verifying}
              onClick={onLocalVerify}
            >
              运行仿真
            </Button>
          </Tooltip>

          <Tooltip
            content={
              !isLoggedIn
                ? "登录后可提交并云端保存实验进度"
                : !missionUnlocked
                  ? "请先完成前置实验任务"
                  : "提交至平台评测并保存通过记录"
            }
          >
            <Button
              size="small"
              type={canSubmit ? "primary" : "secondary"}
              className={canSubmit ? "hw-primary-btn" : undefined}
              icon={<IconUpload />}
              loading={submitting}
              disabled={!canSubmit}
              onClick={onServerSubmit}
            >
              提交
            </Button>
          </Tooltip>

          <Popover
            trigger="click"
            position="br"
            content={
              <div style={{ width: 220 }}>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 13, marginBottom: 4, color: "var(--color-text-2)" }}>
                    字体大小
                  </div>
                  <InputNumber
                    value={fontSize}
                    min={12}
                    max={48}
                    step={1}
                    size="small"
                    style={{ width: "100%" }}
                    onChange={(v) => updateFontSize(v ?? 14)}
                    suffix="px"
                  />
                </div>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 13, marginBottom: 4, color: "var(--color-text-2)" }}>
                    Tab 大小
                  </div>
                  <Select
                    value={editorTabSize}
                    onChange={updateTabSize}
                    style={{ width: "100%" }}
                    size="small"
                  >
                    {[2, 4, 8].map((s) => (
                      <Select.Option key={s} value={s}>
                        {s} 个空格
                      </Select.Option>
                    ))}
                  </Select>
                </div>
                <div style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 13, marginBottom: 4, color: "var(--color-text-2)" }}>
                    编辑器主题
                  </div>
                  <Radio.Group
                    value={editorTheme}
                    onChange={(v) => updateTheme(v as HwEditorTheme)}
                    size="small"
                    direction="vertical"
                  >
                    <Radio value="vs">亮色</Radio>
                    <Radio value="vs-dark">暗色</Radio>
                    <Radio value="auto">跟随网站</Radio>
                  </Radio.Group>
                </div>
                <div>
                  <div style={{ fontSize: 13, marginBottom: 4, color: "var(--color-text-2)" }}>
                    代码补全
                  </div>
                  <Radio.Group
                    value={codeCompletion}
                    onChange={(v) => updateCodeCompletion(Boolean(v))}
                    size="small"
                  >
                    <Radio value={true}>开启</Radio>
                    <Radio value={false}>关闭</Radio>
                  </Radio.Group>
                </div>
              </div>
            }
          >
            <Button
              type="text"
              size="small"
              icon={<IconSettings />}
              aria-label="编辑器设置"
              style={{ color: "var(--color-text-3)" }}
            />
          </Popover>
        </Space>
      </div>

      {/* Compact I/O quick-reference strip */}
      {parsedIface && (parsedIface.inputs.length > 0 || parsedIface.outputs.length > 0) && (
        <div className="hw-editor-io-bar">
          {parsedIface.inputs.length > 0 && (
            <span className="hw-editor-io-group">
              <span className="hw-editor-io-label">输入</span>
              {parsedIface.inputs.map((s) => (
                <span key={`in-${s.name}`} className={`hw-pin-chip is-in${s.width > 1 ? " is-bus" : ""}`}>
                  {s.width > 1 ? `${s.name}[${s.width - 1}:0]` : s.name}
                </span>
              ))}
            </span>
          )}
          {parsedIface.outputs.length > 0 && (
            <span className="hw-editor-io-group">
              <span className="hw-editor-io-label">输出</span>
              {parsedIface.outputs.map((s) => (
                <span key={`out-${s.name}`} className={`hw-pin-chip is-out${s.width > 1 ? " is-bus" : ""}`}>
                  {s.width > 1 ? `${s.name}[${s.width - 1}:0]` : s.name}
                </span>
              ))}
            </span>
          )}
        </div>
      )}

      {/* Monaco Editor */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <Editor
          height="100%"
          language={ET_HDL_LANGUAGE_ID}
          theme={monacoTheme}
          value={code}
          onChange={(val) => onChange(val ?? "")}
          beforeMount={(monaco) => {
            registerEtHdlLanguage(monaco as Parameters<typeof registerEtHdlLanguage>[0]);
          }}
          onMount={handleMount}
          options={{
            fontSize,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: editorTabSize,
            lineNumbers: "on",
            wordWrap: "off",
            suggestOnTriggerCharacters: codeCompletion,
            quickSuggestions: codeCompletion
              ? { other: true, comments: false, strings: false }
              : false,
            wordBasedSuggestions: "off",
            "semanticHighlighting.enabled": true,
          }}
        />
      </div>
    </div>
  );
}
