import type { MissionDef } from "../types.js";

export const MISSIONS_DATA: MissionDef[] = [
  // ================= 新手引导 =================
  {
    key: "LAB0_START",
    titleZh: "结构级 Verilog 入门",
    category: "tutorial",
    kind: "tutorial",
    order: 1,
    iface: `module LAB0_START (
  input a,
  input b,
  output y
);`,
    templateCode: `// 欢迎来到「芯源计划：ET-16 数字逻辑与处理器实验平台」
// 本平台采用 0-based 结构级 Verilog (ET-HDL) 语法：
// 你只能通过实例化基础逻辑门与连接导线来构建电路，禁止使用 & | ^ ~ + 等行为级运算符。
module LAB0_START (
  input a,
  input b,
  output y
);
  // 实例化一个已解锁的 NAND（与非门）元件，命名为 u_nand
  // 使用 .端口名(信号名) 进行具名端口连接：
  NAND u_nand (
    .a(a),
    .b(b),
    .y(y)
  );
endmodule
// 现在按 Ctrl+Enter 或点击「运行仿真」即可体验完整验证流程！
`,
    specificationZh: `功能说明：
--------
本实验带你快速熟悉「芯源计划」的 0-based 结构级 Verilog (ET-HDL) 工作流程。

编辑器中已经预置了一个可直接通过验证的完整模块：实例化一颗基础的 \`NAND\`（与非门）元件，并将其三个端口 \`a\`、\`b\`、\`y\` 分别连接到模块同名端口。

你可以先按 \`Ctrl+Enter\`（或点击「运行仿真」）查看测试结果，再试着把 \`wire t;\` 引入中间连线或故意交换常量 \`1'b0\` / \`1'b1\`，观察中文行号诊断与测试表反馈。

真值表：
------
 a | b || y
 -----------
 0 | 0 || 1
 0 | 1 || 1
 1 | 0 || 1
 1 | 1 || 0`,
    referenceNand: 1,
    prerequisites: [],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },

  // ================= 基础逻辑门 =================
  {
    key: "NAND",
    titleZh: "与非门 NAND",
    category: "logic",
    kind: "primitive",
    order: 10,
    iface: `module NAND (
  input a,
  input b,
  output y
);`,
    templateCode: `module NAND (
  input a,
  input b,
  output y
);
endmodule
`,
    specificationZh: `功能说明：
--------
\`NAND\`（与非门）是整个数字电路体系的组合逻辑原子元件。仅当两个输入 \`a\` 与 \`b\` 同时为 \`1\` 时，输出 \`y\` 为 \`0\`；其余三种输入组合下输出均为 \`1\`。

从数学上讲，\`NAND\` 具备功能完备性：所有组合逻辑门、选择器、加法器与算术逻辑单元都可以完全由 \`NAND\` 组合搭建而成。

真值表：
------
 a | b || y
 -----------
 0 | 0 || 1
 0 | 1 || 1
 1 | 0 || 1
 1 | 1 || 0`,
    referenceNand: 1,
    prerequisites: [],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: false,
  },
  {
    key: "NOT",
    titleZh: "非门 NOT",
    category: "logic",
    kind: "task",
    order: 11,
    iface: `module NOT (
  input a,
  output y
);`,
    templateCode: `module NOT (
  input a,
  output y
);
  // TODO: 使用已解锁的 NAND 门实现单输入取反

endmodule
`,
    specificationZh: `功能说明：
--------
\`NOT\`（非门 / 反相器）将输入信号 \`a\` 取反后输出至 \`y\`。

设计提示：
--------
观察 \`NAND\` 真值表中 \`a = b\` 的两行：当两个输入端都接同一个信号时，\`NAND(a, a) = ~a\`。仅需 **1 颗 NAND** 即可完成设计。

真值表：
------
 a || y
 -------
 0 || 1
 1 || 0`,
    referenceNand: 1,
    prerequisites: [],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "AND",
    titleZh: "与门 AND",
    category: "logic",
    kind: "task",
    order: 12,
    iface: `module AND (
  input a,
  input b,
  output y
);`,
    templateCode: `module AND (
  input a,
  input b,
  output y
);
  // TODO: 组合 NAND 与 NOT 实现逻辑与（提示：声明 wire 存储中间信号）

endmodule
`,
    specificationZh: `功能说明：
--------
\`AND\`（与门）仅在输入 \`a\` 与 \`b\` 同时为 \`1\` 时输出 \`1\`，否则输出 \`0\`。

设计提示：
--------
对 \`NAND(a, b)\` 的结果再接入一颗 \`NOT\` 门即可还原为逻辑与。使用 \`wire t;\` 连接前一级输出与后一级输入。

真值表：
------
 a | b || y
 -----------
 0 | 0 || 0
 0 | 1 || 0
 1 | 0 || 0
 1 | 1 || 1`,
    referenceNand: 2,
    prerequisites: ["NOT"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "OR",
    titleZh: "或门 OR",
    category: "logic",
    kind: "task",
    order: 13,
    iface: `module OR (
  input a,
  input b,
  output y
);`,
    templateCode: `module OR (
  input a,
  input b,
  output y
);
  // TODO: 应用德摩根定律，使用 NOT 与 NAND 构建 OR 门

endmodule
`,
    specificationZh: `功能说明：
--------
\`OR\`（或门）只要输入 \`a\`、\`b\` 中至少有一个为 \`1\`，输出即为 \`1\`；仅在两者全为 \`0\` 时输出 \`0\`。

设计提示：
--------
根据德摩根定律：\`a OR b = NAND(NOT(a), NOT(b))\`。使用 2 颗 \`NOT\` 与 1 颗 \`NAND\`，等效规模为 3 个 NAND。

真值表：
------
 a | b || y
 -----------
 0 | 0 || 0
 0 | 1 || 1
 1 | 0 || 1
 1 | 1 || 1`,
    referenceNand: 3,
    prerequisites: ["AND"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "XOR",
    titleZh: "异或门 XOR",
    category: "logic",
    kind: "task",
    order: 14,
    iface: `module XOR (
  input a,
  input b,
  output y
);`,
    templateCode: `module XOR (
  input a,
  input b,
  output y
);
  // TODO: 构建异或门（进阶挑战：能否只用 4 颗 NAND 实现？）

endmodule
`,
    specificationZh: `功能说明：
--------
\`XOR\`（异或门）当两个输入 \`a\`、\`b\` 不相同时输出 \`1\`，相同时输出 \`0\`。异或门是构建二进制加法器与比较器的核心。

设计提示：
--------
基础方案可利用 \`(a OR b) AND NAND(a, b)\`；进阶最优方案只需 **4 颗 NAND**：先算 \`t0 = NAND(a, b)\`，再分别算 \`t1 = NAND(a, t0)\` 与 \`t2 = NAND(b, t0)\`，最后输出 \`NAND(t1, t2)\`。

真值表：
------
 a | b || y
 -----------
 0 | 0 || 0
 0 | 1 || 1
 1 | 0 || 1
 1 | 1 || 0`,
    referenceNand: 4,
    prerequisites: ["OR"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "NOT8",
    titleZh: "8位非门 NOT8",
    category: "logic",
    kind: "task",
    order: 15,
    iface: `module NOT8 (
  input [7:0] a,
  output [7:0] y
);`,
    templateCode: `module NOT8 (
  input [7:0] a,
  output [7:0] y
);
  // TODO: 实例化 8 颗 NOT 门，按 0-based 下标逐位取反
  // 示例：NOT u0(.a(a[0]), .y(y[0]));

endmodule
`,
    specificationZh: `功能说明：
--------
\`NOT8\` 对 8 位输入总线 \`a[7:0]\` 的每一位独立取反，并输出至 \`y[7:0]\`。

从本实验开始，我们将使用 **0-based 降序总线表示法**：\`a[0]\` 为最低位（最右侧 LSB），\`a[7]\` 为最高位（最左侧 MSB）。完成后平台将自动派生并解锁 \`NOT16\`、\`NAND8\` 与 \`NAND16\`。

输入输出示例：
------------
 a        || y
 --------------------
 00000000 || 11111111
 11111111 || 00000000
 10101010 || 01010101
 00001111 || 11110000`,
    referenceNand: 8,
    prerequisites: ["XOR"],
    autoUnlocks: ["NOT16", "NAND8", "NAND16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "AND8",
    titleZh: "8位与门 AND8",
    category: "logic",
    kind: "task",
    order: 16,
    iface: `module AND8 (
  input [7:0] a,
  input [7:0] b,
  output [7:0] y
);`,
    templateCode: `module AND8 (
  input [7:0] a,
  input [7:0] b,
  output [7:0] y
);
  // TODO: 实例化 8 颗 AND 门实现按位与

endmodule
`,
    specificationZh: `功能说明：
--------
\`AND8\` 对两条 8 位总线 \`a[7:0]\` 和 \`b[7:0]\` 逐位执行逻辑与运算。

完成本实验后，平台将自动派生并解锁 \`AND16\`、\`OR8\`、\`OR16\`、\`XOR8\` 与 \`XOR16\`，避免重复枯燥的位宽扩展连线。

输入输出示例：
------------
 a        | b        || y
 -------------------------------
 11110000 | 10101010 || 10100000
 11111111 | 01010101 || 01010101
 00001111 | 11110000 || 00000000`,
    referenceNand: 16,
    prerequisites: ["NOT8"],
    autoUnlocks: ["AND16", "OR8", "OR16", "XOR8", "XOR16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "OR8_REDUCE",
    titleZh: "8位归约或门 OR8_REDUCE",
    category: "logic",
    kind: "task",
    order: 17,
    iface: `module OR8_REDUCE (
  input [7:0] a,
  output y
);`,
    templateCode: `module OR8_REDUCE (
  input [7:0] a,
  output y
);
  // TODO: 搭一棵二叉树 OR 门，判定 8 位中是否至少有一位为 1

endmodule
`,
    specificationZh: `功能说明：
--------
\`OR8_REDUCE\`（8 位归约或门）检测输入总线 \`a[7:0]\` 中是否至少存在一个比特为 \`1\`。只要任意一位为 \`1\`，单比特输出 \`y\` 即为 \`1\`；仅当全为 \`0\` 时输出 \`0\`。

该元件是实现 ALU 零标志位（\`zf\`）的关键基础。完成后自动派生 \`OR16_REDUCE\`。

输入输出示例：
------------
 a        || y
 -------------
 00000000 || 0
 00000001 || 1
 10000000 || 1
 00101000 || 1`,
    referenceNand: 21,
    prerequisites: ["NOT8"],
    autoUnlocks: ["OR16_REDUCE"],
    derivedRule: null,
    hasTests: true,
  },

  // 自动派生 - 基础逻辑门
  {
    key: "NOT16",
    titleZh: "16位非门 NOT16",
    category: "logic",
    kind: "auto_derived",
    order: 18,
    iface: `module NOT16 (
  input [15:0] a,
  output [15:0] y
);`,
    templateCode: `module NOT16 (\n  input [15:0] a,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：将 \`NOT8\` 并行扩展为 16 位按位取反器。`,
    referenceNand: 16,
    prerequisites: ["NOT8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "NOT8", factor: 2 },
    hasTests: false,
  },
  {
    key: "NAND8",
    titleZh: "8位与非门 NAND8",
    category: "logic",
    kind: "auto_derived",
    order: 19,
    iface: `module NAND8 (
  input [7:0] a,
  input [7:0] b,
  output [7:0] y
);`,
    templateCode: `module NAND8 (\n  input [7:0] a,\n  input [7:0] b,\n  output [7:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：8 位按位与非门。`,
    referenceNand: 8,
    prerequisites: ["NOT8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "NAND", factor: 8 },
    hasTests: false,
  },
  {
    key: "NAND16",
    titleZh: "16位与非门 NAND16",
    category: "logic",
    kind: "auto_derived",
    order: 20,
    iface: `module NAND16 (
  input [15:0] a,
  input [15:0] b,
  output [15:0] y
);`,
    templateCode: `module NAND16 (\n  input [15:0] a,\n  input [15:0] b,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：16 位按位与非门。`,
    referenceNand: 16,
    prerequisites: ["NOT8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "NAND", factor: 16 },
    hasTests: false,
  },
  {
    key: "AND16",
    titleZh: "16位与门 AND16",
    category: "logic",
    kind: "auto_derived",
    order: 21,
    iface: `module AND16 (
  input [15:0] a,
  input [15:0] b,
  output [15:0] y
);`,
    templateCode: `module AND16 (\n  input [15:0] a,\n  input [15:0] b,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：将 \`AND8\` 并行扩展为 16 位按位与门。`,
    referenceNand: 32,
    prerequisites: ["AND8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "AND8", factor: 2 },
    hasTests: false,
  },
  {
    key: "OR8",
    titleZh: "8位或门 OR8",
    category: "logic",
    kind: "auto_derived",
    order: 22,
    iface: `module OR8 (
  input [7:0] a,
  input [7:0] b,
  output [7:0] y
);`,
    templateCode: `module OR8 (\n  input [7:0] a,\n  input [7:0] b,\n  output [7:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：8 位按位或门。`,
    referenceNand: 24,
    prerequisites: ["AND8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "OR", factor: 8 },
    hasTests: false,
  },
  {
    key: "OR16",
    titleZh: "16位或门 OR16",
    category: "logic",
    kind: "auto_derived",
    order: 23,
    iface: `module OR16 (
  input [15:0] a,
  input [15:0] b,
  output [15:0] y
);`,
    templateCode: `module OR16 (\n  input [15:0] a,\n  input [15:0] b,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：16 位按位或门。`,
    referenceNand: 48,
    prerequisites: ["AND8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "OR", factor: 16 },
    hasTests: false,
  },
  {
    key: "XOR8",
    titleZh: "8位异或门 XOR8",
    category: "logic",
    kind: "auto_derived",
    order: 24,
    iface: `module XOR8 (
  input [7:0] a,
  input [7:0] b,
  output [7:0] y
);`,
    templateCode: `module XOR8 (\n  input [7:0] a,\n  input [7:0] b,\n  output [7:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：8 位按位异或门。`,
    referenceNand: 32,
    prerequisites: ["AND8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "XOR", factor: 8 },
    hasTests: false,
  },
  {
    key: "XOR16",
    titleZh: "16位异或门 XOR16",
    category: "logic",
    kind: "auto_derived",
    order: 25,
    iface: `module XOR16 (
  input [15:0] a,
  input [15:0] b,
  output [15:0] y
);`,
    templateCode: `module XOR16 (\n  input [15:0] a,\n  input [15:0] b,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：16 位按位异或门。`,
    referenceNand: 64,
    prerequisites: ["AND8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "XOR", factor: 16 },
    hasTests: false,
  },
  {
    key: "OR16_REDUCE",
    titleZh: "16位归约或门 OR16_REDUCE",
    category: "logic",
    kind: "auto_derived",
    order: 26,
    iface: `module OR16_REDUCE (
  input [15:0] a,
  output y
);`,
    templateCode: `module OR16_REDUCE (\n  input [15:0] a,\n  output y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由两颗 \`OR8_REDUCE\` 与一颗 \`OR\` 门组成，判定 16 位总线是否非零。`,
    referenceNand: 45,
    prerequisites: ["OR8_REDUCE"],
    autoUnlocks: [],
    derivedRule: {
      type: "linear",
      terms: [
        { source: "OR8_REDUCE", factor: 2 },
        { source: "OR", factor: 1 },
      ],
    },
    hasTests: false,
  },

  // ================= 路由与算术电路 =================
  {
    key: "MUX2",
    titleZh: "2选1多路选择器 MUX2",
    category: "advanced",
    kind: "task",
    order: 30,
    iface: `module MUX2 (
  input d0,
  input d1,
  input sel,
  output y
);`,
    templateCode: `module MUX2 (
  input d0,
  input d1,
  input sel,
  output y
);
  // TODO: 当 sel=0 时输出 d0，当 sel=1 时输出 d1

endmodule
`,
    specificationZh: `功能说明：
--------
\`MUX2\`（二选一多路复用器）根据选择端 \`sel\` 在两路输入之间进行切换：
- \`sel = 0\`：输出 \`y = d0\`；
- \`sel = 1\`：输出 \`y = d1\`。

设计提示：
--------
标准表达式为 \`(d0 AND NOT(sel)) OR (d1 AND sel)\`。进阶挑战：尝试只用 4 颗 \`NAND\` 门搭出等价电路。

真值表（精简）：
--------------
 sel | d0 | d1 || y
 -------------------
 0   | 0  | 0  || 0
 0   | 1  | 0  || 1
 0   | 0  | 1  || 0
 1   | 0  | 0  || 0
 1   | 1  | 0  || 0
 1   | 0  | 1  || 1`,
    referenceNand: 4,
    prerequisites: ["AND8", "OR8_REDUCE"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "DMUX2",
    titleZh: "1分2解复用器 DMUX2",
    category: "advanced",
    kind: "task",
    order: 31,
    iface: `module DMUX2 (
  input d,
  input sel,
  output y0,
  output y1
);`,
    templateCode: `module DMUX2 (
  input d,
  input sel,
  output y0,
  output y1
);
  // TODO: 当 sel=0 时 y0=d, y1=0；当 sel=1 时 y0=0, y1=d

endmodule
`,
    specificationZh: `功能说明：
--------
\`DMUX2\`（1 分 2 解复用器 / 分配器）将单路数据 \`d\` 根据 \`sel\` 路由至指定输出端，未被选中的输出端置为 \`0\`。

真值表：
------
 d | sel || y0 | y1
 -------------------
 0 | 0   || 0  | 0
 0 | 1   || 0  | 0
 1 | 0   || 1  | 0
 1 | 1   || 0  | 1`,
    referenceNand: 5,
    prerequisites: ["AND8", "OR8_REDUCE"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "MUX4",
    titleZh: "4选1多路选择器 MUX4",
    category: "advanced",
    kind: "task",
    order: 32,
    iface: `module MUX4 (
  input d0,
  input d1,
  input d2,
  input d3,
  input [1:0] sel,
  output y
);`,
    templateCode: `module MUX4 (
  input d0,
  input d1,
  input d2,
  input d3,
  input [1:0] sel,
  output y
);
  // TODO: 使用两级 MUX2 树状结构实现 4 选 1 选择器

endmodule
`,
    specificationZh: `功能说明：
--------
\`MUX4\` 根据 2 位选择信号 \`sel[1:0]\` 从四路输入 \`d0..d3\` 中选出一路输出到 \`y\`：
- \`sel = 2'b00\`：输出 \`d0\`
- \`sel = 2'b01\`：输出 \`d1\`
- \`sel = 2'b10\`：输出 \`d2\`
- \`sel = 2'b11\`：输出 \`d3\`

完成后自动派生 \`MUX2_8\`、\`MUX2_16\`、\`MUX4_8\`、\`MUX4_16\`、\`MUX8_8\` 与 \`MUX8_16\`。`,
    referenceNand: 12,
    prerequisites: ["MUX2"],
    autoUnlocks: ["MUX2_8", "MUX2_16", "MUX4_8", "MUX4_16", "MUX8_8", "MUX8_16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "DMUX4",
    titleZh: "1分4解复用器 DMUX4",
    category: "advanced",
    kind: "task",
    order: 33,
    iface: `module DMUX4 (
  input d,
  input [1:0] sel,
  output y0,
  output y1,
  output y2,
  output y3
);`,
    templateCode: `module DMUX4 (
  input d,
  input [1:0] sel,
  output y0,
  output y1,
  output y2,
  output y3
);
  // TODO: 使用两级 DMUX2 树状结构实现 1 分 4 分配器

endmodule
`,
    specificationZh: `功能说明：
--------
\`DMUX4\` 根据 2 位选择信号 \`sel[1:0]\` 将输入 \`d\` 分配到 \`y0..y3\` 中唯一选中的那一路，其余三路输出为 \`0\`。

设计提示：
--------
先用最高位 \`sel[1]\` 将 \`d\` 拆分为高/低两组，再用 \`sel[0]\` 分别分配到 \`(y0, y1)\` 和 \`(y2, y3)\`。完成后自动派生 \`DMUX8\`。

输入输出示例（d=1）：
-------------------
 sel || y0 | y1 | y2 | y3
 -------------------------
 00  || 1  | 0  | 0  | 0
 01  || 0  | 1  | 0  | 0
 10  || 0  | 0  | 1  | 0
 11  || 0  | 0  | 0  | 1`,
    referenceNand: 15,
    prerequisites: ["DMUX2"],
    autoUnlocks: ["DMUX8"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "HALF_ADD",
    titleZh: "半加器 HALF_ADD",
    category: "advanced",
    kind: "task",
    order: 34,
    iface: `module HALF_ADD (
  input a,
  input b,
  output sum,
  output carry
);`,
    templateCode: `module HALF_ADD (
  input a,
  input b,
  output sum,
  output carry
);
  // TODO: 计算两位二进制之和 sum 与进位 carry

endmodule
`,
    specificationZh: `功能说明：
--------
\`HALF_ADD\`（半加器）执行两个单比特数的加法，输出本位和 \`sum\` 与向高位的进位 \`carry\`。

真值表：
------
 a | b || sum | carry
 --------------------
 0 | 0 || 0   | 0
 0 | 1 || 1   | 0
 1 | 0 || 1   | 0
 1 | 1 || 0   | 1`,
    referenceNand: 6,
    prerequisites: ["AND8", "OR8_REDUCE"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "FULL_ADD",
    titleZh: "全加器 FULL_ADD",
    category: "advanced",
    kind: "task",
    order: 35,
    iface: `module FULL_ADD (
  input a,
  input b,
  input cin,
  output sum,
  output cout
);`,
    templateCode: `module FULL_ADD (
  input a,
  input b,
  input cin,
  output sum,
  output cout
);
  // TODO: 使用两颗 HALF_ADD 与一颗 OR 门构建全加器

endmodule
`,
    specificationZh: `功能说明：
--------
\`FULL_ADD\`（全加器）计算 \`a + b + cin\` 三个单比特之和，输出本位和 \`sum\` 与进位输出 \`cout\`。

真值表：
------
 a | b | cin || sum | cout
 -------------------------
 0 | 0 | 0   || 0   | 0
 0 | 0 | 1   || 1   | 0
 0 | 1 | 0   || 1   | 0
 0 | 1 | 1   || 0   | 1
 1 | 0 | 0   || 1   | 0
 1 | 0 | 1   || 0   | 1
 1 | 1 | 0   || 0   | 1
 1 | 1 | 1   || 1   | 1`,
    referenceNand: 15,
    prerequisites: ["HALF_ADD"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "ADD8",
    titleZh: "8位行波进位加法器 ADD8",
    category: "advanced",
    kind: "task",
    order: 36,
    iface: `module ADD8 (
  input [7:0] a,
  input [7:0] b,
  input cin,
  output [7:0] sum,
  output cout
);`,
    templateCode: `module ADD8 (
  input [7:0] a,
  input [7:0] b,
  input cin,
  output [7:0] sum,
  output cout
);
  // TODO: 级联 8 颗 FULL_ADD 实现 8 位行波进位加法器

endmodule
`,
    specificationZh: `功能说明：
--------
\`ADD8\` 将两个 8 位整数 \`a[7:0]\`、\`b[7:0]\` 与初始进位 \`cin\` 相加，输出 8 位和 \`sum[7:0]\` 与最终进位 \`cout\`。

由于采用二进制补码表示负数，同一个加法器可同时处理无符号加法与有符号补码加减法。完成后自动派生 \`ADD16\`。

输入输出示例：
------------
 a        | b        | cin || sum      | cout
 --------------------------------------------
 00000011 | 00000101 | 0   || 00001000 | 0
 11111111 | 00000001 | 0   || 00000000 | 1
 01111111 | 00000001 | 0   || 10000000 | 0`,
    referenceNand: 120,
    prerequisites: ["FULL_ADD"],
    autoUnlocks: ["ADD16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "ALU8",
    titleZh: "8位算术逻辑单元 ALU8",
    category: "advanced",
    kind: "task",
    order: 37,
    iface: `module ALU8 (
  input [7:0] a,
  input [7:0] b,
  input [2:0] op,
  output [7:0] y,
  output zf,
  output nf
);`,
    templateCode: `module ALU8 (
  input [7:0] a,
  input [7:0] b,
  input [2:0] op,
  output [7:0] y,
  output zf,
  output nf
);
  // TODO: 按操作码 op[2:0] 实现 8 种算术/逻辑运算，并输出 zf 与 nf 标志位
  // 提示：可复用 ADD8、AND8、OR8、XOR8、NOT8、MUX8_8、OR8_REDUCE

endmodule
`,
    specificationZh: `功能说明：
--------
\`ALU8\` 是 ET-16 体系的核心算术逻辑单元（8 位版），根据 3 位操作码 \`op[2:0]\` 对输入 \`a[7:0]\` 与 \`b[7:0]\` 执行 8 种标准运算，并输出两个状态标志位：
- \`zf\`（零标志）：当最终输出 \`y[7:0]\` 全为 \`0\` 时置 \`1\`；
- \`nf\`（负标志）：当最终输出最高符号位 \`y[7]\` 为 \`1\` 时置 \`1\`。

操作码定义：
----------
 op  || 运算名称 | 计算公式
 -----------------------------
 000 || ADD      | a + b
 001 || SUB      | a - b（提示：a + (~b) + 1）
 010 || AND      | a & b
 011 || OR       | a | b
 100 || XOR      | a ^ b
 101 || NOT      | ~a
 110 || PASS_A   | a（直通输出，供 MOV 及分支判零使用）
 111 || INC      | a + 1

完成后平台将自动派生 16 位处理器所需的 \`ALU16\`。`,
    referenceNand: 420,
    prerequisites: ["MUX4", "ADD8"],
    autoUnlocks: ["ALU16"],
    derivedRule: null,
    hasTests: true,
  },

  // 自动派生 - 路由与算术
  {
    key: "MUX2_8",
    titleZh: "8位2选1选择器 MUX2_8",
    category: "advanced",
    kind: "auto_derived",
    order: 38,
    iface: `module MUX2_8 (\n  input [7:0] d0,\n  input [7:0] d1,\n  input sel,\n  output [7:0] y\n);`,
    templateCode: `module MUX2_8 (\n  input [7:0] d0,\n  input [7:0] d1,\n  input sel,\n  output [7:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：8 位宽 2 选 1 多路选择器。`,
    referenceNand: 32,
    prerequisites: ["MUX4"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "MUX2", factor: 8 },
    hasTests: false,
  },
  {
    key: "MUX2_16",
    titleZh: "16位2选1选择器 MUX2_16",
    category: "advanced",
    kind: "auto_derived",
    order: 39,
    iface: `module MUX2_16 (\n  input [15:0] d0,\n  input [15:0] d1,\n  input sel,\n  output [15:0] y\n);`,
    templateCode: `module MUX2_16 (\n  input [15:0] d0,\n  input [15:0] d1,\n  input sel,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：16 位宽 2 选 1 多路选择器。`,
    referenceNand: 64,
    prerequisites: ["MUX4"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "MUX2", factor: 16 },
    hasTests: false,
  },
  {
    key: "MUX4_8",
    titleZh: "8位4选1选择器 MUX4_8",
    category: "advanced",
    kind: "auto_derived",
    order: 40,
    iface: `module MUX4_8 (\n  input [7:0] d0,\n  input [7:0] d1,\n  input [7:0] d2,\n  input [7:0] d3,\n  input [1:0] sel,\n  output [7:0] y\n);`,
    templateCode: `module MUX4_8 (\n  input [7:0] d0,\n  input [7:0] d1,\n  input [7:0] d2,\n  input [7:0] d3,\n  input [1:0] sel,\n  output [7:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：8 位宽 4 选 1 多路选择器。`,
    referenceNand: 96,
    prerequisites: ["MUX4"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "MUX4", factor: 8 },
    hasTests: false,
  },
  {
    key: "MUX4_16",
    titleZh: "16位4选1选择器 MUX4_16",
    category: "advanced",
    kind: "auto_derived",
    order: 41,
    iface: `module MUX4_16 (\n  input [15:0] d0,\n  input [15:0] d1,\n  input [15:0] d2,\n  input [15:0] d3,\n  input [1:0] sel,\n  output [15:0] y\n);`,
    templateCode: `module MUX4_16 (\n  input [15:0] d0,\n  input [15:0] d1,\n  input [15:0] d2,\n  input [15:0] d3,\n  input [1:0] sel,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：16 位宽 4 选 1 多路选择器。`,
    referenceNand: 192,
    prerequisites: ["MUX4"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "MUX4", factor: 16 },
    hasTests: false,
  },
  {
    key: "MUX8_8",
    titleZh: "8位8选1选择器 MUX8_8",
    category: "advanced",
    kind: "auto_derived",
    order: 42,
    iface: `module MUX8_8 (\n  input [7:0] d0,\n  input [7:0] d1,\n  input [7:0] d2,\n  input [7:0] d3,\n  input [7:0] d4,\n  input [7:0] d5,\n  input [7:0] d6,\n  input [7:0] d7,\n  input [2:0] sel,\n  output [7:0] y\n);`,
    templateCode: `module MUX8_8 (\n  input [7:0] d0,\n  input [7:0] d1,\n  input [7:0] d2,\n  input [7:0] d3,\n  input [7:0] d4,\n  input [7:0] d5,\n  input [7:0] d6,\n  input [7:0] d7,\n  input [2:0] sel,\n  output [7:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由两颗 \`MUX4_8\` 与一颗 \`MUX2_8\` 组成的 8 位宽 8 选 1 选择器。`,
    referenceNand: 224,
    prerequisites: ["MUX4"],
    autoUnlocks: [],
    derivedRule: {
      type: "linear",
      terms: [
        { source: "MUX4_8", factor: 2 },
        { source: "MUX2_8", factor: 1 },
      ],
    },
    hasTests: false,
  },
  {
    key: "MUX8_16",
    titleZh: "16位8选1选择器 MUX8_16",
    category: "advanced",
    kind: "auto_derived",
    order: 43,
    iface: `module MUX8_16 (\n  input [15:0] d0,\n  input [15:0] d1,\n  input [15:0] d2,\n  input [15:0] d3,\n  input [15:0] d4,\n  input [15:0] d5,\n  input [15:0] d6,\n  input [15:0] d7,\n  input [2:0] sel,\n  output [15:0] y\n);`,
    templateCode: `module MUX8_16 (\n  input [15:0] d0,\n  input [15:0] d1,\n  input [15:0] d2,\n  input [15:0] d3,\n  input [15:0] d4,\n  input [15:0] d5,\n  input [15:0] d6,\n  input [15:0] d7,\n  input [2:0] sel,\n  output [15:0] y\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由两颗 \`MUX4_16\` 与一颗 \`MUX2_16\` 组成的 16 位宽 8 选 1 选择器。`,
    referenceNand: 448,
    prerequisites: ["MUX4"],
    autoUnlocks: [],
    derivedRule: {
      type: "linear",
      terms: [
        { source: "MUX4_16", factor: 2 },
        { source: "MUX2_16", factor: 1 },
      ],
    },
    hasTests: false,
  },
  {
    key: "DMUX8",
    titleZh: "1分8解复用器 DMUX8",
    category: "advanced",
    kind: "auto_derived",
    order: 44,
    iface: `module DMUX8 (\n  input d,\n  input [2:0] sel,\n  output y0,\n  output y1,\n  output y2,\n  output y3,\n  output y4,\n  output y5,\n  output y6,\n  output y7\n);`,
    templateCode: `module DMUX8 (\n  input d,\n  input [2:0] sel,\n  output y0,\n  output y1,\n  output y2,\n  output y3,\n  output y4,\n  output y5,\n  output y6,\n  output y7\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由一颗 \`DMUX2\` 与两颗 \`DMUX4\` 组成的 1 分 8 分配器。`,
    referenceNand: 35,
    prerequisites: ["DMUX4"],
    autoUnlocks: [],
    derivedRule: {
      type: "linear",
      terms: [
        { source: "DMUX2", factor: 1 },
        { source: "DMUX4", factor: 2 },
      ],
    },
    hasTests: false,
  },
  {
    key: "ADD16",
    titleZh: "16位加法器 ADD16",
    category: "advanced",
    kind: "auto_derived",
    order: 45,
    iface: `module ADD16 (\n  input [15:0] a,\n  input [15:0] b,\n  input cin,\n  output [15:0] sum,\n  output cout\n);`,
    templateCode: `module ADD16 (\n  input [15:0] a,\n  input [15:0] b,\n  input cin,\n  output [15:0] sum,\n  output cout\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由两颗 \`ADD8\` 级联而成的 16 位加法器。`,
    referenceNand: 240,
    prerequisites: ["ADD8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "ADD8", factor: 2 },
    hasTests: false,
  },
  {
    key: "ALU16",
    titleZh: "16位算术逻辑单元 ALU16",
    category: "advanced",
    kind: "auto_derived",
    order: 46,
    iface: `module ALU16 (\n  input [15:0] a,\n  input [15:0] b,\n  input [2:0] op,\n  output [15:0] y,\n  output zf,\n  output nf\n);`,
    templateCode: `module ALU16 (\n  input [15:0] a,\n  input [15:0] b,\n  input [2:0] op,\n  output [15:0] y,\n  output zf,\n  output nf\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：ET-16 处理器的 16 位算术逻辑单元，操作码 \`op[2:0]\` 与 \`ALU8\` 完全一致。`,
    referenceNand: 840,
    prerequisites: ["ALU8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "ALU8", factor: 2 },
    hasTests: false,
  },

  // ================= 时序与存储电路 =================
  {
    key: "DFF",
    titleZh: "D触发器 DFF",
    category: "memory",
    kind: "primitive",
    order: 50,
    iface: `module DFF (
  input d,
  output q
);`,
    templateCode: `module DFF (\n  input d,\n  output q\n);\nendmodule\n`,
    specificationZh: `功能说明：
--------
\`DFF\`（D 型触发器）是时序逻辑的原子记忆元件。它在每个时钟周期保存输入端 \`d\` 的值，并在**下一个时钟周期**从输出端 \`q\` 输出，即 \`q(t) = d(t - 1)\`（上电初始值为 \`0\`）。

输入输出示例（按时钟周期）：
------------------------
 d || q
 -------
 0 || 0
 1 || 0
 1 || 1
 0 || 1
 0 || 0`,
    referenceNand: 6,
    prerequisites: ["MUX4", "DMUX4"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: false,
  },
  {
    key: "REG1",
    titleZh: "1位寄存器 REG1",
    category: "memory",
    kind: "task",
    order: 51,
    iface: `module REG1 (
  input d,
  input wen,
  output q
);`,
    templateCode: `module REG1 (
  input d,
  input wen,
  output q
);
  // TODO: 结合 DFF 与 MUX2 实现带写使能 wen 的 1 位保持寄存器
  // 提示：用 wire q_cur 承接 DFF.q，同时反馈给 MUX2.d0 与输出 q

endmodule
`,
    specificationZh: `功能说明：
--------
\`REG1\`（1 位寄存器）在 \`DFF\` 基础上增加写使能信号 \`wen\`：
- 当 \`wen = 1\` 时，在下一时钟周期更新内部状态为 \`d\`；
- 当 \`wen = 0\` 时，持续保持并输出原有状态。

注意：ET-HDL 不允许直接读取 \`output q\`，请声明内部线网 \`wire q_cur;\` 承接 \`DFF\` 的输出，再用 \`assign q = q_cur;\` 引出到端口。

输入输出示例：
------------
 d | wen || q
 -------------
 0 | 0   || 0
 1 | 0   || 0
 1 | 1   || 0
 0 | 0   || 1
 0 | 1   || 1
 0 | 0   || 0`,
    referenceNand: 10,
    prerequisites: ["MUX4", "DMUX4"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "REG8",
    titleZh: "8位寄存器 REG8",
    category: "memory",
    kind: "task",
    order: 52,
    iface: `module REG8 (
  input [7:0] d,
  input wen,
  output [7:0] q
);`,
    templateCode: `module REG8 (
  input [7:0] d,
  input wen,
  output [7:0] q
);
  // TODO: 实例化 8 颗 REG1，共享同一根写使能信号 wen

endmodule
`,
    specificationZh: `功能说明：
--------
\`REG8\` 并行存储 8 位数据：当 \`wen = 1\` 时在下一时钟沿锁存 \`d[7:0]\`，否则保持原有 8 位数值不变。完成后自动派生 \`REG16\`。`,
    referenceNand: 80,
    prerequisites: ["REG1"],
    autoUnlocks: ["REG16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "RAM8",
    titleZh: "8字×16位存储器 RAM8",
    category: "memory",
    kind: "task",
    order: 53,
    iface: `module RAM8 (
  input [15:0] wdata,
  input [2:0] addr,
  input wen,
  output [15:0] rdata
);`,
    templateCode: `module RAM8 (
  input [15:0] wdata,
  input [2:0] addr,
  input wen,
  output [15:0] rdata
);
  // TODO: 使用 DMUX8 分发写使能、8 颗 REG16 存储数据、MUX8_16 组合读取

endmodule
`,
    specificationZh: `功能说明：
--------
\`RAM8\` 包含 8 个独立可寻址的 16 位存储单元（地址 \`addr[2:0]\` 范围 \`0~7\`）：
- **组合读**：\`rdata[15:0]\` 始终输出当前 \`addr\` 指向单元的数值；
- **同步写**：仅当 \`wen = 1\` 时，在下一时钟沿将 \`wdata[15:0]\` 写入 \`addr\` 指向的那唯一一个单元，其余单元保持不变。

完成后平台将自动派生 \`RAM64\` 与 \`RAM4K\`。`,
    referenceNand: 1800,
    prerequisites: ["REG8"],
    autoUnlocks: ["RAM64", "RAM4K"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "PC16",
    titleZh: "16位程序计数器 PC16",
    category: "memory",
    kind: "task",
    order: 54,
    iface: `module PC16 (
  input [15:0] target,
  input load,
  input rst,
  output [15:0] pc
);`,
    templateCode: `module PC16 (
  input [15:0] target,
  input load,
  input rst,
  output [15:0] pc
);
  // TODO: 实现 16 位程序计数器，优先级：rst > load > pc + 1
  // 提示：可复用 ADD16（cin=1'b1, b=16'h0000）、MUX2_16 与 REG16

endmodule
`,
    specificationZh: `功能说明：
--------
\`PC16\`（程序计数器）保存当前正在执行的指令地址，在每个时钟沿按如下优先级更新：
1. 若 \`rst = 1\`：下一周期清零为 \`16'h0000\`（最高优先级）；
2. 否则若 \`load = 1\`：下一周期跳转载入 \`target[15:0]\`；
3. 否则：下一周期自动递增为 \`pc + 1\`（\`16'hFFFF\` 自然回绕为 \`16'h0000\`）。`,
    referenceNand: 528,
    prerequisites: ["ADD8", "REG8"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "REGFILE4",
    titleZh: "4×16位通用寄存器堆 REGFILE4",
    category: "memory",
    kind: "task",
    order: 55,
    iface: `module REGFILE4 (
  input [1:0] raddr1,
  input [1:0] raddr2,
  input [1:0] waddr,
  input [15:0] wdata,
  input wen,
  output [15:0] rdata1,
  output [15:0] rdata2
);`,
    templateCode: `module REGFILE4 (
  input [1:0] raddr1,
  input [1:0] raddr2,
  input [1:0] waddr,
  input [15:0] wdata,
  input wen,
  output [15:0] rdata1,
  output [15:0] rdata2
);
  // TODO: 构建 4 个 16 位通用寄存器 R0~R3，支持双端口组合读与单端口同步写
  // 提示：1 颗 DMUX4 + 4 颗 REG16 + 2 颗 MUX4_16

endmodule
`,
    specificationZh: `功能说明：
--------
\`REGFILE4\` 是 ET-16 RISC 处理器的核心通用寄存器堆，内置 \`R0 ~ R3\` 共 4 个 16 位寄存器：
- **双端口异步/组合读**：同时按 \`raddr1\` 与 \`raddr2\` 输出 \`rdata1\` 和 \`rdata2\`，允许同一条指令同时读取两个操作数；
- **单端口同步写**：当 \`wen = 1\` 时，在下一时钟沿将 \`wdata\` 写入 \`waddr\` 指定的寄存器。`,
    referenceNand: 1040,
    prerequisites: ["REG8"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },

  // 自动派生 - 存储器
  {
    key: "REG16",
    titleZh: "16位寄存器 REG16",
    category: "memory",
    kind: "auto_derived",
    order: 56,
    iface: `module REG16 (\n  input [15:0] d,\n  input wen,\n  output [15:0] q\n);`,
    templateCode: `module REG16 (\n  input [15:0] d,\n  input wen,\n  output [15:0] q\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由两颗 \`REG8\` 组成的 16 位寄存器。`,
    referenceNand: 160,
    prerequisites: ["REG8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "REG8", factor: 2 },
    hasTests: false,
  },
  {
    key: "RAM64",
    titleZh: "64字×16位存储器 RAM64",
    category: "memory",
    kind: "auto_derived",
    order: 57,
    iface: `module RAM64 (\n  input [15:0] wdata,\n  input [5:0] addr,\n  input wen,\n  output [15:0] rdata\n);`,
    templateCode: `module RAM64 (\n  input [15:0] wdata,\n  input [5:0] addr,\n  input wen,\n  output [15:0] rdata\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由 8 颗 \`RAM8\`、1 颗 \`DMUX8\` 和 1 颗 \`MUX8_16\` 组成的 64×16 位存储器。`,
    referenceNand: 14883,
    prerequisites: ["RAM8"],
    autoUnlocks: [],
    derivedRule: {
      type: "linear",
      terms: [
        { source: "RAM8", factor: 8 },
        { source: "DMUX8", factor: 1 },
        { source: "MUX8_16", factor: 1 },
      ],
    },
    hasTests: false,
  },
  {
    key: "RAM4K",
    titleZh: "4K字×16位存储器 RAM4K",
    category: "memory",
    kind: "auto_derived",
    order: 58,
    iface: `module RAM4K (\n  input [15:0] wdata,\n  input [11:0] addr,\n  input wen,\n  output [15:0] rdata\n);`,
    templateCode: `module RAM4K (\n  input [15:0] wdata,\n  input [11:0] addr,\n  input wen,\n  output [15:0] rdata\n);\nendmodule\n`,
    specificationZh: `功能说明：\n--------\n自动派生元件：由两级 8 叉树（64 颗 \`RAM64\` + 9 颗 \`DMUX8\` + 9 颗 \`MUX8_16\`）构成的 4096×16 位存储器。`,
    referenceNand: 956859,
    prerequisites: ["RAM8"],
    autoUnlocks: [],
    derivedRule: {
      type: "linear",
      terms: [
        { source: "RAM64", factor: 64 },
        { source: "DMUX8", factor: 9 },
        { source: "MUX8_16", factor: 9 },
      ],
    },
    hasTests: false,
  },

  // ================= ET-16 处理器 =================
  {
    key: "CTRL_UNIT",
    titleZh: "ET-16 控制译码单元 CTRL_UNIT",
    category: "cpu",
    kind: "task",
    order: 60,
    iface: `module CTRL_UNIT (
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
);`,
    templateCode: `module CTRL_UNIT (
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
  // 提示：指令字段直连
  // assign rd    = inst[11:10];
  // assign rs1   = inst[9:8];
  // assign rs2   = inst[7:6];
  // assign imm16 = {{8{inst[7]}}, inst[7:0]};
  // TODO: 根据 inst[15:12]（opcode）生成控制信号

endmodule
`,
    specificationZh: `功能说明：
--------
\`CTRL_UNIT\` 负责对原创 ET-16 单周期 RISC 指令集的 16 位机器指令 \`inst[15:0]\` 进行译码，输出驱动寄存器堆、ALU、数据内存和程序计数器的全部控制信号。

ET-16 指令编码表（opcode = \`inst[15:12]\`）：
-----------------------------------------
 opcode | 助记符 | 格式与语义
 ------------------------------
 0000   | ADD    | R[rd] = R[rs1] + R[rs2]（alu_op=000）
 0001   | SUB    | R[rd] = R[rs1] - R[rs2]（alu_op=001）
 0010   | AND    | R[rd] = R[rs1] & R[rs2]（alu_op=010）
 0011   | OR     | R[rd] = R[rs1] | R[rs2]（alu_op=011）
 0100   | XOR    | R[rd] = R[rs1] ^ R[rs2]（alu_op=100）
 0101   | NOT    | R[rd] = ~R[rs1]（alu_op=101）
 0110   | MOV    | R[rd] = R[rs1]（alu_op=110）
 0111   | INC    | R[rd] = R[rs1] + 1（alu_op=111）
 1000   | LDI    | R[rd] = sign_ext(inst[7:0])
 1001   | LD     | R[rd] = MEM[R[rs1]]
 1010   | ST     | MEM[R[rs1]] = R[rs2]
 1011   | JMP    | PC = R[rs1]
 1100   | JZ     | if (R[rs1] == 0) PC = R[rs2]
 1101   | JN     | if (R[rs1][15] == 1) PC = R[rs2]
 1110   | NOP    | 空操作
 1111   | NOP    | 保留空操作

控制信号约定：
------------
- \`rd = inst[11:10]\`，\`rs1 = inst[9:8]\`，\`rs2 = inst[7:6]\`；
- \`imm16 = {{8{inst[7]}}, inst[7:0]}\`（8 位有符号立即数符号扩展至 16 位）；
- \`alu_op\`：当 \`inst[15] = 0\` 时等于 \`inst[14:12]\`；当 \`inst[15] = 1\` 时固定为 \`3'b110\`（\`PASS_A\`，供 \`JZ\`/\`JN\` 直接检查 \`R[rs1]\` 的 \`zf\`/\`nf\`）；
- \`reg_wen\`：R-型（\`inst[15]=0\`）、\`LDI\`、\`LD\` 为 \`1\`，其余为 \`0\`；
- \`wb_sel\`：\`2'b00\` = ALU 结果（R-型及默认）；\`2'b01\` = \`mem_rdata\`（\`LD\`）；\`2'b10\` = \`imm16\`（\`LDI\`）；
- \`mem_wen\`：仅 \`ST\` 为 \`1\`；
- \`jmp_uncond\` / \`jmp_zero\` / \`jmp_neg\`：分别仅在 \`JMP\` / \`JZ\` / \`JN\` 时为 \`1\`。`,
    referenceNand: 55,
    prerequisites: ["ALU8", "RAM8", "PC16", "REGFILE4"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "CPU_ET16",
    titleZh: "16位 RISC 处理器 CPU_ET16",
    category: "cpu",
    kind: "task",
    order: 61,
    iface: `module CPU_ET16 (
  input [15:0] inst,
  input [15:0] mem_rdata,
  input rst,
  output [15:0] pc,
  output [15:0] mem_addr,
  output [15:0] mem_wdata,
  output mem_wen
);`,
    templateCode: `module CPU_ET16 (
  input [15:0] inst,
  input [15:0] mem_rdata,
  input rst,
  output [15:0] pc,
  output [15:0] mem_addr,
  output [15:0] mem_wdata,
  output mem_wen
);
  // TODO: 整合 CTRL_UNIT、REGFILE4、ALU16、MUX4_16、MUX2_16、PC16 与分支门
  // 1. CTRL_UNIT 解析 inst，产出 rd/rs1/rs2/alu_op/imm16 与各类控制信号
  // 2. REGFILE4 读取 R[rs1] -> rdata1，R[rs2] -> rdata2，并在 reg_wen=1 时写回 wb_data
  // 3. ALU16 计算 rdata1 与 rdata2，产出 alu_y / zf / nf
  // 4. MUX4_16 按 wb_sel 选择写回值：d0=alu_y, d1=mem_rdata, d2=imm16, d3=16'h0000
  // 5. 访存直连：mem_addr = rdata1, mem_wdata = rdata2
  // 6. 分支控制：
  //    - pc_load = jmp_uncond | (jmp_zero & zf) | (jmp_neg & nf)
  //    - pc_target = jmp_uncond ? rdata1 : rdata2 (用 MUX2_16 实现)
  // 7. PC16(target=pc_target, load=pc_load, rst=rst) -> pc

endmodule
`,
    specificationZh: `功能说明：
--------
\`CPU_ET16\` 是本课程的终极里程碑——一颗基于原创 ET-16 指令集架构的 **16 位哈佛结构单周期 RISC 处理器**。

它通过 \`pc\` 和 \`inst\` 连接外部只读指令存储器，通过 \`mem_addr\`、\`mem_wdata\`、\`mem_rdata\` 和 \`mem_wen\` 连接外部数据存储器。

数据通路连接规范：
----------------
- **控制译码**：将 \`inst\` 送入 \`CTRL_UNIT\`；
- **寄存器堆**：\`REGFILE4\` 读取 \`raddr1 = rs1\`、\`raddr2 = rs2\`，产出 \`rdata1\`、\`rdata2\`；写入端连接 \`waddr = rd\`、\`wdata = wb_data\`、\`wen = reg_wen\`；
- **算术逻辑单元**：\`ALU16\` 输入 \`a = rdata1\`、\`b = rdata2\`、\`op = alu_op\`，产出 \`alu_y\`、\`zf\`、\`nf\`；
- **写回选择**：\`MUX4_16\` 根据 \`wb_sel\` 选择 \`wb_data\`：\`d0 = alu_y\`、\`d1 = mem_rdata\`、\`d2 = imm16\`、\`d3 = 16'h0000\`；
- **数据内存接口**：\`mem_addr = rdata1\`、\`mem_wdata = rdata2\`、\`mem_wen = ctrl.mem_wen\`；
- **分支跳转逻辑**：
  - 无条件跳转 \`JMP\` 目标为 \`rdata1\`，条件跳转 \`JZ\`/\`JN\` 目标为 \`rdata2\`（使用 \`MUX2_16\` 按 \`jmp_uncond\` 切换）；
  - \`pc_load = jmp_uncond OR (jmp_zero AND zf) OR (jmp_neg AND nf)\`；
- **程序计数器**：\`PC16\` 接入 \`target = pc_target\`、\`load = pc_load\`、\`rst = rst\`，输出 \`pc\`。

输入输出测试程序说明：
--------------------
平台测试会注入一段完整的 ET-16 机器码程序，逐拍校验 \`rst\` 复位、\`LDI\` 正/负立即数符号扩展、全部 8 种 R-型运算、\`ST\`/\`LD\` 访存、\`JZ\`/\`JN\`/\`JMP\` 分支以及循环累加逻辑。`,
    referenceNand: 3400,
    prerequisites: ["CTRL_UNIT"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
];
