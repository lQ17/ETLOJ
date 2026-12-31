import { describe, expect, it } from "vitest";
import { getCompletions } from "../src/index.js";

describe("C++-style wire syntax autocomplete", () => {
  it("suggests inputs, instances, device types, builtins, and constants at start of line", () => {
    const code = "NAND n1;\n";
    const items = getCompletions(code, code.length, {
      missionIface: "chip NOT\nin: in\nout: out",
      unlockedDeviceTypes: ["NAND", "NOT"],
    });
    const inserts = items.map((i) => i.insertText);
    expect(inserts).toContain("in");
    expect(inserts).toContain("n1.");
    expect(inserts).toContain("NAND ");
    expect(inserts).toContain("NOT ");
    expect(inserts).toContain("sext(");
    expect(inserts).toContain("repeat(");
  });

  it("suggests output pins before '->' and input pins after '->'", () => {
    const before = "NAND n1, n2;\nn1.";
    const outItems = getCompletions(before, before.length, {
      missionIface: "chip AND\nin: in1, in2\nout: out",
      unlockedDeviceTypes: ["NAND"],
    });
    expect(outItems.map((i) => i.label)).toEqual(["out"]);

    const after = "NAND n1, n2;\nn1.out -> n2.";
    const inItems = getCompletions(after, after.length, {
      missionIface: "chip AND\nin: in1, in2\nout: out",
      unlockedDeviceTypes: ["NAND"],
    });
    expect(inItems.map((i) => i.label)).toEqual(["in1", "in2"]);
  });

  it("suggests output ports and declared instances after '->'", () => {
    const code = "NAND n1;\nin -> ";
    const items = getCompletions(code, code.length, {
      missionIface: "chip NOT\nin: in\nout: out",
      unlockedDeviceTypes: ["NAND"],
    });
    const inserts = items.map((i) => i.insertText);
    expect(inserts).toContain("out");
    expect(inserts).toContain("n1.");
    expect(inserts).not.toContain("in");
  });

  it("expands 0-based bus indices and descending slice endings for ports and instance pins", () => {
    const iface = "chip M\nin: in[3:0]\nout: out[3:0]";
    const idxCode = "in[";
    const idxItems = getCompletions(idxCode, idxCode.length, { missionIface: iface });
    expect(idxItems.map((i) => i.label)).toEqual(["in[3]", "in[2]", "in[1]", "in[0]"]);

    const sliceCode = "in[2:";
    const sliceItems = getCompletions(sliceCode, sliceCode.length, { missionIface: iface });
    expect(sliceItems.map((i) => i.label)).toEqual(["in[2:1]", "in[2:0]"]);
    expect(sliceItems.map((i) => i.insertText)).toEqual(["1]", "0]"]);

    const pinCode = "ALU8 alu;\nalu.out[";
    const pinItems = getCompletions(pinCode, pinCode.length, {
      missionIface: "chip T\nin: in[7:0]\nout: out[7:0]",
      unlockedDeviceTypes: ["ALU8"],
    });
    expect(pinItems.map((i) => i.label)).toEqual([
      "alu.out[7]", "alu.out[6]", "alu.out[5]", "alu.out[4]",
      "alu.out[3]", "alu.out[2]", "alu.out[1]", "alu.out[0]",
    ]);
  });
});
