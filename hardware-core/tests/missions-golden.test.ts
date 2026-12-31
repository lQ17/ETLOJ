import { describe, expect, it } from "vitest";
import {
  computeNandCounts,
  computeProgression,
  DOCS,
  MISSIONS,
  TEST_SUITES,
  verifyDesign,
} from "../src/index.js";

const SOLUTIONS: Record<string, string> = {
  LAB0_START: `NAND n1;
in1 -> n1.in1; in2 -> n1.in2;
n1.out -> out1;
[in1, in2] -> out2;`,

  NOT: `NAND n1;
in -> n1.in1, n1.in2;
n1.out -> out;`,

  AND: `NAND n1;
NOT inv;
in1 -> n1.in1; in2 -> n1.in2;
n1.out -> inv.in;
inv.out -> out;`,

  OR: `NOT i1, i2;
NAND n1;
in1 -> i1.in; in2 -> i2.in;
i1.out -> n1.in1; i2.out -> n1.in2;
n1.out -> out;`,

  XOR: `NAND n0, n1, n2, n3;
in1 -> n0.in1, n1.in1;
in2 -> n0.in2, n2.in2;
n0.out -> n1.in2, n2.in1;
n1.out -> n3.in1;
n2.out -> n3.in2;
n3.out -> out;`,

  NOT8: `NOT u0, u1, u2, u3, u4, u5, u6, u7;
in[0] -> u0.in; u0.out -> out[0];
in[1] -> u1.in; u1.out -> out[1];
in[2] -> u2.in; u2.out -> out[2];
in[3] -> u3.in; u3.out -> out[3];
in[4] -> u4.in; u4.out -> out[4];
in[5] -> u5.in; u5.out -> out[5];
in[6] -> u6.in; u6.out -> out[6];
in[7] -> u7.in; u7.out -> out[7];`,

  AND8: `AND u0, u1, u2, u3, u4, u5, u6, u7;
in1[0] -> u0.in1; in2[0] -> u0.in2; u0.out -> out[0];
in1[1] -> u1.in1; in2[1] -> u1.in2; u1.out -> out[1];
in1[2] -> u2.in1; in2[2] -> u2.in2; u2.out -> out[2];
in1[3] -> u3.in1; in2[3] -> u3.in2; u3.out -> out[3];
in1[4] -> u4.in1; in2[4] -> u4.in2; u4.out -> out[4];
in1[5] -> u5.in1; in2[5] -> u5.in2; u5.out -> out[5];
in1[6] -> u6.in1; in2[6] -> u6.in2; u6.out -> out[6];
in1[7] -> u7.in1; in2[7] -> u7.in2; u7.out -> out[7];`,

  OR8_REDUCE: `OR p0, p1, p2, p3, q0, q1, top;
in[0] -> p0.in1; in[1] -> p0.in2;
in[2] -> p1.in1; in[3] -> p1.in2;
in[4] -> p2.in1; in[5] -> p2.in2;
in[6] -> p3.in1; in[7] -> p3.in2;
p0.out -> q0.in1; p1.out -> q0.in2;
p2.out -> q1.in1; p3.out -> q1.in2;
q0.out -> top.in1; q1.out -> top.in2;
top.out -> out;`,

  MUX2: `NOT inv;
AND a0, a1;
OR top;
sel -> inv.in, a1.in2;
in1 -> a0.in1; inv.out -> a0.in2;
in2 -> a1.in1;
a0.out -> top.in1; a1.out -> top.in2;
top.out -> out;`,

  DMUX2: `NOT inv;
AND a0, a1;
sel -> inv.in, a1.in2;
in -> a0.in1, a1.in1;
inv.out -> a0.in2;
a0.out -> out1;
a1.out -> out2;`,

  MUX4: `MUX2 lo, hi, top;
in1 -> lo.in1; in2 -> lo.in2;
in3 -> hi.in1; in4 -> hi.in2;
sel[0] -> lo.sel, hi.sel;
lo.out -> top.in1; hi.out -> top.in2;
sel[1] -> top.sel;
top.out -> out;`,

  DMUX4: `DMUX2 top, lo, hi;
in -> top.in; sel[1] -> top.sel;
top.out1 -> lo.in; top.out2 -> hi.in;
sel[0] -> lo.sel, hi.sel;
lo.out1 -> out1; lo.out2 -> out2;
hi.out1 -> out3; hi.out2 -> out4;`,

  HALF_ADD: `XOR ux; AND ua;
in1 -> ux.in1, ua.in1;
in2 -> ux.in2, ua.in2;
ux.out -> sum;
ua.out -> carry;`,

  FULL_ADD: `HALF_ADD h1, h2;
OR o;
in1 -> h1.in1; in2 -> h1.in2;
h1.sum -> h2.in1; cin -> h2.in2;
h2.sum -> sum;
h1.carry -> o.in1; h2.carry -> o.in2;
o.out -> cout;`,

  ADD8: `FULL_ADD f0, f1, f2, f3, f4, f5, f6, f7;
in1[0] -> f0.in1; in2[0] -> f0.in2; cin -> f0.cin; f0.sum -> sum[0]; f0.cout -> f1.cin;
in1[1] -> f1.in1; in2[1] -> f1.in2; f1.sum -> sum[1]; f1.cout -> f2.cin;
in1[2] -> f2.in1; in2[2] -> f2.in2; f2.sum -> sum[2]; f2.cout -> f3.cin;
in1[3] -> f3.in1; in2[3] -> f3.in2; f3.sum -> sum[3]; f3.cout -> f4.cin;
in1[4] -> f4.in1; in2[4] -> f4.in2; f4.sum -> sum[4]; f4.cout -> f5.cin;
in1[5] -> f5.in1; in2[5] -> f5.in2; f5.sum -> sum[5]; f5.cout -> f6.cin;
in1[6] -> f6.in1; in2[6] -> f6.in2; f6.sum -> sum[6]; f6.cout -> f7.cin;
in1[7] -> f7.in1; in2[7] -> f7.in2; f7.sum -> sum[7]; f7.cout -> cout;`,

  ALU8: `ADD8 add, sub, inc;
NOT8 nb, n_out;
AND8 u_and;
OR8  u_or;
XOR8 u_xor;
MUX8_8 mux;
OR8_REDUCE orz;
NOT nzf;

in1 -> add.in1, sub.in1, u_and.in1, u_or.in1, u_xor.in1, n_out.in, mux.in7, inc.in1;
in2 -> add.in2, nb.in, u_and.in2, u_or.in2, u_xor.in2;
0 -> add.cin, inc.in2;
1 -> sub.cin, inc.cin;
nb.out -> sub.in2;

add.sum   -> mux.in1;
sub.sum   -> mux.in2;
u_and.out -> mux.in3;
u_or.out  -> mux.in4;
u_xor.out -> mux.in5;
n_out.out -> mux.in6;
inc.sum   -> mux.in8;
op        -> mux.sel;

mux.out    -> out, orz.in;
orz.out    -> nzf.in;
nzf.out    -> zf;
mux.out[7] -> nf;`,

  REG1: `MUX2 m;
DFF f;
f.out -> m.in1, out;
in   -> m.in2;
load -> m.sel;
m.out -> f.in;`,

  REG8: `REG1 r0, r1, r2, r3, r4, r5, r6, r7;
load -> r0.load, r1.load, r2.load, r3.load, r4.load, r5.load, r6.load, r7.load;
in[0] -> r0.in; r0.out -> out[0];
in[1] -> r1.in; r1.out -> out[1];
in[2] -> r2.in; r2.out -> out[2];
in[3] -> r3.in; r3.out -> out[3];
in[4] -> r4.in; r4.out -> out[4];
in[5] -> r5.in; r5.out -> out[5];
in[6] -> r6.in; r6.out -> out[6];
in[7] -> r7.in; r7.out -> out[7];`,

  RAM8: `DMUX8 dm;
REG16 r0, r1, r2, r3, r4, r5, r6, r7;
MUX8_16 mx;

load -> dm.in;
addr -> dm.sel, mx.sel;
in -> r0.in, r1.in, r2.in, r3.in, r4.in, r5.in, r6.in, r7.in;

dm.out1 -> r0.load; dm.out2 -> r1.load; dm.out3 -> r2.load; dm.out4 -> r3.load;
dm.out5 -> r4.load; dm.out6 -> r5.load; dm.out7 -> r6.load; dm.out8 -> r7.load;

r0.out -> mx.in1; r1.out -> mx.in2; r2.out -> mx.in3; r3.out -> mx.in4;
r4.out -> mx.in5; r5.out -> mx.in6; r6.out -> mx.in7; r7.out -> mx.in8;
mx.out -> out;`,

  PC16: `ADD16 inc;
MUX2_16 m_load, m_rst;
REG16 r;

r.out -> inc.in1, out;
0 -> inc.in2, m_rst.in2;
1 -> inc.cin, r.load;

inc.sum -> m_load.in1;
in      -> m_load.in2;
load    -> m_load.sel;

m_load.out -> m_rst.in1;
rst        -> m_rst.sel;

m_rst.out -> r.in;`,

  REGFILE4: `DMUX4 dm;
REG16 r0, r1, r2, r3;
MUX4_16 m1, m2;

load -> dm.in;
waddr -> dm.sel;
in -> r0.in, r1.in, r2.in, r3.in;

dm.out1 -> r0.load; dm.out2 -> r1.load; dm.out3 -> r2.load; dm.out4 -> r3.load;
r0.out -> m1.in1, m2.in1;
r1.out -> m1.in2, m2.in2;
r2.out -> m1.in3, m2.in3;
r3.out -> m1.in4, m2.in4;

raddr1 -> m1.sel; raddr2 -> m2.sel;
m1.out -> out1; m2.out -> out2;`,

  CTRL_UNIT: `NOT u_not;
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
u_dec.out6 -> jmp_neg;`,

  CPU_ET16: `CTRL_UNIT ctrl;
REGFILE4  rf;
ALU16     alu;
MUX4_16   wb;
MUX2_16   tgt;
AND       a_jz, a_jn;
OR        o_cond, o_load;
PC16      p;

inst -> ctrl.inst;
ctrl.rs1 -> rf.raddr1;
ctrl.rs2 -> rf.raddr2;
ctrl.rd  -> rf.waddr;
ctrl.reg_wen -> rf.load;

rf.out1 -> alu.in1, mem_addr, tgt.in2;
rf.out2 -> alu.in2, mem_wdata, tgt.in1;
ctrl.alu_op -> alu.op;

alu.out -> wb.in1;
mem_rdata -> wb.in2;
ctrl.imm16 -> wb.in3;
0 -> wb.in4;
ctrl.wb_sel -> wb.sel;
wb.out -> rf.in;

ctrl.mem_wen -> mem_wen;

ctrl.jmp_zero -> a_jz.in1;
alu.zf -> a_jz.in2;
ctrl.jmp_neg -> a_jn.in1;
alu.nf -> a_jn.in2;
a_jz.out -> o_cond.in1;
a_jn.out -> o_cond.in2;
ctrl.jmp_uncond -> o_load.in1, tgt.sel;
o_cond.out -> o_load.in2;

tgt.out -> p.in;
o_load.out -> p.load;
rst -> p.rst;
p.out -> pc;`,
};

describe("ET-16 original curriculum & golden C++-style wire syntax verification", () => {
  it("contains 46 catalog entries (1 tutorial + 22 tasks + 2 primitives + 21 derived), 9 docs, and 23 test suites", () => {
    expect(MISSIONS.length).toBe(46);
    expect(DOCS.length).toBe(9);
    expect(Object.keys(TEST_SUITES).length).toBe(23);
  });

  it("passes all 23 playable missions end-to-end respecting progressive unlocks and exact NAND formulas", () => {
    const completed: string[] = [];
    const bestNands: Record<string, number> = {};
    const bestCodes: Record<string, string> = {};

    const order = [
      "LAB0_START",
      "NOT", "AND", "OR", "XOR", "NOT8", "AND8", "OR8_REDUCE",
      "MUX2", "DMUX2", "MUX4", "DMUX4", "HALF_ADD", "FULL_ADD", "ADD8", "ALU8",
      "REG1", "REG8", "RAM8", "PC16", "REGFILE4",
      "CTRL_UNIT", "CPU_ET16",
    ];

    for (const key of order) {
      const res = verifyDesign(key, SOLUTIONS[key], {
        completedKeys: completed,
        userBestNands: bestNands,
        userBestCodes: bestCodes,
      });
      expect(
        res.compiled,
        `${key} should compile: ${res.diagnostics.map((d) => d.messageZh).join("; ")}`,
      ).toBe(true);
      expect(
        res.passed,
        `${key} failed ${res.failedTests}/${res.totalTests}: ${JSON.stringify(res.testResults.find((r) => !r.passed))}`,
      ).toBe(true);
      completed.push(key);
      if (res.nandCount !== null) bestNands[key] = res.nandCount;
      bestCodes[key] = SOLUTIONS[key];
    }

    expect(bestNands.NOT).toBe(1);
    expect(bestNands.AND).toBe(2);
    expect(bestNands.OR).toBe(3);
    expect(bestNands.XOR).toBe(4);
    expect(bestNands.NOT8).toBe(8);
    expect(bestNands.AND8).toBe(16);
    expect(bestNands.OR8_REDUCE).toBe(21);
    expect(bestNands.HALF_ADD).toBe(6);
    expect(bestNands.FULL_ADD).toBe(15);
    expect(bestNands.MUX2).toBe(8); // NOT(1) + 2*AND(2) + OR(3)
    expect(bestNands.REG1).toBe(14); // DFF(6) + MUX2(8)

    const counts = computeNandCounts(completed, bestNands);
    expect(counts.NOT16).toBe(counts.NOT8 * 2);
    expect(counts.OR16_REDUCE).toBe(counts.OR8_REDUCE * 2 + counts.OR);
    expect(counts.MUX8_16).toBe(counts.MUX4_16 * 2 + counts.MUX2_16);
    expect(counts.RAM64).toBe(counts.RAM8 * 8 + counts.DMUX8 + counts.MUX8_16);
    expect(counts.RAM4K).toBe(counts.RAM64 * 64 + counts.DMUX8 * 9 + counts.MUX8_16 * 9);

    const prog = computeProgression(completed, bestNands);
    expect(prog.coreCompletedCount).toBe(22);
    expect(prog.coreTotalCount).toBe(22);
    expect(prog.unlockedDeviceTypes).toContain("ALU16");
    expect(prog.unlockedDeviceTypes).toContain("RAM4K");
    expect(prog.unlockedDeviceTypes).toContain("REGFILE4");
    expect(prog.unlockedDocKeys).toContain("STAGE_5_SUMMARY");
  });

  it("rejects wrong logic cleanly with failed row details", () => {
    const res = verifyDesign("NOT", `in -> out;`);
    expect(res.compiled).toBe(true);
    expect(res.passed).toBe(false);
    expect(res.failedTests).toBe(2);
    expect(res.testResults.every((r) => !r.passed && r.mismatchPins.includes("out"))).toBe(true);
  });
});
