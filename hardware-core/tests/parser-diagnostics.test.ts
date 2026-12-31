import { describe, expect, it } from "vitest";
import { parseDesign, verifyDesign } from "../src/index.js";

describe("C++-style wire syntax parser & Chinese diagnostics", () => {
  it("requires semicolons at the end of every declaration and wire statement", () => {
    const noSemiDecl = verifyDesign("NOT", `NAND n1\nin -> n1.in1, n1.in2;\nn1.out -> out;`);
    expect(noSemiDecl.compiled).toBe(false);
    expect(noSemiDecl.diagnostics.some((d) => d.code === "MISSING_SEMICOLON" && d.line === 1)).toBe(true);

    const noSemiWire = verifyDesign("NOT", `NAND n1;\nin -> n1.in1, n1.in2\nn1.out -> out;`);
    expect(noSemiWire.compiled).toBe(false);
    expect(noSemiWire.diagnostics.some((d) => d.code === "MISSING_SEMICOLON" && d.line === 2)).toBe(true);

    const noSemiLast = verifyDesign("NOT", `NAND n1;\nin -> n1.in1, n1.in2;\nn1.out -> out`);
    expect(noSemiLast.compiled).toBe(false);
    expect(noSemiLast.diagnostics.some((d) => d.code === "MISSING_SEMICOLON" && d.line === 3)).toBe(true);

    // Multi-line statement terminated by ';' is valid
    const multiLine = verifyDesign("NOT", `NAND n1;\nin ->\n  n1.in1,\n  n1.in2;\nn1.out -> out\n;`);
    expect(multiLine.compiled).toBe(true);
    expect(multiLine.passed).toBe(true);
  });

  it("supports multiple statements per line, comma fan-out, and wiring before declaration", () => {
    const res = verifyDesign(
      "AND",
      `NAND n1; NOT inv;
in1 -> n1.in1; in2 -> n1.in2;
n1.out -> inv.in; inv.out -> out;`,
      { allowAllDevices: true },
    );
    expect(res.compiled).toBe(true);
    expect(res.passed).toBe(true);

    const beforeDecl = verifyDesign("NOT", `in -> n1.in1, n1.in2; n1.out -> out; NAND n1;`);
    expect(beforeDecl.compiled).toBe(true);
    expect(beforeDecl.passed).toBe(true);
  });

  it("reports empty design and undriven outputs", () => {
    const empty = verifyDesign("NOT", `// 只有注释\n`);
    expect(empty.compiled).toBe(false);
    expect(empty.diagnostics.some((d) => d.code === "EMPTY_DESIGN")).toBe(true);

    const missingOut = verifyDesign(
      "HALF_ADD",
      `XOR x; in1 -> x.in1; in2 -> x.in2; x.out -> sum;`,
      { allowAllDevices: true },
    );
    expect(missingOut.compiled).toBe(false);
    expect(missingOut.diagnostics.some((d) => d.code === "UNDRIVEN_OUTPUT" && d.messageZh.includes("carry"))).toBe(true);
  });

  it("forbids '=', chained arrows, behavioral ops/keywords, and deprecated keywords", () => {
    const eqRes = verifyDesign("NOT", `out = NAND(in, in);`);
    expect(eqRes.diagnostics.some((d) => d.code === "ASSIGN_SYNTAX_FORBIDDEN")).toBe(true);

    const chainRes = verifyDesign("NOT", `NAND n1; in -> n1.in1 -> out;`);
    expect(chainRes.diagnostics.some((d) => d.code === "CHAINED_ARROW")).toBe(true);

    const opRes = verifyDesign("NOT", `~in -> out;`);
    expect(opRes.diagnostics.some((d) => d.code === "BEHAVIORAL_OP_FORBIDDEN" && d.line === 1)).toBe(true);

    const binOpRes = verifyDesign("AND", `in1 & in2 -> out;`);
    expect(binOpRes.diagnostics.some((d) => d.code === "BEHAVIORAL_OP_FORBIDDEN" && d.line === 1)).toBe(true);

    const kwRes = verifyDesign("NOT", `if in -> out;`);
    expect(kwRes.diagnostics.some((d) => d.code === "BEHAVIORAL_CONSTRUCT_FORBIDDEN")).toBe(true);

    const verilogRes = verifyDesign("NOT", `module NOT (input a, output y);`);
    expect(verilogRes.diagnostics.some((d) => d.code === "BEHAVIORAL_CONSTRUCT_FORBIDDEN")).toBe(true);
  });

  it("distinguishes unknown vs locked part types and reports duplicate IDs", () => {
    const unknown = verifyDesign("NOT", `FOOBAR u1;`);
    expect(unknown.diagnostics.some((d) => d.code === "UNKNOWN_PART_TYPE" && d.line === 1)).toBe(true);

    const locked = verifyDesign("NOT", `AND u1;`, { completedKeys: [] });
    const err = locked.diagnostics.find((d) => d.code === "LOCKED_PART_TYPE");
    expect(err).toBeDefined();
    expect(err?.messageZh).toContain("尚未解锁");

    const dup = verifyDesign("NOT", `NAND n1, n1;`);
    expect(dup.diagnostics.some((d) => d.code === "DUPLICATE_ID")).toBe(true);
  });

  it("reports direction errors, unknown pins, missing pins, and multi-driver", () => {
    const badSrc = verifyDesign("NOT", `out -> in;`);
    expect(badSrc.diagnostics.filter((d) => d.code === "WRONG_PIN_DIRECTION").length).toBeGreaterThanOrEqual(1);

    const badPinDir = verifyDesign("NOT", `NAND n1; n1.in1 -> out; in -> n1.out;`);
    expect(badPinDir.diagnostics.filter((d) => d.code === "WRONG_PIN_DIRECTION").length).toBe(2);

    const unknownPin = verifyDesign("NOT", `NAND n1; in -> n1.nope; n1.out -> out;`);
    expect(unknownPin.diagnostics.some((d) => d.code === "UNKNOWN_PIN")).toBe(true);

    const missingPin = verifyDesign("NOT", `NAND n1; in -> n1; n1 -> out;`);
    expect(missingPin.diagnostics.filter((d) => d.code === "MISSING_PIN").length).toBe(2);

    const multi = verifyDesign("NOT", `in -> out;\n1 -> out;`);
    const md = multi.diagnostics.find((d) => d.code === "MULTI_DRIVER");
    expect(md).toBeDefined();
    expect(md?.messageZh).toContain("第 1 行");
  });

  it("supports concatenation, repeat, sext, binary/hex/decimal literals, and zero extension across fan-out", () => {
    const res = parseDesign(
      `in: imm[7:0]
out: ext[15:0], lit[7:0], rep[7:0], z1, z16[15:0], hx[15:0]
sext(imm[7:0], 16) -> ext;
0b1010_0101 -> lit;
repeat(imm[7], 8) -> rep;
0 -> z1, z16;
0x00FF -> hx;`,
    );
    expect(res.diagnostics).toHaveLength(0);
    expect(res.wires.find((w) => w.end === "ext[15]")?.start).toBe("imm[7]");
    expect(res.wires.find((w) => w.end === "lit[0]")?.start).toBe("1");
    expect(res.wires.find((w) => w.end === "lit[1]")?.start).toBe("0");
    expect(res.wires.find((w) => w.end === "rep[7]")?.start).toBe("imm[7]");
    expect(res.wires.find((w) => w.end === "z1")?.start).toBe("0");
    expect(res.wires.find((w) => w.end === "z16[15]")?.start).toBe("0");
    expect(res.wires.find((w) => w.end === "hx[0]")?.start).toBe("1");
    expect(res.wires.find((w) => w.end === "hx[8]")?.start).toBe("0");
  });

  it("detects combinational cycles while allowing sequential feedback", () => {
    const combCycle = verifyDesign(
      "NOT",
      `NAND n1, n2;
in -> n1.in1; n2.out -> n1.in2;
n1.out -> n2.in1, n2.in2;
n2.out -> out;`,
    );
    expect(combCycle.diagnostics.some((d) => d.code === "COMBINATIONAL_CYCLE")).toBe(true);

    const seqOk = verifyDesign(
      "REG1",
      `MUX2 m; DFF f;
f.out -> m.in1, out;
in -> m.in2; load -> m.sel;
m.out -> f.in;`,
      { allowAllDevices: true },
    );
    expect(seqOk.diagnostics).toHaveLength(0);
    expect(seqOk.passed).toBe(true);
    expect(seqOk.parsedSummary.isSequential).toBe(true);
  });

  it("reports width mismatch, ascending slice, and max code length", () => {
    const mismatch = parseDesign(`in: in[3:0]\nout: out[1:0]\nin -> out;`);
    expect(mismatch.diagnostics.some((d) => d.code === "BUS_WIDTH_MISMATCH")).toBe(true);

    const asc = parseDesign(`in: in[7:0]\nout: out[3:0]\nin[0:3] -> out;`);
    expect(asc.diagnostics.some((d) => d.code === "INVALID_INDEX" && d.messageZh.includes("in[3:0]"))).toBe(true);

    const huge = "in -> out;\n" + "//".padEnd(70000, "x");
    const bigRes = verifyDesign("NOT", huge);
    expect(bigRes.diagnostics.some((d) => d.code === "CODE_TOO_LONG")).toBe(true);
  });
});
