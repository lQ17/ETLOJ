import { MISSIONS_DATA } from "./content/missions.js";
import { DOCS_DATA } from "./content/docs.js";
import { ALL_TEST_MISSION_KEYS, getGeneratedTestSuite } from "./content/testgen.js";
import type { CompactTestSuite, DocDef, MissionDef } from "./types.js";

export const MISSIONS: MissionDef[] = MISSIONS_DATA;
export const DOCS: DocDef[] = DOCS_DATA;

export const TEST_SUITES: Record<string, CompactTestSuite> = (() => {
  const out: Record<string, CompactTestSuite> = {};
  for (const key of ALL_TEST_MISSION_KEYS) {
    const suite = getGeneratedTestSuite(key);
    if (suite) out[key] = suite;
  }
  return out;
})();

const MISSION_MAP = new Map<string, MissionDef>(MISSIONS.map((m) => [m.key, m]));
const DOC_MAP = new Map<string, DocDef>(DOCS.map((d) => [d.key, d]));

export function getMissionByKey(key: string): MissionDef | undefined {
  return MISSION_MAP.get(key.toUpperCase());
}

export function getDocByKey(key: string): DocDef | undefined {
  return DOC_MAP.get(key.toUpperCase());
}

export function getTestSuiteByKey(key: string): CompactTestSuite | undefined {
  return getGeneratedTestSuite(key);
}

export function getTaskMissions(): MissionDef[] {
  return MISSIONS.filter((m) => m.kind === "task");
}

export function getSubmittableMissions(): MissionDef[] {
  return MISSIONS.filter((m) => m.kind === "task" || m.kind === "tutorial");
}

export const CATEGORY_LABELS_ZH: Record<string, string> = {
  tutorial: "新手引导",
  logic: "基础逻辑门",
  advanced: "路由与算术电路",
  memory: "时序与存储电路",
  cpu: "ET-16 处理器",
};

/**
 * 内置默认 CTRL_UNIT 连线语法实现，仅在未提供用户自定义 CTRL_UNIT 代码时
 * 用于单元测试或独立仿真 CPU_ET16。服务端提交 CPU_ET16 时优先使用用户已通过验证的版本。
 */
export const DEFAULT_CTRL_UNIT_CODE = `// ET-16 控制译码单元参考实现
NOT u_not;
DMUX8 u_dec;
AND u_op0;
OR u_op1, u_op2, u_rw0, u_rw1;

inst[11:10] -> rd;
inst[9:8]   -> rs1;
inst[7:6]   -> rs2;
sext(inst[7:0], 16) -> imm16;

inst[15] -> u_not.in, u_dec.in, u_op1.in1, u_op2.in1;
inst[14:12] -> u_dec.sel;

u_not.out -> u_op0.in1, u_rw0.in1;
inst[12] -> u_op0.in2;
inst[13] -> u_op1.in2;
inst[14] -> u_op2.in2;

u_op0.out -> alu_op[0];
u_op1.out -> alu_op[1];
u_op2.out -> alu_op[2];

u_dec.out1 -> u_rw0.in2, wb_sel[1];
u_dec.out2 -> u_rw1.in2, wb_sel[0];
u_rw0.out  -> u_rw1.in1;
u_rw1.out  -> reg_wen;

u_dec.out3 -> mem_wen;
u_dec.out4 -> jmp_uncond;
u_dec.out5 -> jmp_zero;
u_dec.out6 -> jmp_neg;
`;
