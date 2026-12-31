import { describe, expect, it } from "vitest";
import { getCompletions } from "../src/index.js";

describe("ET-HDL (structural Verilog) autocomplete", () => {
  it("suggests module body keywords and unlocked device types", () => {
    const code = "module M (input a, output y);\n  ";
    const items = getCompletions(code, code.length, {
      unlockedDeviceTypes: ["NAND", "NOT"],
    });
    expect(items.map((i) => i.insertText)).toContain("wire ");
    expect(items.map((i) => i.insertText)).toContain("assign ");
    expect(items.map((i) => i.insertText)).toContain("NAND");
    expect(items.map((i) => i.insertText)).toContain("NOT");
  });

  it("suggests unconnected named ports after '.' inside instantiation", () => {
    const code = "module M (input a, input b, output y);\n  NAND u0 (.a(a), .";
    const items = getCompletions(code, code.length, {
      unlockedDeviceTypes: ["NAND"],
    });
    expect(items.map((i) => i.label)).toEqual([".b", ".y"]);
  });

  it("suggests inputs, wires, and constants inside .port(", () => {
    const code = "module M (input a, output y);\n  wire t;\n  NAND u0 (.a(";
    const items = getCompletions(code, code.length, {
      unlockedDeviceTypes: ["NAND"],
    });
    const labels = items.map((i) => i.insertText);
    expect(labels).toContain("a");
    expect(labels).toContain("t");
    expect(labels).toContain("1'b0");
  });

  it("expands 0-based bus indices and descending slice endings", () => {
    const idxCode = "module M (input [3:0] d, output [3:0] y);\n  assign y = d[";
    const idxItems = getCompletions(idxCode, idxCode.length);
    expect(idxItems.map((i) => i.label)).toEqual(["d[3]", "d[2]", "d[1]", "d[0]"]);

    const sliceCode = "module M (input [3:0] d, output [2:0] y);\n  assign y = d[2:";
    const sliceItems = getCompletions(sliceCode, sliceCode.length);
    expect(sliceItems.map((i) => i.label)).toEqual(["d[2:1]", "d[2:0]"]);
    expect(sliceItems.map((i) => i.insertText)).toEqual(["1]", "0]"]);
  });

  it("suggests outputs/wires on left of assign and inputs/wires on right", () => {
    const lhsCode = "module M (input a, output y);\n  wire w;\n  assign ";
    const lhs = getCompletions(lhsCode, lhsCode.length).map((i) => i.insertText);
    expect(lhs).toContain("y");
    expect(lhs).toContain("w");
    expect(lhs).not.toContain("a");

    const rhsCode = "module M (input a, output y);\n  wire w;\n  assign y = ";
    const rhs = getCompletions(rhsCode, rhsCode.length).map((i) => i.insertText);
    expect(rhs).toContain("a");
    expect(rhs).toContain("w");
    expect(rhs).not.toContain("y");
  });
});
