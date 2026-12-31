import { describe, expect, it } from "vitest";
import {
  computeNandCounts,
  computeProgression,
  DEFAULT_CTRL_UNIT_CODE,
  DOCS,
  MISSIONS,
  TEST_SUITES,
  verifyDesign,
} from "../src/index.js";

const SOLUTIONS: Record<string, string> = {
  LAB0_START: `module LAB0_START (
  input a,
  input b,
  output y
);
  NAND u0 (.a(a), .b(b), .y(y));
endmodule`,

  NOT: `module NOT (
  input a,
  output y
);
  NAND u0 (.a(a), .b(a), .y(y));
endmodule`,

  AND: `module AND (
  input a,
  input b,
  output y
);
  wire t;
  NAND u0 (.a(a), .b(b), .y(t));
  NOT  u1 (.a(t), .y(y));
endmodule`,

  OR: `module OR (
  input a,
  input b,
  output y
);
  wire na, nb;
  NOT  u0 (.a(a), .y(na));
  NOT  u1 (.a(b), .y(nb));
  NAND u2 (.a(na), .b(nb), .y(y));
endmodule`,

  XOR: `module XOR (
  input a,
  input b,
  output y
);
  wire t0, t1, t2;
  NAND u0 (.a(a), .b(b), .y(t0));
  NAND u1 (.a(a), .b(t0), .y(t1));
  NAND u2 (.a(t0), .b(b), .y(t2));
  NAND u3 (.a(t1), .b(t2), .y(y));
endmodule`,

  NOT8: `module NOT8 (
  input [7:0] a,
  output [7:0] y
);
  NOT u0 (.a(a[0]), .y(y[0]));
  NOT u1 (.a(a[1]), .y(y[1]));
  NOT u2 (.a(a[2]), .y(y[2]));
  NOT u3 (.a(a[3]), .y(y[3]));
  NOT u4 (.a(a[4]), .y(y[4]));
  NOT u5 (.a(a[5]), .y(y[5]));
  NOT u6 (.a(a[6]), .y(y[6]));
  NOT u7 (.a(a[7]), .y(y[7]));
endmodule`,

  AND8: `module AND8 (
  input [7:0] a,
  input [7:0] b,
  output [7:0] y
);
  AND u0 (.a(a[0]), .b(b[0]), .y(y[0]));
  AND u1 (.a(a[1]), .b(b[1]), .y(y[1]));
  AND u2 (.a(a[2]), .b(b[2]), .y(y[2]));
  AND u3 (.a(a[3]), .b(b[3]), .y(y[3]));
  AND u4 (.a(a[4]), .b(b[4]), .y(y[4]));
  AND u5 (.a(a[5]), .b(b[5]), .y(y[5]));
  AND u6 (.a(a[6]), .b(b[6]), .y(y[6]));
  AND u7 (.a(a[7]), .b(b[7]), .y(y[7]));
endmodule`,

  OR8_REDUCE: `module OR8_REDUCE (
  input [7:0] a,
  output y
);
  wire p0, p1, p2, p3, q0, q1;
  OR u0 (.a(a[0]), .b(a[1]), .y(p0));
  OR u1 (.a(a[2]), .b(a[3]), .y(p1));
  OR u2 (.a(a[4]), .b(a[5]), .y(p2));
  OR u3 (.a(a[6]), .b(a[7]), .y(p3));
  OR u4 (.a(p0), .b(p1), .y(q0));
  OR u5 (.a(p2), .b(p3), .y(q1));
  OR u6 (.a(q0), .b(q1), .y(y));
endmodule`,

  MUX2: `module MUX2 (
  input d0,
  input d1,
  input sel,
  output y
);
  wire nsel, t0, t1;
  NOT u0 (.a(sel), .y(nsel));
  AND u1 (.a(d0), .b(nsel), .y(t0));
  AND u2 (.a(d1), .b(sel), .y(t1));
  OR  u3 (.a(t0), .b(t1), .y(y));
endmodule`,

  DMUX2: `module DMUX2 (
  input d,
  input sel,
  output y0,
  output y1
);
  wire nsel;
  NOT u0 (.a(sel), .y(nsel));
  AND u1 (.a(d), .b(nsel), .y(y0));
  AND u2 (.a(d), .b(sel), .y(y1));
endmodule`,

  MUX4: `module MUX4 (
  input d0,
  input d1,
  input d2,
  input d3,
  input [1:0] sel,
  output y
);
  wire lo, hi;
  MUX2 u0 (.d0(d0), .d1(d1), .sel(sel[0]), .y(lo));
  MUX2 u1 (.d0(d2), .d1(d3), .sel(sel[0]), .y(hi));
  MUX2 u2 (.d0(lo), .d1(hi), .sel(sel[1]), .y(y));
endmodule`,

  DMUX4: `module DMUX4 (
  input d,
  input [1:0] sel,
  output y0,
  output y1,
  output y2,
  output y3
);
  wire lo, hi;
  DMUX2 u0 (.d(d), .sel(sel[1]), .y0(lo), .y1(hi));
  DMUX2 u1 (.d(lo), .sel(sel[0]), .y0(y0), .y1(y1));
  DMUX2 u2 (.d(hi), .sel(sel[0]), .y0(y2), .y1(y3));
endmodule`,

  HALF_ADD: `module HALF_ADD (
  input a,
  input b,
  output sum,
  output carry
);
  XOR u0 (.a(a), .b(b), .y(sum));
  AND u1 (.a(a), .b(b), .y(carry));
endmodule`,

  FULL_ADD: `module FULL_ADD (
  input a,
  input b,
  input cin,
  output sum,
  output cout
);
  wire s1, c1, c2;
  HALF_ADD u0 (.a(a), .b(b), .sum(s1), .carry(c1));
  HALF_ADD u1 (.a(s1), .b(cin), .sum(sum), .carry(c2));
  OR       u2 (.a(c1), .b(c2), .y(cout));
endmodule`,

  ADD8: `module ADD8 (
  input [7:0] a,
  input [7:0] b,
  input cin,
  output [7:0] sum,
  output cout
);
  wire c0, c1, c2, c3, c4, c5, c6;
  FULL_ADD u0 (.a(a[0]), .b(b[0]), .cin(cin), .sum(sum[0]), .cout(c0));
  FULL_ADD u1 (.a(a[1]), .b(b[1]), .cin(c0),  .sum(sum[1]), .cout(c1));
  FULL_ADD u2 (.a(a[2]), .b(b[2]), .cin(c1),  .sum(sum[2]), .cout(c2));
  FULL_ADD u3 (.a(a[3]), .b(b[3]), .cin(c2),  .sum(sum[3]), .cout(c3));
  FULL_ADD u4 (.a(a[4]), .b(b[4]), .cin(c3),  .sum(sum[4]), .cout(c4));
  FULL_ADD u5 (.a(a[5]), .b(b[5]), .cin(c4),  .sum(sum[5]), .cout(c5));
  FULL_ADD u6 (.a(a[6]), .b(b[6]), .cin(c5),  .sum(sum[6]), .cout(c6));
  FULL_ADD u7 (.a(a[7]), .b(b[7]), .cin(c6),  .sum(sum[7]), .cout(cout));
endmodule`,

  ALU8: `module ALU8 (
  input [7:0] a,
  input [7:0] b,
  input [2:0] op,
  output [7:0] y,
  output zf,
  output nf
);
  wire [7:0] not_a, not_b, add_y, sub_y, and_y, or_y, xor_y, inc_y, res;
  wire any_nz;

  NOT8 u_na (.a(a), .y(not_a));
  NOT8 u_nb (.a(b), .y(not_b));

  ADD8 u_add (.a(a), .b(b),     .cin(1'b0), .sum(add_y), .cout());
  ADD8 u_sub (.a(a), .b(not_b), .cin(1'b1), .sum(sub_y), .cout());
  ADD8 u_inc (.a(a), .b(8'd0),  .cin(1'b1), .sum(inc_y), .cout());

  AND8 u_and (.a(a), .b(b), .y(and_y));
  OR8  u_or  (.a(a), .b(b), .y(or_y));
  XOR8 u_xor (.a(a), .b(b), .y(xor_y));

  MUX8_8 u_mux (
    .d0(add_y),
    .d1(sub_y),
    .d2(and_y),
    .d3(or_y),
    .d4(xor_y),
    .d5(not_a),
    .d6(a),
    .d7(inc_y),
    .sel(op),
    .y(res)
  );

  assign y  = res;
  assign nf = res[7];
  OR8_REDUCE u_or_red (.a(res), .y(any_nz));
  NOT        u_zf     (.a(any_nz), .y(zf));
endmodule`,

  REG1: `module REG1 (
  input d,
  input wen,
  output q
);
  wire q_cur, next_d;
  MUX2 u_mux (.d0(q_cur), .d1(d), .sel(wen), .y(next_d));
  DFF  u_dff (.d(next_d), .q(q_cur));
  assign q = q_cur;
endmodule`,

  REG8: `module REG8 (
  input [7:0] d,
  input wen,
  output [7:0] q
);
  REG1 u0 (.d(d[0]), .wen(wen), .q(q[0]));
  REG1 u1 (.d(d[1]), .wen(wen), .q(q[1]));
  REG1 u2 (.d(d[2]), .wen(wen), .q(q[2]));
  REG1 u3 (.d(d[3]), .wen(wen), .q(q[3]));
  REG1 u4 (.d(d[4]), .wen(wen), .q(q[4]));
  REG1 u5 (.d(d[5]), .wen(wen), .q(q[5]));
  REG1 u6 (.d(d[6]), .wen(wen), .q(q[6]));
  REG1 u7 (.d(d[7]), .wen(wen), .q(q[7]));
endmodule`,

  RAM8: `module RAM8 (
  input [15:0] wdata,
  input [2:0] addr,
  input wen,
  output [15:0] rdata
);
  wire w0, w1, w2, w3, w4, w5, w6, w7;
  wire [15:0] q0, q1, q2, q3, q4, q5, q6, q7;

  DMUX8 u_dmux (
    .d(wen), .sel(addr),
    .y0(w0), .y1(w1), .y2(w2), .y3(w3),
    .y4(w4), .y5(w5), .y6(w6), .y7(w7)
  );

  REG16 r0 (.d(wdata), .wen(w0), .q(q0));
  REG16 r1 (.d(wdata), .wen(w1), .q(q1));
  REG16 r2 (.d(wdata), .wen(w2), .q(q2));
  REG16 r3 (.d(wdata), .wen(w3), .q(q3));
  REG16 r4 (.d(wdata), .wen(w4), .q(q4));
  REG16 r5 (.d(wdata), .wen(w5), .q(q5));
  REG16 r6 (.d(wdata), .wen(w6), .q(q6));
  REG16 r7 (.d(wdata), .wen(w7), .q(q7));

  MUX8_16 u_mux (
    .d0(q0), .d1(q1), .d2(q2), .d3(q3),
    .d4(q4), .d5(q5), .d6(q6), .d7(q7),
    .sel(addr), .y(rdata)
  );
endmodule`,

  PC16: `module PC16 (
  input [15:0] target,
  input load,
  input rst,
  output [15:0] pc
);
  wire [15:0] cur, inc, after_load, next_pc;
  ADD16   u_inc   (.a(cur), .b(16'h0000), .cin(1'b1), .sum(inc), .cout());
  MUX2_16 u_load  (.d0(inc), .d1(target), .sel(load), .y(after_load));
  MUX2_16 u_rst   (.d0(after_load), .d1(16'h0000), .sel(rst), .y(next_pc));
  REG16   u_reg   (.d(next_pc), .wen(1'b1), .q(cur));
  assign pc = cur;
endmodule`,

  REGFILE4: `module REGFILE4 (
  input [1:0] raddr1,
  input [1:0] raddr2,
  input [1:0] waddr,
  input [15:0] wdata,
  input wen,
  output [15:0] rdata1,
  output [15:0] rdata2
);
  wire w0, w1, w2, w3;
  wire [15:0] q0, q1, q2, q3;

  DMUX4 u_dm (.d(wen), .sel(waddr), .y0(w0), .y1(w1), .y2(w2), .y3(w3));
  REG16 r0 (.d(wdata), .wen(w0), .q(q0));
  REG16 r1 (.d(wdata), .wen(w1), .q(q1));
  REG16 r2 (.d(wdata), .wen(w2), .q(q2));
  REG16 r3 (.d(wdata), .wen(w3), .q(q3));

  MUX4_16 u_m1 (.d0(q0), .d1(q1), .d2(q2), .d3(q3), .sel(raddr1), .y(rdata1));
  MUX4_16 u_m2 (.d0(q0), .d1(q1), .d2(q2), .d3(q3), .sel(raddr2), .y(rdata2));
endmodule`,

  CTRL_UNIT: DEFAULT_CTRL_UNIT_CODE,

  CPU_ET16: `module CPU_ET16 (
  input [15:0] inst,
  input [15:0] mem_rdata,
  input rst,
  output [15:0] pc,
  output [15:0] mem_addr,
  output [15:0] mem_wdata,
  output mem_wen
);
  wire [1:0] rd, rs1, rs2, wb_sel;
  wire [2:0] alu_op;
  wire [15:0] imm16, rdata1, rdata2, alu_y, wb_data, pc_target;
  wire reg_wen, jmp_uncond, jmp_zero, jmp_neg;
  wire zf, nf, take_jz, take_jn, take_cond, pc_load;

  CTRL_UNIT u_ctrl (
    .inst(inst),
    .rd(rd),
    .rs1(rs1),
    .rs2(rs2),
    .alu_op(alu_op),
    .imm16(imm16),
    .reg_wen(reg_wen),
    .wb_sel(wb_sel),
    .mem_wen(mem_wen),
    .jmp_uncond(jmp_uncond),
    .jmp_zero(jmp_zero),
    .jmp_neg(jmp_neg)
  );

  REGFILE4 u_rf (
    .raddr1(rs1),
    .raddr2(rs2),
    .waddr(rd),
    .wdata(wb_data),
    .wen(reg_wen),
    .rdata1(rdata1),
    .rdata2(rdata2)
  );

  ALU16 u_alu (
    .a(rdata1),
    .b(rdata2),
    .op(alu_op),
    .y(alu_y),
    .zf(zf),
    .nf(nf)
  );

  MUX4_16 u_wb (
    .d0(alu_y),
    .d1(mem_rdata),
    .d2(imm16),
    .d3(16'h0000),
    .sel(wb_sel),
    .y(wb_data)
  );

  assign mem_addr  = rdata1;
  assign mem_wdata = rdata2;

  AND u_jz (.a(jmp_zero), .b(zf), .y(take_jz));
  AND u_jn (.a(jmp_neg),  .b(nf), .y(take_jn));
  OR  u_c0 (.a(take_jz),  .b(take_jn), .y(take_cond));
  OR  u_ld (.a(jmp_uncond), .b(take_cond), .y(pc_load));

  MUX2_16 u_tgt (.d0(rdata2), .d1(rdata1), .sel(jmp_uncond), .y(pc_target));

  PC16 u_pc (.target(pc_target), .load(pc_load), .rst(rst), .pc(pc));
endmodule`,
};

describe("ET-16 original curriculum & golden structural Verilog verification", () => {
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
    const res = verifyDesign(
      "NOT",
      `module NOT (input a, output y);\n  assign y = a;\nendmodule`,
    );
    expect(res.compiled).toBe(true);
    expect(res.passed).toBe(false);
    expect(res.failedTests).toBe(2);
    expect(res.testResults.every((r) => !r.passed && r.mismatchPins.includes("y"))).toBe(true);
  });
});
