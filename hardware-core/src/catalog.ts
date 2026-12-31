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
 * 内置默认 CTRL_UNIT 结构级 Verilog 实现，仅在未提供用户自定义 CTRL_UNIT 代码时
 * 用于单元测试或独立仿真 CPU_ET16。服务端提交 CPU_ET16 时优先使用用户已通过验证的版本。
 */
export const DEFAULT_CTRL_UNIT_CODE = `module CTRL_UNIT (
  input [15:0] inst,
  output [1:0] rd,
  output [1:0] rs1,
  output [1:0] rs2,
  output [2:0] alu_op,
  output [15:0] imm16,
  output reg_wen,
  output [1:0] wb_sel,
  output mem_wen,
  output jmp_uncond,
  output jmp_zero,
  output jmp_neg
);
  wire op3, not_op3;
  wire d0, d1, d2, d3, d4, d5, d6, d7;
  wire r_or_ldi;

  assign rd    = inst[11:10];
  assign rs1   = inst[9:8];
  assign rs2   = inst[7:6];
  assign imm16 = {{8{inst[7]}}, inst[7:0]};
  assign op3   = inst[15];

  NOT u_not_op3 (.a(op3), .y(not_op3));

  // opcode[3] == 1 时的 8 路译码：LDI, LD, ST, JMP, JZ, JN, NOP, NOP
  DMUX8 u_dec (
    .d(op3),
    .sel(inst[14:12]),
    .y0(d0),
    .y1(d1),
    .y2(d2),
    .y3(d3),
    .y4(d4),
    .y5(d5),
    .y6(d6),
    .y7(d7)
  );

  // op3 == 0 时 alu_op = inst[14:12]；op3 == 1 时 alu_op = 3'b110 (PASS_A)
  AND u_op0 (.a(not_op3), .b(inst[12]), .y(alu_op[0]));
  OR  u_op1 (.a(op3), .b(inst[13]), .y(alu_op[1]));
  OR  u_op2 (.a(op3), .b(inst[14]), .y(alu_op[2]));

  // reg_wen = (~op3) | LDI | LD
  OR u_rw0 (.a(not_op3), .b(d0), .y(r_or_ldi));
  OR u_rw1 (.a(r_or_ldi), .b(d1), .y(reg_wen));

  // wb_sel: 00=ALU, 01=MEM (LD), 10=IMM (LDI)
  assign wb_sel[0]  = d1;
  assign wb_sel[1]  = d0;
  assign mem_wen    = d2;
  assign jmp_uncond = d3;
  assign jmp_zero   = d4;
  assign jmp_neg    = d5;
endmodule
`;
