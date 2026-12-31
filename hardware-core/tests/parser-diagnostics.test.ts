import { describe, expect, it } from "vitest";
import { parseDesign, verifyDesign } from "../src/index.js";

describe("Structural Verilog (ET-HDL) parser & Chinese diagnostics", () => {
  it("reports missing semicolon and missing endmodule", () => {
    const noSemi = parseDesign(`module NOT (input a, output y)
  assign y = a;
endmodule`);
    expect(noSemi.diagnostics.some((d) => d.code === "MISSING_SEMICOLON" && d.line === 2)).toBe(true);

    const noEnd = parseDesign(`module NOT (input a, output y);
  assign y = a;`);
    expect(noEnd.diagnostics.some((d) => d.code === "MISSING_ENDMODULE")).toBe(true);
  });

  it("reports duplicate identifier across ports and wires", () => {
    const res = parseDesign(`module M (input a, output a);
  assign a = 1'b0;
endmodule`);
    expect(res.diagnostics.some((d) => d.code === "DUPLICATE_ID" && d.line === 1)).toBe(true);
  });

  it("rejects ascending or unsized bus width declarations", () => {
    const asc = parseDesign(`module M (input [0:7] a, output [7:0] y);
  assign y = a;
endmodule`);
    expect(asc.diagnostics.some((d) => d.code === "INVALID_BUS_WIDTH")).toBe(true);

    const single = parseDesign(`module M (input [8] a, output [7:0] y);
  assign y = a;
endmodule`);
    expect(single.diagnostics.some((d) => d.code === "INVALID_BUS_WIDTH")).toBe(true);
  });

  it("forbids behavioral operators and keywords with helpful Chinese diagnostics", () => {
    const opRes = parseDesign(`module NOT (input a, output y);
  assign y = ~a;
endmodule`);
    const opErr = opRes.diagnostics.find((d) => d.code === "BEHAVIORAL_OP_FORBIDDEN");
    expect(opErr).toBeDefined();
    expect(opErr?.line).toBe(2);

    const binOpRes = parseDesign(`module AND (input a, input b, output y);
  assign y = a & b;
endmodule`);
    expect(binOpRes.diagnostics.some((d) => d.code === "BEHAVIORAL_OP_FORBIDDEN" && d.line === 2)).toBe(true);

    const regRes = parseDesign(`module R (input a, output reg y);
  always a;
endmodule`);
    expect(regRes.diagnostics.some((d) => d.code === "BEHAVIORAL_CONSTRUCT_FORBIDDEN")).toBe(true);
  });

  it("distinguishes unknown vs locked part types", () => {
    const unknown = verifyDesign(
      "NOT",
      `module NOT (input a, output y);\n  FOOBAR u0 (.a(a), .y(y));\nendmodule`,
    );
    expect(unknown.diagnostics.some((d) => d.code === "UNKNOWN_PART_TYPE" && d.line === 2)).toBe(true);

    const locked = verifyDesign(
      "NOT",
      `module NOT (input a, output y);\n  AND u0 (.a(a), .b(a), .y(y));\nendmodule`,
      { completedKeys: [] },
    );
    const err = locked.diagnostics.find((d) => d.code === "LOCKED_PART_TYPE");
    expect(err).toBeDefined();
    expect(err?.line).toBe(2);
    expect(err?.messageZh).toContain("尚未解锁");
  });

  it("reports unknown pin, direction error, duplicate port connection, multi-driver, and undriven wire", () => {
    const badPin = parseDesign(
      `module M (input a, output y);\n  NAND u0 (.nope(a), .y(y));\nendmodule`,
    );
    expect(badPin.diagnostics.some((d) => d.code === "UNKNOWN_PIN")).toBe(true);

    const wrongDir = parseDesign(
      `module M (input a, output y);\n  NAND u0 (.a(y), .b(a), .y(a));\nendmodule`,
    );
    expect(wrongDir.diagnostics.some((d) => d.code === "WRONG_PIN_DIRECTION")).toBe(true);

    const dupConn = parseDesign(
      `module M (input a, output y);\n  NAND u0 (.a(a), .a(a), .b(a), .y(y));\nendmodule`,
    );
    expect(dupConn.diagnostics.some((d) => d.code === "DUPLICATE_PORT_CONN")).toBe(true);

    const multi = parseDesign(
      `module M (input a, input b, output y);\n  assign y = a;\n  assign y = b;\nendmodule`,
    );
    const md = multi.diagnostics.find((d) => d.code === "MULTI_DRIVER");
    expect(md).toBeDefined();
    expect(md?.messageZh).toContain("第 2 行");

    const undriven = parseDesign(
      `module M (input a, output y);\n  wire floating;\n  assign y = floating;\nendmodule`,
    );
    expect(undriven.diagnostics.some((d) => d.code === "UNDRIVEN_WIRE")).toBe(true);
  });

  it("detects wire cycles and illegal combinational cycles while allowing sequential feedback", () => {
    const wireCycle = parseDesign(
      `module M (input a, output y);\n  wire w1, w2;\n  assign w1 = w2;\n  assign w2 = w1;\n  assign y = w1;\nendmodule`,
    );
    expect(wireCycle.diagnostics.some((d) => d.code === "COMBINATIONAL_CYCLE")).toBe(true);

    const combCycle = parseDesign(
      `module M (input a, output y);\n  wire t1, t2;\n  NAND u1 (.a(a), .b(t2), .y(t1));\n  NAND u2 (.a(t1), .b(t1), .y(t2));\n  assign y = t2;\nendmodule`,
    );
    expect(combCycle.diagnostics.some((d) => d.code === "COMBINATIONAL_CYCLE")).toBe(true);

    const seqOk = parseDesign(
      `module REG1 (input d, input wen, output q);\n  wire cur, nxt;\n  MUX2 u_m (.d0(cur), .d1(d), .sel(wen), .y(nxt));\n  DFF  u_d (.d(nxt), .q(cur));\n  assign q = cur;\nendmodule`,
      { allowAllDevices: true },
    );
    expect(seqOk.diagnostics).toHaveLength(0);
    expect(seqOk.isSequential).toBe(true);
  });

  it("supports concatenation, replication, sized literals, and zero-extension", () => {
    const res = parseDesign(
      `module M (input [7:0] imm, output [15:0] ext, output [7:0] lit, output [15:0] z);\n  assign ext = {{8{imm[7]}}, imm[7:0]};\n  assign lit = 8'b1010_0101;\n  assign z   = 0;\nendmodule`,
    );
    expect(res.diagnostics).toHaveLength(0);
    expect(res.wires.length).toBe(16 + 8 + 16);
    expect(res.wires.find((w) => w.end === "ext[15]")?.start).toBe("imm[7]");
    expect(res.wires.find((w) => w.end === "lit[0]")?.start).toBe("1");
    expect(res.wires.find((w) => w.end === "lit[1]")?.start).toBe("0");
  });

  it("reports width mismatch, interface mismatch, and max code length", () => {
    const mismatch = parseDesign(
      `module M (input [3:0] a, output [1:0] y);\n  assign y = a;\nendmodule`,
    );
    expect(mismatch.diagnostics.some((d) => d.code === "BUS_WIDTH_MISMATCH")).toBe(true);

    const iface = verifyDesign(
      "NOT",
      `module NOT (input x, output y);\n  NAND u0 (.a(x), .b(x), .y(y));\nendmodule`,
    );
    expect(iface.diagnostics.some((d) => d.code === "IFACE_MISMATCH")).toBe(true);

    const huge = "module M(input a, output b); assign b = a; endmodule\n" + "//".padEnd(70000, "x");
    const bigRes = verifyDesign("NOT", huge);
    expect(bigRes.diagnostics.some((d) => d.code === "CODE_TOO_LONG")).toBe(true);
  });
});
