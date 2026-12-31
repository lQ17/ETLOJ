import type { CompactTestSuite } from "../types.js";

function expandPinNames(spec: Array<[string, number]>): string[] {
  const out: string[] = [];
  for (const [name, width] of spec) {
    if (width === 1) out.push(name);
    else {
      for (let i = 0; i < width; i++) out.push(`${name}[${i}]`);
    }
  }
  return out;
}

/** 将无符号整数按 0-based LSB-first 转为 '0'/'1' 字符串 */
function toLsbBits(val: number, width: number): string {
  let s = "";
  const v = val >>> 0;
  for (let i = 0; i < width; i++) {
    s += ((v >>> i) & 1) === 1 ? "1" : "0";
  }
  return s;
}

/** 固定种子的确定性伪随机数生成器（Mulberry32） */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function signExt8to16(imm8: number): number {
  const b = imm8 & 0xff;
  return (b & 0x80) !== 0 ? (b | 0xff00) & 0xffff : b;
}

function computeAlu8(a: number, b: number, op: number): { y: number; zf: number; nf: number } {
  const ua = a & 0xff;
  const ub = b & 0xff;
  let y = 0;
  switch (op & 7) {
    case 0: y = (ua + ub) & 0xff; break;
    case 1: y = (ua - ub) & 0xff; break;
    case 2: y = ua & ub; break;
    case 3: y = ua | ub; break;
    case 4: y = ua ^ ub; break;
    case 5: y = (~ua) & 0xff; break;
    case 6: y = ua; break;
    case 7: y = (ua + 1) & 0xff; break;
  }
  return { y, zf: y === 0 ? 1 : 0, nf: (y & 0x80) !== 0 ? 1 : 0 };
}

function computeAlu16(a: number, b: number, op: number): { y: number; zf: number; nf: number } {
  const ua = a & 0xffff;
  const ub = b & 0xffff;
  let y = 0;
  switch (op & 7) {
    case 0: y = (ua + ub) & 0xffff; break;
    case 1: y = (ua - ub) & 0xffff; break;
    case 2: y = ua & ub; break;
    case 3: y = ua | ub; break;
    case 4: y = ua ^ ub; break;
    case 5: y = (~ua) & 0xffff; break;
    case 6: y = ua; break;
    case 7: y = (ua + 1) & 0xffff; break;
  }
  return { y, zf: y === 0 ? 1 : 0, nf: (y & 0x8000) !== 0 ? 1 : 0 };
}

// ET-16 汇编指令编码器
const encR = (op: number, rd: number, rs1: number, rs2 = 0) =>
  ((op & 0xf) << 12) | ((rd & 3) << 10) | ((rs1 & 3) << 8) | ((rs2 & 3) << 6);
const encLdi = (rd: number, imm8: number) =>
  (0x8 << 12) | ((rd & 3) << 10) | (imm8 & 0xff);
const encLd = (rd: number, rs1: number) =>
  (0x9 << 12) | ((rd & 3) << 10) | ((rs1 & 3) << 8);
const encSt = (rs1: number, rs2: number) =>
  (0xa << 12) | ((rs1 & 3) << 8) | ((rs2 & 3) << 6);
const encJmp = (rs1: number) => (0xb << 12) | ((rs1 & 3) << 8);
const encJz = (rs1: number, rs2: number) =>
  (0xc << 12) | ((rs1 & 3) << 8) | ((rs2 & 3) << 6);
const encJn = (rs1: number, rs2: number) =>
  (0xd << 12) | ((rs1 & 3) << 8) | ((rs2 & 3) << 6);
const encNop = (code = 0xe) => (code & 0xf) << 12;

function buildSuite(key: string): CompactTestSuite | undefined {
  switch (key) {
    case "LAB0_START": {
      const vectors: [string, string][] = [];
      for (let a = 0; a <= 1; a++) {
        for (let b = 0; b <= 1; b++) {
          // outputPins 为 ["y_nand", "bus_out[0]", "bus_out[1]"]（LSB-first）
          // bus_out = {a, b} => bus_out[1] = a (MSB), bus_out[0] = b (LSB)
          vectors.push([`${a}${b}`, `${a & b ? 0 : 1}${b}${a}`]);
        }
      }
      return {
        inputPins: ["in1", "in2"],
        outputPins: expandPinNames([["out1", 1], ["out2", 2]]),
        vectors,
      };
    }

    case "NOT":
      return {
        inputPins: ["in"],
        outputPins: ["out"],
        vectors: [["0", "1"], ["1", "0"]],
      };

    case "AND": {
      const vectors: [string, string][] = [];
      for (let a = 0; a <= 1; a++)
        for (let b = 0; b <= 1; b++)
          vectors.push([`${a}${b}`, `${a & b}`]);
      return { inputPins: ["in1", "in2"], outputPins: ["out"], vectors };
    }

    case "OR": {
      const vectors: [string, string][] = [];
      for (let a = 0; a <= 1; a++)
        for (let b = 0; b <= 1; b++)
          vectors.push([`${a}${b}`, `${a | b}`]);
      return { inputPins: ["in1", "in2"], outputPins: ["out"], vectors };
    }

    case "XOR": {
      const vectors: [string, string][] = [];
      for (let a = 0; a <= 1; a++)
        for (let b = 0; b <= 1; b++)
          vectors.push([`${a}${b}`, `${a ^ b}`]);
      return { inputPins: ["in1", "in2"], outputPins: ["out"], vectors };
    }

    case "NOT8": {
      const rng = makeRng(0x1008);
      const samples = [0x00, 0xff, 0xaa, 0x55, 0x0f, 0xf0, 0x01, 0x80, 0x7f];
      while (samples.length < 24) samples.push(Math.floor(rng() * 256));
      return {
        inputPins: expandPinNames([["in", 8]]),
        outputPins: expandPinNames([["out", 8]]),
        vectors: samples.map((a) => [toLsbBits(a, 8), toLsbBits((~a) & 0xff, 8)]),
      };
    }

    case "AND8": {
      const rng = makeRng(0x2008);
      const pairs: [number, number][] = [
        [0x00, 0x00],
        [0xff, 0xff],
        [0xf0, 0xaa],
        [0xff, 0x55],
        [0x0f, 0xf0],
        [0x80, 0x81],
        [0x7f, 0xfe],
      ];
      while (pairs.length < 28) {
        pairs.push([Math.floor(rng() * 256), Math.floor(rng() * 256)]);
      }
      return {
        inputPins: expandPinNames([["in1", 8], ["in2", 8]]),
        outputPins: expandPinNames([["out", 8]]),
        vectors: pairs.map(([a, b]) => [
          toLsbBits(a, 8) + toLsbBits(b, 8),
          toLsbBits(a & b, 8),
        ]),
      };
    }

    case "OR8_REDUCE": {
      const samples = [0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0xff, 0x55, 0xaa, 0x00, 0x81];
      return {
        inputPins: expandPinNames([["in", 8]]),
        outputPins: ["out"],
        vectors: samples.map((a) => [toLsbBits(a, 8), a === 0 ? "0" : "1"]),
      };
    }

    case "MUX2": {
      const vectors: [string, string][] = [];
      for (let sel = 0; sel <= 1; sel++)
        for (let d0 = 0; d0 <= 1; d0++)
          for (let d1 = 0; d1 <= 1; d1++)
            vectors.push([`${d0}${d1}${sel}`, `${sel ? d1 : d0}`]);
      return { inputPins: ["in1", "in2", "sel"], outputPins: ["out"], vectors };
    }

    case "DMUX2": {
      const vectors: [string, string][] = [];
      for (let d = 0; d <= 1; d++)
        for (let sel = 0; sel <= 1; sel++)
          vectors.push([`${d}${sel}`, `${sel === 0 ? d : 0}${sel === 1 ? d : 0}`]);
      return { inputPins: ["in", "sel"], outputPins: ["out1", "out2"], vectors };
    }

    case "MUX4": {
      const vectors: [string, string][] = [];
      for (let sel = 0; sel < 4; sel++) {
        for (let mask = 0; mask < 16; mask++) {
          const d0 = mask & 1;
          const d1 = (mask >> 1) & 1;
          const d2 = (mask >> 2) & 1;
          const d3 = (mask >> 3) & 1;
          const chosen = (mask >> sel) & 1;
          vectors.push([`${d0}${d1}${d2}${d3}${toLsbBits(sel, 2)}`, `${chosen}`]);
        }
      }
      return {
        inputPins: expandPinNames([["in1", 1], ["in2", 1], ["in3", 1], ["in4", 1], ["sel", 2]]),
        outputPins: ["out"],
        vectors,
      };
    }

    case "DMUX4": {
      const vectors: [string, string][] = [];
      for (let d = 0; d <= 1; d++) {
        for (let sel = 0; sel < 4; sel++) {
          let outs = "";
          for (let i = 0; i < 4; i++) outs += i === sel ? String(d) : "0";
          vectors.push([`${d}${toLsbBits(sel, 2)}`, outs]);
        }
      }
      return {
        inputPins: expandPinNames([["in", 1], ["sel", 2]]),
        outputPins: ["out1", "out2", "out3", "out4"],
        vectors,
      };
    }

    case "HALF_ADD": {
      const vectors: [string, string][] = [];
      for (let a = 0; a <= 1; a++)
        for (let b = 0; b <= 1; b++)
          vectors.push([`${a}${b}`, `${a ^ b}${a & b}`]);
      return { inputPins: ["in1", "in2"], outputPins: ["sum", "carry"], vectors };
    }

    case "FULL_ADD": {
      const vectors: [string, string][] = [];
      for (let a = 0; a <= 1; a++) {
        for (let b = 0; b <= 1; b++) {
          for (let c = 0; c <= 1; c++) {
            const s = a + b + c;
            vectors.push([`${a}${b}${c}`, `${s & 1}${(s >> 1) & 1}`]);
          }
        }
      }
      return { inputPins: ["in1", "in2", "cin"], outputPins: ["sum", "cout"], vectors };
    }

    case "ADD8": {
      const rng = makeRng(0xadd8);
      const cases: [number, number, number][] = [
        [0, 0, 0],
        [0, 0, 1],
        [0xff, 0x01, 0],
        [0xff, 0x00, 1],
        [0xff, 0xff, 1],
        [0x7f, 0x01, 0],
        [0x80, 0x80, 0],
        [0x55, 0xaa, 0],
        [0x55, 0xaa, 1],
        [3, 5, 0],
        [100, 200, 0],
      ];
      while (cases.length < 48) {
        cases.push([
          Math.floor(rng() * 256),
          Math.floor(rng() * 256),
          Math.floor(rng() * 2),
        ]);
      }
      return {
        inputPins: expandPinNames([["in1", 8], ["in2", 8], ["cin", 1]]),
        outputPins: expandPinNames([["sum", 8], ["cout", 1]]),
        vectors: cases.map(([a, b, cin]) => {
          const total = a + b + cin;
          return [
            toLsbBits(a, 8) + toLsbBits(b, 8) + String(cin),
            toLsbBits(total & 0xff, 8) + String((total >> 8) & 1),
          ];
        }),
      };
    }

    case "ALU8": {
      const rng = makeRng(0x41a8);
      const pairs: [number, number][] = [
        [0x00, 0x00],
        [0x03, 0x05],
        [0x05, 0x05],
        [0x7f, 0x01],
        [0x80, 0x01],
        [0xff, 0x01],
        [0xaa, 0x55],
        [0x0f, 0x33],
      ];
      for (let i = 0; i < 6; i++) {
        pairs.push([Math.floor(rng() * 256), Math.floor(rng() * 256)]);
      }
      const vectors: [string, string][] = [];
      for (let op = 0; op < 8; op++) {
        for (const [a, b] of pairs) {
          const { y, zf, nf } = computeAlu8(a, b, op);
          vectors.push([
            toLsbBits(a, 8) + toLsbBits(b, 8) + toLsbBits(op, 3),
            toLsbBits(y, 8) + String(zf) + String(nf),
          ]);
        }
      }
      return {
        inputPins: expandPinNames([["in1", 8], ["in2", 8], ["op", 3]]),
        outputPins: expandPinNames([["out", 8], ["zf", 1], ["nf", 1]]),
        vectors,
      };
    }

    case "REG1": {
      // [in, load, expectedOut]
      const seq: [number, number, number][] = [
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 0, 1],
        [0, 0, 1],
        [1, 0, 1],
        [0, 1, 1],
        [1, 0, 0],
        [1, 1, 0],
        [1, 1, 1],
        [0, 1, 1],
        [0, 0, 0],
      ];
      return {
        inputPins: ["in", "load"],
        outputPins: ["out"],
        vectors: seq.map(([d, wen, q]) => [`${d}${wen}`, `${q}`]),
      };
    }

    case "REG8": {
      const seq: [number, number][] = [
        [0x00, 0],
        [0xaa, 0],
        [0x55, 1],
        [0x00, 0],
        [0xff, 0],
        [0x3c, 1],
        [0xc3, 1],
        [0x00, 0],
        [0x80, 1],
        [0x7f, 0],
        [0x00, 1],
        [0x12, 0],
      ];
      let state = 0;
      const vectors: [string, string][] = seq.map(([d, wen]) => {
        const expected = state;
        if (wen) state = d & 0xff;
        return [toLsbBits(d, 8) + String(wen), toLsbBits(expected, 8)];
      });
      return {
        inputPins: expandPinNames([["in", 8], ["load", 1]]),
        outputPins: expandPinNames([["out", 8]]),
        vectors,
      };
    }

    case "RAM8": {
      const mem = new Array<number>(8).fill(0);
      const rng = makeRng(0x8816);
      const ops: [number, number, number][] = [
        [0x1111, 0, 1],
        [0x0000, 0, 0],
        [0x2222, 1, 1],
        [0x0000, 0, 0],
        [0x0000, 1, 0],
        [0xabcd, 7, 1],
        [0x0000, 7, 0],
        [0x55aa, 3, 1],
        [0x9999, 4, 0],
        [0x0000, 4, 0],
        [0x0000, 3, 0],
      ];
      while (ops.length < 40) {
        ops.push([
          Math.floor(rng() * 65536),
          Math.floor(rng() * 8),
          rng() < 0.55 ? 1 : 0,
        ]);
      }
      // 最后扫一遍所有地址确认未相互覆盖
      for (let a = 0; a < 8; a++) ops.push([0, a, 0]);
      const vectors: [string, string][] = ops.map(([wdata, addr, wen]) => {
        const rdata = mem[addr];
        if (wen) mem[addr] = wdata & 0xffff;
        return [
          toLsbBits(wdata, 16) + toLsbBits(addr, 3) + String(wen),
          toLsbBits(rdata, 16),
        ];
      });
      return {
        inputPins: expandPinNames([["in", 16], ["addr", 3], ["load", 1]]),
        outputPins: expandPinNames([["out", 16]]),
        vectors,
      };
    }

    case "PC16": {
      const ops: [number, number, number][] = [
        [0x0000, 0, 0],
        [0x0000, 0, 0],
        [0x0000, 0, 0],
        [0x1234, 1, 0],
        [0x0000, 0, 0],
        [0x0000, 0, 0],
        [0xbeef, 1, 1], // rst 优先于 load
        [0x0000, 0, 0],
        [0xfffe, 1, 0],
        [0x0000, 0, 0], // ffff
        [0x0000, 0, 0], // 回绕 0000
        [0x0000, 0, 0], // 0001
        [0x0040, 1, 0],
        [0x0040, 0, 1],
        [0x0000, 0, 0],
      ];
      let pc = 0;
      const vectors: [string, string][] = ops.map(([target, load, rst]) => {
        const expected = pc;
        if (rst) pc = 0;
        else if (load) pc = target & 0xffff;
        else pc = (pc + 1) & 0xffff;
        return [
          toLsbBits(target, 16) + String(load) + String(rst),
          toLsbBits(expected, 16),
        ];
      });
      return {
        inputPins: expandPinNames([["in", 16], ["load", 1], ["rst", 1]]),
        outputPins: expandPinNames([["out", 16]]),
        vectors,
      };
    }

    case "REGFILE4": {
      const regs = [0, 0, 0, 0];
      const ops: [number, number, number, number, number][] = [
        // [r1, r2, waddr, wdata, wen]
        [0, 1, 0, 0x1234, 1],
        [0, 1, 1, 0x5678, 1],
        [0, 1, 2, 0x9abc, 1],
        [2, 3, 3, 0xdef0, 1],
        [0, 3, 0, 0xffff, 0],
        [1, 2, 2, 0x0000, 1],
        [2, 2, 3, 0x0042, 1],
        [3, 0, 1, 0xaaaa, 1],
      ];
      const rng = makeRng(0xbeef4);
      while (ops.length < 36) {
        ops.push([
          Math.floor(rng() * 4),
          Math.floor(rng() * 4),
          Math.floor(rng() * 4),
          Math.floor(rng() * 65536),
          rng() < 0.6 ? 1 : 0,
        ]);
      }
      const vectors: [string, string][] = ops.map(([r1, r2, wa, wd, wen]) => {
        const exp1 = regs[r1];
        const exp2 = regs[r2];
        if (wen) regs[wa] = wd & 0xffff;
        return [
          toLsbBits(r1, 2) +
            toLsbBits(r2, 2) +
            toLsbBits(wa, 2) +
            toLsbBits(wd, 16) +
            String(wen),
          toLsbBits(exp1, 16) + toLsbBits(exp2, 16),
        ];
      });
      return {
        inputPins: expandPinNames([
          ["raddr1", 2],
          ["raddr2", 2],
          ["waddr", 2],
          ["in", 16],
          ["load", 1],
        ]),
        outputPins: expandPinNames([
          ["out1", 16],
          ["out2", 16],
        ]),
        vectors,
      };
    }

    case "CTRL_UNIT": {
      const sampleInsts: number[] = [];
      // 覆盖全部 16 个操作码 + 关键字段与正负立即数
      for (let op = 0; op < 8; op++) {
        sampleInsts.push(encR(op, op & 3, (op + 1) & 3, (op + 2) & 3));
      }
      sampleInsts.push(encLdi(0, 0x7f));  // 最大正立即数
      sampleInsts.push(encLdi(1, 0x80));  // 最小负立即数 (-128)
      sampleInsts.push(encLdi(2, 0xff));  // -1
      sampleInsts.push(encLdi(3, 0x05));
      sampleInsts.push(encLd(2, 1));
      sampleInsts.push(encSt(3, 0));
      sampleInsts.push(encJmp(2));
      sampleInsts.push(encJz(1, 3));
      sampleInsts.push(encJn(0, 2));
      sampleInsts.push(encNop(0xe));
      sampleInsts.push(encNop(0xf));
      sampleInsts.push(0x0000);
      sampleInsts.push(0xffff);

      const vectors: [string, string][] = sampleInsts.map((inst) => {
        const op = (inst >>> 12) & 0xf;
        const rd = (inst >>> 10) & 3;
        const rs1 = (inst >>> 8) & 3;
        const rs2 = (inst >>> 6) & 3;
        const imm16 = signExt8to16(inst & 0xff);
        const isR = op < 8;
        const aluOp = isR ? op & 7 : 6;
        const isLdi = op === 8;
        const isLd = op === 9;
        const isSt = op === 10;
        const isJmp = op === 11;
        const isJz = op === 12;
        const isJn = op === 13;
        const regWen = isR || isLdi || isLd ? 1 : 0;
        const wbSel = isLd ? 1 : isLdi ? 2 : 0;

        return [
          toLsbBits(inst, 16),
          toLsbBits(rd, 2) +
            toLsbBits(rs1, 2) +
            toLsbBits(rs2, 2) +
            toLsbBits(aluOp, 3) +
            toLsbBits(imm16, 16) +
            String(regWen) +
            toLsbBits(wbSel, 2) +
            String(isSt ? 1 : 0) +
            String(isJmp ? 1 : 0) +
            String(isJz ? 1 : 0) +
            String(isJn ? 1 : 0),
        ];
      });

      return {
        inputPins: expandPinNames([["inst", 16]]),
        outputPins: expandPinNames([
          ["rd", 2],
          ["rs1", 2],
          ["rs2", 2],
          ["alu_op", 3],
          ["imm16", 16],
          ["reg_wen", 1],
          ["wb_sel", 2],
          ["mem_wen", 1],
          ["jmp_uncond", 1],
          ["jmp_zero", 1],
          ["jmp_neg", 1],
        ]),
        vectors,
      };
    }

    case "CPU_ET16": {
      // 完整 ET-16 机器码参考执行器：验证复位、全部 8 种 R-型、LDI 正/负符号扩展、ST/LD、JZ/JN/JMP/NOP
      const program: Array<{ inst: number; memRdata?: number; rst?: number }> = [
        { inst: encNop(), rst: 1 },            // 0: 复位 PC -> 0
        { inst: encLdi(0, 10) },               // 1: R0 = 10
        { inst: encLdi(1, 0xfb) },             // 2: R1 = -5 (0xFFFB)
        { inst: encR(0, 2, 0, 1) },            // 3: R2 = R0 + R1 = 5
        { inst: encR(1, 3, 0, 1) },            // 4: R3 = R0 - R1 = 15
        { inst: encR(2, 0, 2, 3) },            // 5: R0 = 5 & 15 = 5
        { inst: encR(3, 0, 2, 3) },            // 6: R0 = 5 | 15 = 15
        { inst: encR(4, 0, 2, 3) },            // 7: R0 = 5 ^ 15 = 10
        { inst: encR(5, 0, 1) },               // 8: R0 = ~(-5) = 4
        { inst: encR(6, 3, 0) },               // 9: R3 = MOV R0 = 4
        { inst: encR(7, 3, 3) },               // 10: R3 = INC R3 = 5
        { inst: encSt(3, 2) },                 // 11: MEM[5] = R2 (5), mem_wen=1
        { inst: encLd(0, 3), memRdata: 0x2468 }, // 12: R0 = MEM[5] = 0x2468
        { inst: encLdi(1, 0) },                // 13: R1 = 0
        { inst: encLdi(2, 0x20) },             // 14: R2 = 0x0020 (跳转目标)
        { inst: encJz(0, 2) },                 // 15: R0 != 0 -> 不跳转
        { inst: encJz(1, 2) },                 // 16: R1 == 0 -> 跳转 PC = 0x0020
        { inst: encLdi(1, 0xfe) },             // 17: R1 = -2 (0xFFFE)
        { inst: encLdi(3, 0x33) },             // 18: R3 = 0x0033
        { inst: encJn(0, 3) },                 // 19: R0 >= 0 -> 不跳转
        { inst: encJn(1, 3) },                 // 20: R1 < 0 -> 跳转 PC = 0x0033
        { inst: encJmp(2) },                   // 21: 无条件跳转 PC = R2 (0x0020)
        { inst: encNop(0xe) },                 // 22: NOP
        { inst: encNop(0xf) },                 // 23: NOP
        { inst: encNop(), rst: 1 },            // 24: 再次复位 PC -> 0
        { inst: encLdi(0, 0x7f) },             // 25: 复位后确认从 0 开始执行
      ];

      const regs = [0, 0, 0, 0];
      let pc = 0;

      const vectors: [string, string][] = program.map((step) => {
        const inst = step.inst & 0xffff;
        const memRdata = (step.memRdata ?? 0) & 0xffff;
        const rst = step.rst ? 1 : 0;

        const op = (inst >>> 12) & 0xf;
        const rd = (inst >>> 10) & 3;
        const rs1 = (inst >>> 8) & 3;
        const rs2 = (inst >>> 6) & 3;
        const imm16 = signExt8to16(inst & 0xff);
        const isR = op < 8;
        const aluOp = isR ? op & 7 : 6;
        const isLdi = op === 8;
        const isLd = op === 9;
        const isSt = op === 10;
        const isJmp = op === 11;
        const isJz = op === 12;
        const isJn = op === 13;

        const rdata1 = regs[rs1];
        const rdata2 = regs[rs2];
        const { y: aluY, zf, nf } = computeAlu16(rdata1, rdata2, aluOp);
        const wbData = isLd ? memRdata : isLdi ? imm16 : aluY;
        const regWen = isR || isLdi || isLd;
        const memWen = isSt ? 1 : 0;
        const pcLoad = isJmp || (isJz && zf === 1) || (isJn && nf === 1);
        const pcTarget = isJmp ? rdata1 : rdata2;

        // 当前周期输出
        const expPc = pc;
        const expMemAddr = rdata1;
        const expMemWdata = rdata2;
        const expMemWen = memWen;

        // 时钟沿状态更新
        if (regWen) regs[rd] = wbData & 0xffff;
        if (rst) pc = 0;
        else if (pcLoad) pc = pcTarget & 0xffff;
        else pc = (pc + 1) & 0xffff;

        return [
          toLsbBits(inst, 16) + toLsbBits(memRdata, 16) + String(rst),
          toLsbBits(expPc, 16) +
            toLsbBits(expMemAddr, 16) +
            toLsbBits(expMemWdata, 16) +
            String(expMemWen),
        ];
      });

      return {
        inputPins: expandPinNames([
          ["inst", 16],
          ["mem_rdata", 16],
          ["rst", 1],
        ]),
        outputPins: expandPinNames([
          ["pc", 16],
          ["mem_addr", 16],
          ["mem_wdata", 16],
          ["mem_wen", 1],
        ]),
        vectors,
      };
    }

    default:
      return undefined;
  }
}

const SUITE_CACHE = new Map<string, CompactTestSuite | null>();

export const ALL_TEST_MISSION_KEYS = [
  "LAB0_START",
  "NOT", "AND", "OR", "XOR", "NOT8", "AND8", "OR8_REDUCE",
  "MUX2", "DMUX2", "MUX4", "DMUX4", "HALF_ADD", "FULL_ADD", "ADD8", "ALU8",
  "REG1", "REG8", "RAM8", "PC16", "REGFILE4",
  "CTRL_UNIT", "CPU_ET16",
] as const;

export function getGeneratedTestSuite(key: string): CompactTestSuite | undefined {
  const upper = key.toUpperCase();
  if (SUITE_CACHE.has(upper)) {
    return SUITE_CACHE.get(upper) ?? undefined;
  }
  const built = buildSuite(upper) ?? null;
  SUITE_CACHE.set(upper, built);
  return built ?? undefined;
}
