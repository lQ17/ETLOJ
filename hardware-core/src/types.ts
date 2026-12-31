export type MissionCategory = "tutorial" | "logic" | "advanced" | "memory" | "cpu";
export type MissionKind = "tutorial" | "task" | "primitive" | "auto_derived";

export type DerivedRule =
  | { type: "scale"; source: string; factor: number }
  | { type: "linear"; terms: Array<{ source: string; factor: number }> };

export interface MissionDef {
  key: string;
  titleZh: string;
  category: MissionCategory;
  kind: MissionKind;
  order: number;
  iface: string;
  templateCode: string;
  specificationZh: string;
  referenceNand: number | null;
  prerequisites: string[];
  autoUnlocks: string[];
  derivedRule: DerivedRule | null;
  hasTests: boolean;
}

export interface DocDef {
  key: string;
  titleZh: string;
  kind: "manual" | "briefing";
  order: number;
  unlockedBy: string[];
  contentZh: string;
}

export interface CompactTestSuite {
  inputPins: string[];
  outputPins: string[];
  /** [inputBits, expectedOutputBits], each char in '0' | '1' | '-' */
  vectors: [string, string][];
}

export interface Diagnostic {
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  code: string;
  messageZh: string;
  rawMessage: string;
  severity: "error" | "warning";
}

export interface SignalDecl {
  name: string;
  width: number;
  line: number;
  column: number;
}

export interface PartDecl {
  id: string;
  type: string;
  line: number;
  column: number;
  typeColumn: number;
}

export interface WireDecl {
  startRaw: string;
  endRaw: string;
  start: string;
  end: string;
  line: number;
  column: number;
  endColumn: number;
}

export interface ParsedDesign {
  moduleName: string;
  inputs: string[];
  outputs: string[];
  inputDecls: SignalDecl[];
  outputDecls: SignalDecl[];
  wireDecls: SignalDecl[];
  parts: PartDecl[];
  wires: WireDecl[];
  /** 拓扑求值顺序（无组合环路） */
  deviceOrder: string[];
  /** 若包含任意时序元件则为 true */
  isSequential: boolean;
  diagnostics: Diagnostic[];
}

export interface PinSignalValue {
  /** 总线或单比特信号名称，例如 "a" 或 "y" */
  name: string;
  width: number;
  /** 0-based 总线按标准 MSB->LSB 字符串表示（index [width-1] 在最左，[0] 在最右），'-' 表示忽略 */
  value: string;
}

export interface TestRowResult {
  index: number;
  passed: boolean;
  inputs: Record<string, string>;
  expected: Record<string, string>;
  actual: Record<string, string>;
  /** 按信号分组的 MSB->LSB 字符串，供 UI 紧凑展示 */
  inputGroups: PinSignalValue[];
  expectedGroups: PinSignalValue[];
  actualGroups: PinSignalValue[];
  mismatchPins: string[];
}

export interface VerifyOptions {
  /** 用户已完成的任务代号集合（控制可调用的元件类型） */
  completedKeys?: Iterable<string>;
  /** 用户各已完成任务的历史最优等效 NAND 门数 */
  userBestNands?: Record<string, number>;
  /** 用户自定义元件（如 CTRL_UNIT）已通过验证的最优代码 */
  userBestCodes?: Record<string, string>;
  /** 可选模块接口定义覆盖 */
  expectedIface?: string;
  /** 返回的 testResults 最大行数 */
  maxRows?: number;
  /** 前 previewRows 行全量返回，之后仅返回失败行 */
  previewRows?: number;
  /** 允许使用全部内置元件（忽略前置解锁限制） */
  allowAllDevices?: boolean;
  /** 内部递归深度守卫 */
  _depth?: number;
}

export interface VerifyResult {
  missionKey: string;
  passed: boolean;
  compiled: boolean;
  diagnostics: Diagnostic[];
  totalTests: number;
  passedTests: number;
  failedTests: number;
  nandCount: number | null;
  referenceNand: number | null;
  testSource: "suite" | "none";
  inputSignals: SignalDecl[];
  outputSignals: SignalDecl[];
  testResults: TestRowResult[];
  truncated: boolean;
  parsedSummary: {
    partCount: number;
    wireCount: number;
    isSequential: boolean;
    usedTypes: string[];
  };
}

export interface DevicePinSpec {
  type: string;
  titleZh: string;
  inputs: SignalDecl[];
  outputs: SignalDecl[];
  nandCount: number;
  isSequential: boolean;
  kind: MissionKind;
}

export interface MissionProgressInfo {
  key: string;
  unlocked: boolean;
  completed: boolean;
  bestNand: number | null;
  effectiveNand: number | null;
}

export interface ProgressionSnapshot {
  completedKeys: string[];
  unlockedMissionKeys: string[];
  unlockedDeviceTypes: string[];
  unlockedDocKeys: string[];
  nandCounts: Record<string, number>;
  missions: Record<string, MissionProgressInfo>;
  coreCompletedCount: number;
  coreTotalCount: number;
}

export interface CompletionItem {
  label: string;
  insertText: string;
  filterText?: string;
  kind: "keyword" | "device" | "pin" | "bus" | "operator" | "constant";
  detail?: string;
  documentation?: string;
  sortText?: string;
}

export interface CompletionContext {
  missionIface?: string;
  unlockedDeviceTypes?: string[];
  devicePins?: Record<string, { inputs: SignalDecl[]; outputs: SignalDecl[] }>;
}

export interface ProgressSnapshotItem {
  missionKey: string;
  completed: boolean;
  bestNand: number | null;
  savedCode: string;
  bestCode: string | null;
  updatedAt: number;
}

export const MAX_CODE_LENGTH = 65536;
export const MAX_PART_COUNT = 2000;
export const MAX_DEVICE_DEPTH = 32;
