import type { MissionDef } from "../types.js";

export const MISSIONS_DATA: MissionDef[] = [
  // ================= 新手引导 =================
  {
    key: "LAB0_START",
    titleZh: "认识芯片与连线",
    category: "tutorial",
    kind: "tutorial",
    order: 1,
    iface: `chip LAB0_START
in: in1, in2
out: out1, out2[1:0]`,
    templateCode: `// 欢迎来到「芯源计划」
// 搭电路只需要两步：1. 像 C++ 一样声明芯片；2. 用箭头 -> 把导线连起来！
// 和 C++ 一样，每条语句末尾必须加分号 ;

// 第一步：拿一颗 NAND（与非门）芯片，给它起个名字叫 n1
NAND n1;

// 第二步：把输入引脚连到芯片，再把芯片的输出引脚连到本关输出
in1 -> n1.in1; in2 -> n1.in2;
n1.out -> out1;

// 第三步：用方括号 [高位, 低位] 把两条线拼成一条 2 位总线
[in1, in2] -> out2;

// 现在按 Ctrl+Enter（或点上方「运行仿真」）试试看！
`,
    specificationZh: `功能说明：
--------
这一关带你 1 分钟学会怎么“摆芯片、拉导线”！

写法就像 C++ 一样简单，每条语句末尾必须加分号 \`;\`，只有两件事：
- **摆芯片**：\`NAND n1;\`（如果要两颗，写成 \`NAND n1, n2;\`）
- **拉导线**：\`起点 -> 终点;\`（一根线要同时接两个地方，用逗号分叉：\`in -> n1.in1, n1.in2;\`）

本关已经在右边写好了可以直接通过的 4 行代码：
- \`NAND n1;\`：摆出一颗 \`NAND\` 芯片，叫 \`n1\`；
- \`in1 -> n1.in1; in2 -> n1.in2;\`：把输入 \`in1\`、\`in2\` 分别插进 \`n1\` 的两个输入脚；
- \`n1.out -> out1;\`：把 \`n1\` 的输出脚 \`out\` 连到本关输出 \`out1\`；
- \`[in1, in2] -> out2;\`：把两根线拼成 2 位总线（左边是高位，右边是低位）。

小提示：
------
- 按 \`Ctrl+Enter\` 或点击「运行仿真」查看结果；
- 试着把 \`[in1, in2]\` 改成 \`[in2, in1]\` 再运行一次，看看下面哪几行会变红！

真值表：
------
 in1 | in2 || out1 | out2
 -------------------------
 0   | 0   || 1    | 00
 0   | 1   || 1    | 01
 1   | 0   || 1    | 10
 1   | 1   || 0    | 11`,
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
    iface: `chip NAND
in: in1, in2
out: out`,
    templateCode: `// NAND 是系统送你的最基础芯片：
// 声明：NAND n1;
// 连线：in1 -> n1.in1; in2 -> n1.in2; n1.out -> ...;
`,
    specificationZh: `功能说明：
--------
\`NAND\`（与非门）是整个数字世界最基础的积木。只有当输入 \`in1\` 和 \`in2\` 同时为 \`1\` 时，输出 \`out\` 才是 \`0\`；其他情况输出都是 \`1\`。

所有逻辑门、加法器、内存甚至整台 CPU，都可以只用 \`NAND\` 搭出来！

真值表：
------
 in1 | in2 || out
 -----------------
 0   | 0   || 1
 0   | 1   || 1
 1   | 0   || 1
 1   | 1   || 0`,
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
    iface: `chip NOT
in: in
out: out`,
    templateCode: `// TODO: 只用 1 颗 NAND 把输入 in 翻转（0 变 1，1 变 0）
// 提示：可以把 in 同时分叉连到 n1 的两个输入脚：in -> n1.in1, n1.in2;
`,
    specificationZh: `功能说明：
--------
\`NOT\`（非门 / 反相器）会把输入信号 \`in\` 翻过来：输入 \`0\` 就输出 \`1\`，输入 \`1\` 就输出 \`0\`。

设计提示：
--------
看看 \`NAND\` 真值表的第一行和最后一行：把 \`in\` 同时连进 \`NAND\` 的 \`in1\` 和 \`in2\` 两个脚（\`in -> n1.in1, n1.in2;\`），输出就是取反！只需 **1 颗 NAND**。

真值表：
------
 in || out
 ----------
 0  || 1
 1  || 0`,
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
    iface: `chip AND
in: in1, in2
out: out`,
    templateCode: `// TODO: 摆出 1 颗 NAND 和 1 颗 NOT，把 NAND 的输出连进 NOT 的输入
`,
    specificationZh: `功能说明：
--------
\`AND\`（与门）表示“而且”：只有 \`in1\` 和 \`in2\` **同时为 1** 时，输出 \`out\` 才是 \`1\`，否则都是 \`0\`。

设计提示：
--------
\`NAND\` 是“与非”，把它的输出脚 \`n1.out\` 接到刚做好的 \`NOT\` 输入脚 \`inv.in\`，再把 \`inv.out\` 连到输出 \`out\`，就变成了“与”！

真值表：
------
 in1 | in2 || out
 -----------------
 0   | 0   || 0
 0   | 1   || 0
 1   | 0   || 0
 1   | 1   || 1`,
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
    iface: `chip OR
in: in1, in2
out: out`,
    templateCode: `// TODO: 用 2 颗 NOT（如 NOT inv1, inv2;）和 1 颗 NAND 搭出或门 OR
`,
    specificationZh: `功能说明：
--------
\`OR\`（或门）表示“或者”：只要 \`in1\`、\`in2\` 里**至少有一个是 1**，输出就是 \`1\`；两个都是 \`0\` 才输出 \`0\`。

设计提示：
--------
先把 \`in1\` 和 \`in2\` 分别送进两颗 \`NOT\` 取反，再把两个输出接到同一颗 \`NAND\` 的两个输入脚上（德摩根定律）。

真值表：
------
 in1 | in2 || out
 -----------------
 0   | 0   || 0
 0   | 1   || 1
 1   | 0   || 1
 1   | 1   || 1`,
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
    iface: `chip XOR
in: in1, in2
out: out`,
    templateCode: `// TODO: 搭出异或门 XOR（两个输入不一样输出 1，一样输出 0）
// 进阶挑战：试试只声明 NAND n0, n1, n2, n3; 就搭出来！
`,
    specificationZh: `功能说明：
--------
\`XOR\`（异或门）判断两个输入是不是**不一样**：不同输出 \`1\`，相同输出 \`0\`。

设计提示：
--------
- 简单思路：用 \`OR\` 判断“至少一个 1”，用 \`NAND\` 判断“不全是 1”，再把两根输出线连进 \`AND\`；
- 最省芯片方案（**4 颗 NAND**）：\`n0\` 接 \`in1, in2\`；\`n1\` 接 \`in1, n0.out\`；\`n2\` 接 \`in2, n0.out\`；\`n3\` 接 \`n1.out, n2.out\`。

真值表：
------
 in1 | in2 || out
 -----------------
 0   | 0   || 0
 0   | 1   || 1
 1   | 0   || 1
 1   | 1   || 0`,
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
    iface: `chip NOT8
in: in[7:0]
out: out[7:0]`,
    templateCode: `// TODO: 声明 8 颗 NOT，按 0~7 逐位连线
NOT u0, u1, u2, u3, u4, u5, u6, u7;
in[0] -> u0.in; u0.out -> out[0];
`,
    specificationZh: `功能说明：
--------
\`NOT8\` 把 8 位总线 \`in[7:0]\` 里的每一根线单独翻转，输出到 \`out[7:0]\`。最右边是第 \`0\` 位 \`in[0]\`，最左边是第 \`7\` 位 \`in[7]\`。

完成后系统会自动解锁 \`NOT16\`、\`NAND8\` 和 \`NAND16\`！

输入输出示例：
------------
 in       || out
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
    iface: `chip AND8
in: in1[7:0], in2[7:0]
out: out[7:0]`,
    templateCode: `// TODO: 声明 8 颗 AND，把 in1[0..7] 和 in2[0..7] 逐位接进去
AND u0, u1, u2, u3, u4, u5, u6, u7;
in1[0] -> u0.in1; in2[0] -> u0.in2; u0.out -> out[0];
`,
    specificationZh: `功能说明：
--------
\`AND8\` 把两条 8 位总线 \`in1[7:0]\` 和 \`in2[7:0]\` 对应的每一位两两送进 \`AND\`。

完成后系统会自动解锁 \`AND16\`、\`OR8\`、\`OR16\`、\`XOR8\` 和 \`XOR16\`！

输入输出示例：
------------
 in1      | in2      || out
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
    titleZh: "8位判非零门 OR8_REDUCE",
    category: "logic",
    kind: "task",
    order: 17,
    iface: `chip OR8_REDUCE
in: in[7:0]
out: out`,
    templateCode: `// TODO: 像淘汰赛一样用 OR 把 8 位两两合并：8 -> 4 -> 2 -> 1
OR p0, p1, p2, p3, q0, q1, top;
`,
    specificationZh: `功能说明：
--------
\`OR8_REDUCE\` 检查 8 位输入 \`in[7:0]\` 里**是不是至少有一位为 1**。只要有任意一位是 \`1\`，输出 \`out\` 就是 \`1\`；全都是 \`0\` 时输出 \`0\`。

完成后自动解锁 \`OR16_REDUCE\`。

输入输出示例：
------------
 in       || out
 ---------------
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
    iface: `chip NOT16
in: in[15:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统已自动帮你把 \`NOT8\` 扩展成 16 位按位取反器。`,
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
    iface: `chip NAND8
in: in1[7:0], in2[7:0]
out: out[7:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动解锁的 8 位按位与非门。`,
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
    iface: `chip NAND16
in: in1[15:0], in2[15:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动解锁的 16 位按位与非门。`,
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
    iface: `chip AND16
in: in1[15:0], in2[15:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统已自动帮你把 \`AND8\` 扩展成 16 位按位与门。`,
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
    iface: `chip OR8
in: in1[7:0], in2[7:0]
out: out[7:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动解锁的 8 位按位或门。`,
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
    iface: `chip OR16
in: in1[15:0], in2[15:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动解锁的 16 位按位或门。`,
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
    iface: `chip XOR8
in: in1[7:0], in2[7:0]
out: out[7:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动解锁的 8 位按位异或门。`,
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
    iface: `chip XOR16
in: in1[15:0], in2[15:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动解锁的 16 位按位异或门。`,
    referenceNand: 64,
    prerequisites: ["AND8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "XOR", factor: 16 },
    hasTests: false,
  },
  {
    key: "OR16_REDUCE",
    titleZh: "16位判非零门 OR16_REDUCE",
    category: "logic",
    kind: "auto_derived",
    order: 26,
    iface: `chip OR16_REDUCE
in: in[15:0]
out: out`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由两颗 \`OR8_REDUCE\` 加一颗 \`OR\` 门组成，判断 16 位总线是否不全为 0。`,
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
    titleZh: "2选1选择器 MUX2",
    category: "advanced",
    kind: "task",
    order: 30,
    iface: `chip MUX2
in: in1, in2, sel
out: out`,
    templateCode: `// TODO: sel 为 0 时输出 in1；sel 为 1 时输出 in2
// 提示：可用 NOT、AND a0, a1; 和 OR
`,
    specificationZh: `功能说明：
--------
\`MUX2\` 就像铁道道岔，根据开关 \`sel\` 决定输出哪一路：
- \`sel = 0\`：输出 \`in1\`；
- \`sel = 1\`：输出 \`in2\`。

设计提示：
--------
- 常规方案：\`(in1 AND NOT(sel)) OR (in2 AND sel)\`；
- 进阶挑战：试试只声明 **4 颗 NAND** 搭出来！

真值表（精简）：
--------------
 sel | in1 | in2 || out
 ----------------------
 0   | 0   | 0   || 0
 0   | 1   | 0   || 1
 0   | 0   | 1   || 0
 1   | 0   | 0   || 0
 1   | 1   | 0   || 0
 1   | 0   | 1   || 1`,
    referenceNand: 4,
    prerequisites: ["AND8", "OR8_REDUCE"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "DMUX2",
    titleZh: "1分2分配器 DMUX2",
    category: "advanced",
    kind: "task",
    order: 31,
    iface: `chip DMUX2
in: in, sel
out: out1, out2`,
    templateCode: `// TODO: sel=0 时 out1=in、out2=0；sel=1 时 out1=0、out2=in
`,
    specificationZh: `功能说明：
--------
\`DMUX2\` 把 1 路数据 \`in\` 根据 \`sel\` 送到对应的出口，另一个出口保持 \`0\`。

真值表：
------
 in | sel || out1 | out2
 -----------------------
 0  | 0   || 0    | 0
 0  | 1   || 0    | 0
 1  | 0   || 1    | 0
 1  | 1   || 0    | 1`,
    referenceNand: 5,
    prerequisites: ["AND8", "OR8_REDUCE"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "MUX4",
    titleZh: "4选1选择器 MUX4",
    category: "advanced",
    kind: "task",
    order: 32,
    iface: `chip MUX4
in: in1, in2, in3, in4, sel[1:0]
out: out`,
    templateCode: `// TODO: 声明 3 颗 MUX2（MUX2 lo, hi, top;），用 sel[0] 和 sel[1] 分两级选择
`,
    specificationZh: `功能说明：
--------
\`MUX4\` 根据 2 位开关 \`sel[1:0]\` 从 \`in1..in4\` 里挑出 1 路送到 \`out\`：
- \`0b00\` -> \`in1\`，\`0b01\` -> \`in2\`，\`0b10\` -> \`in3\`，\`0b11\` -> \`in4\`。

提示：\`sel[0]\` 可以用逗号同时分叉连到两颗第一级选择器：\`sel[0] -> lo.sel, hi.sel;\`！

完成后自动解锁 \`MUX2_8\`、\`MUX2_16\`、\`MUX4_8\`、\`MUX4_16\`、\`MUX8_8\` 和 \`MUX8_16\`。`,
    referenceNand: 12,
    prerequisites: ["MUX2"],
    autoUnlocks: ["MUX2_8", "MUX2_16", "MUX4_8", "MUX4_16", "MUX8_8", "MUX8_16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "DMUX4",
    titleZh: "1分4分配器 DMUX4",
    category: "advanced",
    kind: "task",
    order: 33,
    iface: `chip DMUX4
in: in, sel[1:0]
out: out1, out2, out3, out4`,
    templateCode: `// TODO: 声明 3 颗 DMUX2（DMUX2 top, lo, hi;），先用 sel[1] 分成高低两组
`,
    specificationZh: `功能说明：
--------
\`DMUX4\` 根据 \`sel[1:0]\` 把输入 \`in\` 送到 \`out1..out4\` 中唯一选中的出口，其余为 \`0\`。

完成后自动解锁 \`DMUX8\`。

输入输出示例（in=1）：
--------------------
 sel || out1 | out2 | out3 | out4
 --------------------------------
 00  || 1    | 0    | 0    | 0
 01  || 0    | 1    | 0    | 0
 10  || 0    | 0    | 1    | 0
 11  || 0    | 0    | 0    | 1`,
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
    iface: `chip HALF_ADD
in: in1, in2
out: sum, carry`,
    templateCode: `// TODO: 声明 XOR 和 AND，分别计算本位和 sum 与进位 carry
`,
    specificationZh: `功能说明：
--------
\`HALF_ADD\`（半加器）把两个 1 位二进制数 \`in1\` 和 \`in2\` 相加，输出本位和 \`sum\` 和进位 \`carry\`。

真值表：
------
 in1 | in2 || sum | carry
 ------------------------
 0   | 0   || 0   | 0
 0   | 1   || 1   | 0
 1   | 0   || 1   | 0
 1   | 1   || 0   | 1`,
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
    iface: `chip FULL_ADD
in: in1, in2, cin
out: sum, cout`,
    templateCode: `// TODO: 声明两颗 HALF_ADD 和一颗 OR，把 in1+in2 再加上 cin
`,
    specificationZh: `功能说明：
--------
\`FULL_ADD\`（全加器）把 \`in1\`、\`in2\` 和低位进位 \`cin\` 加在一起，输出 \`sum\` 和新的进位 \`cout\`。

真值表：
------
 in1 | in2 | cin || sum | cout
 -----------------------------
 0   | 0   | 0   || 0   | 0
 0   | 0   | 1   || 1   | 0
 0   | 1   | 0   || 1   | 0
 0   | 1   | 1   || 0   | 1
 1   | 0   | 0   || 1   | 0
 1   | 0   | 1   || 0   | 1
 1   | 1   | 0   || 0   | 1
 1   | 1   | 1   || 1   | 1`,
    referenceNand: 15,
    prerequisites: ["HALF_ADD"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "ADD8",
    titleZh: "8位加法器 ADD8",
    category: "advanced",
    kind: "task",
    order: 36,
    iface: `chip ADD8
in: in1[7:0], in2[7:0], cin
out: sum[7:0], cout`,
    templateCode: `// TODO: 声明 8 颗 FULL_ADD，把上一颗的 cout 连到下一颗的 cin
FULL_ADD f0, f1, f2, f3, f4, f5, f6, f7;
in1[0] -> f0.in1; in2[0] -> f0.in2; cin -> f0.cin; f0.sum -> sum[0]; f0.cout -> f1.cin;
`,
    specificationZh: `功能说明：
--------
\`ADD8\` 像竖式加法一样串起 8 颗 \`FULL_ADD\`，计算 \`in1[7:0] + in2[7:0] + cin\`。完成后自动解锁 \`ADD16\`。

输入输出示例：
------------
 in1      | in2      | cin || sum      | cout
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
    iface: `chip ALU8
in: in1[7:0], in2[7:0], op[2:0]
out: out[7:0], zf, nf`,
    templateCode: `// TODO: 把 8 种运算都接到 MUX8_8 的 in1..in8 上，再连出 zf 和 nf
// 可用元件：ADD8, NOT8, AND8, OR8, XOR8, MUX8_8, OR8_REDUCE, NOT
`,
    specificationZh: `功能说明：
--------
\`ALU8\` 是 CPU 的“计算大脑”（8 位版），根据 3 位操作码 \`op[2:0]\` 从 8 种运算里选出结果放到 \`out[7:0]\`，并输出：
- \`zf\`（是不是 0）：\`mux.out -> out, orz.in; orz.out -> nzf.in; nzf.out -> zf;\`
- \`nf\`（是不是负数）：\`mux.out[7] -> nf;\`

操作码定义：
----------
 op  || 运算名称 | 连线方法
 -----------------------------
 000 || ADD      | \`ADD8\`（\`cin\` 接 \`0\`）-> \`mux.in1\`
 001 || SUB      | \`ADD8\`（\`in2\` 先过 \`NOT8\`，\`cin\` 接 \`1\`）-> \`mux.in2\`
 010 || AND      | \`AND8\` -> \`mux.in3\`
 011 || OR       | \`OR8\` -> \`mux.in4\`
 100 || XOR      | \`XOR8\` -> \`mux.in5\`
 101 || NOT      | \`NOT8\`（接 \`in1\`）-> \`mux.in6\`
 110 || PASS_A   | 直接把 \`in1\` 连到 \`mux.in7\`
 111 || INC      | \`ADD8\`（\`in2\` 接 \`0\`，\`cin\` 接 \`1\`）-> \`mux.in8\`

提示：输入 \`in1\` 可以一根线同时分叉接给多个元件！完成后自动解锁 \`ALU16\`。`,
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
    iface: `chip MUX2_8
in: in1[7:0], in2[7:0], sel
out: out[7:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生的 8 位宽 2 选 1 多路选择器。`,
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
    iface: `chip MUX2_16
in: in1[15:0], in2[15:0], sel
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生的 16 位宽 2 选 1 多路选择器。`,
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
    iface: `chip MUX4_8
in: in1[7:0], in2[7:0], in3[7:0], in4[7:0], sel[1:0]
out: out[7:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生的 8 位宽 4 选 1 多路选择器。`,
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
    iface: `chip MUX4_16
in: in1[15:0], in2[15:0], in3[15:0], in4[15:0], sel[1:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生的 16 位宽 4 选 1 多路选择器。`,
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
    iface: `chip MUX8_8
in: in1[7:0], in2[7:0], in3[7:0], in4[7:0], in5[7:0], in6[7:0], in7[7:0], in8[7:0], sel[2:0]
out: out[7:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由两颗 \`MUX4_8\` 和一颗 \`MUX2_8\` 组成的 8 位宽 8 选 1 选择器。`,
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
    iface: `chip MUX8_16
in: in1[15:0], in2[15:0], in3[15:0], in4[15:0], in5[15:0], in6[15:0], in7[15:0], in8[15:0], sel[2:0]
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由两颗 \`MUX4_16\` 和一颗 \`MUX2_16\` 组成的 16 位宽 8 选 1 选择器。`,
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
    titleZh: "1分8分配器 DMUX8",
    category: "advanced",
    kind: "auto_derived",
    order: 44,
    iface: `chip DMUX8
in: in, sel[2:0]
out: out1, out2, out3, out4, out5, out6, out7, out8`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由一颗 \`DMUX2\` 和两颗 \`DMUX4\` 组成的 1 分 8 分配器。`,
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
    iface: `chip ADD16
in: in1[15:0], in2[15:0], cin
out: sum[15:0], cout`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由两颗 \`ADD8\` 串成的 16 位加法器。`,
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
    iface: `chip ALU16
in: in1[15:0], in2[15:0], op[2:0]
out: out[15:0], zf, nf`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：16 位算术逻辑单元，操作码 \`op[2:0]\` 和 \`ALU8\` 完全一样。`,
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
    iface: `chip DFF
in: in
out: out`,
    templateCode: `// DFF 是系统送你的最基础“记忆”芯片：
// 声明：DFF f;
// 连线：... -> f.in; f.out -> ...;
`,
    specificationZh: `功能说明：
--------
\`DFF\`（D 型触发器）是能**记住 1 个数字**的基础芯片。每当“下一拍”到来时，它会把上一拍输入端 \`in\` 的值从输出端 \`out\` 吐出来（刚上电时记住的是 \`0\`）。

输入输出示例（按时间一拍一拍看）：
--------------------------------
 in || out
 ----------
 0  || 0
 1  || 0
 1  || 1
 0  || 1
 0  || 0`,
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
    iface: `chip REG1
in: in, load
out: out`,
    templateCode: `// TODO: 用 MUX2 和 DFF 做出带写入开关 load 的 1 位寄存器
// 提示：把 f.out 同时拉回 m.in1 和输出 out：f.out -> m.in1, out;
`,
    specificationZh: `功能说明：
--------
\`REG1\` 给 \`DFF\` 加了一个写入开关 \`load\`：
- \`load = 1\` 时：下一拍把新值 \`in\` 存进去；
- \`load = 0\` 时：继续保持原来记住的值。

设计提示：
--------
声明 \`MUX2 m; DFF f;\`，把 \`f.out\` 的导线**一分二**：一根连回 \`m.in1\` 形成保持回路，一根连到输出 \`out\`！

输入输出示例：
------------
 in | load || out
 -----------------
 1  | 0    || 0
 1  | 1    || 0
 0  | 0    || 1
 0  | 0    || 1
 0  | 1    || 1
 1  | 1    || 0
 0  | 0    || 1`,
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
    iface: `chip REG8
in: in[7:0], load
out: out[7:0]`,
    templateCode: `// TODO: 摆出 8 颗 REG1，用逗号把 load 一次分叉接给 8 颗芯片！
REG1 r0, r1, r2, r3, r4, r5, r6, r7;
load -> r0.load, r1.load, r2.load, r3.load, r4.load, r5.load, r6.load, r7.load;
`,
    specificationZh: `功能说明：
--------
\`REG8\` 可以同时记住 8 位数据：当 \`load = 1\` 时下一拍存下 \`in[7:0]\`，否则保持原值。完成后自动解锁 \`REG16\`。`,
    referenceNand: 80,
    prerequisites: ["REG1"],
    autoUnlocks: ["REG16"],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "RAM8",
    titleZh: "8格内存 RAM8",
    category: "memory",
    kind: "task",
    order: 53,
    iface: `chip RAM8
in: in[15:0], addr[2:0], load
out: out[15:0]`,
    templateCode: `// TODO: 1 颗 DMUX8 + 8 颗 REG16 + 1 颗 MUX8_16
DMUX8 dm;
REG16 r0, r1, r2, r3, r4, r5, r6, r7;
MUX8_16 mx;
`,
    specificationZh: `功能说明：
--------
\`RAM8\` 有 8 个独立的小抽屉（编号 \`addr[2:0]\` 为 \`0~7\`），每个抽屉存一个 16 位数字：
- **读取**：\`out\` 永远显示当前 \`addr\` 那个抽屉里的值；
- **写入**：只有 \`load = 1\` 时，下一拍才把 \`in\` 放进 \`addr\` 指定的抽屉。

提示：\`in -> r0.in, r1.in, ..., r7.in;\` 和 \`addr -> dm.sel, mx.sel;\` 一行就能接好！完成后自动解锁 \`RAM64\` 和 \`RAM4K\`。`,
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
    iface: `chip PC16
in: in[15:0], load, rst
out: out[15:0]`,
    templateCode: `// TODO: 优先级：rst(清零) > load(跳转 in) > 自动加 1
// 可用元件：ADD16, MUX2_16, REG16
`,
    specificationZh: `功能说明：
--------
\`PC16\` 记住 CPU 下一条要执行的指令地址，每一拍按优先级更新：
1. \`rst = 1\`：下一拍清零为 \`0\`（最高优先级）；
2. 否则 \`load = 1\`：下一拍跳到 \`in\`；
3. 否则：下一拍自动加 1。

设计提示：
--------
\`r.out -> inc.in1, out;\` 把计数器输出同时接回加法器 \`inc.in1\` 和本关输出 \`out\`；\`0 -> inc.in2; 1 -> inc.cin, r.load;\`；中间用两颗 \`MUX2_16\` 分别处理 \`load\` 和 \`rst\`！`,
    referenceNand: 528,
    prerequisites: ["ADD8", "REG8"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
  {
    key: "REGFILE4",
    titleZh: "4槽通用寄存器堆 REGFILE4",
    category: "memory",
    kind: "task",
    order: 55,
    iface: `chip REGFILE4
in: raddr1[1:0], raddr2[1:0], waddr[1:0], in[15:0], load
out: out1[15:0], out2[15:0]`,
    templateCode: `// TODO: 1 颗 DMUX4 + 4 颗 REG16 + 2 颗 MUX4_16
DMUX4 dm;
REG16 r0, r1, r2, r3;
MUX4_16 m1, m2;
`,
    specificationZh: `功能说明：
--------
\`REGFILE4\` 是 CPU 随手放数字的 4 个高速格子（\`R0 ~ R3\`）：
- **同时读两个**：按 \`raddr1\` 和 \`raddr2\` 同时输出 \`out1\` 和 \`out2\`；
- **写入一个**：当 \`load = 1\` 时，下一拍把 \`in\` 存进 \`waddr\` 指定的格子。`,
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
    iface: `chip REG16
in: in[15:0], load
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由两颗 \`REG8\` 组成的 16 位寄存器。`,
    referenceNand: 160,
    prerequisites: ["REG8"],
    autoUnlocks: [],
    derivedRule: { type: "scale", source: "REG8", factor: 2 },
    hasTests: false,
  },
  {
    key: "RAM64",
    titleZh: "64格内存 RAM64",
    category: "memory",
    kind: "auto_derived",
    order: 57,
    iface: `chip RAM64
in: in[15:0], addr[5:0], load
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由 8 颗 \`RAM8\`、1 颗 \`DMUX8\` 和 1 颗 \`MUX8_16\` 组成的 64 格内存。`,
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
    titleZh: "4096格内存 RAM4K",
    category: "memory",
    kind: "auto_derived",
    order: 58,
    iface: `chip RAM4K
in: in[15:0], addr[11:0], load
out: out[15:0]`,
    templateCode: `// 自动派生元件\n`,
    specificationZh: `功能说明：\n--------\n系统自动派生：由两级 8 叉树构成的 4096×16 位大容量内存。`,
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
    titleZh: "指令译码器 CTRL_UNIT",
    category: "cpu",
    kind: "task",
    order: 60,
    iface: `chip CTRL_UNIT
in: inst[15:0]
out: rd[1:0], rs1[1:0], rs2[1:0], alu_op[2:0], imm16[15:0], reg_wen, wb_sel[1:0], mem_wen, jmp_uncond, jmp_zero, jmp_neg`,
    templateCode: `// 第一步：直接切出指令字段并连线
inst[11:10] -> rd;
inst[9:8]   -> rs1;
inst[7:6]   -> rs2;
sext(inst[7:0], 16) -> imm16;

// TODO: 根据高 4 位 inst[15:12] 搭出控制信号：
// alu_op, reg_wen, wb_sel, mem_wen, jmp_uncond, jmp_zero, jmp_neg
`,
    specificationZh: `功能说明：
--------
\`CTRL_UNIT\` 是 CPU 的“翻译官”：看懂 16 位指令 \`inst[15:0]\`，再输出驱动各个部件的控制导线。

指令编码表（高 4 位 \`inst[15:12]\`）：
------------------------------------
 opcode | 指令 | 作用
 ------------------------------
 0000   | ADD  | R[rd] = R[rs1] + R[rs2]（alu_op=000）
 0001   | SUB  | R[rd] = R[rs1] - R[rs2]（alu_op=001）
 0010   | AND  | R[rd] = R[rs1] & R[rs2]（alu_op=010）
 0011   | OR   | R[rd] = R[rs1] | R[rs2]（alu_op=011）
 0100   | XOR  | R[rd] = R[rs1] ^ R[rs2]（alu_op=100）
 0101   | NOT  | R[rd] = ~R[rs1]（alu_op=101）
 0110   | MOV  | R[rd] = R[rs1]（alu_op=110）
 0111   | INC  | R[rd] = R[rs1] + 1（alu_op=111）
 1000   | LDI  | R[rd] = sext(inst[7:0], 16)
 1001   | LD   | R[rd] = MEM[R[rs1]]
 1010   | ST   | MEM[R[rs1]] = R[rs2]
 1011   | JMP  | 跳转到 R[rs1]
 1100   | JZ   | 如果 R[rs1] == 0，跳转到 R[rs2]
 1101   | JN   | 如果 R[rs1] < 0，跳转到 R[rs2]
 1110   | NOP  | 什么都不做
 1111   | NOP  | 什么都不做

控制信号规则：
------------
- \`inst[11:10] -> rd;\`、\`inst[9:8] -> rs1;\`、\`inst[7:6] -> rs2;\`
- \`sext(inst[7:0], 16) -> imm16;\`
- \`alu_op\`：当 \`inst[15] = 0\` 时等于 \`inst[14:12]\`；当 \`inst[15] = 1\` 时固定为 \`0b110\`（透传 \`R[rs1]\`）；
- \`reg_wen\`：前 8 种运算（\`inst[15]=0\`）、\`LDI\`、\`LD\` 为 \`1\`，其余为 \`0\`；
- \`wb_sel\`：\`0b00\` = ALU 结果，\`0b01\` = 内存数据（\`LD\`），\`0b10\` = 立即数（\`LDI\`）；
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
    titleZh: "16位处理器 CPU_ET16",
    category: "cpu",
    kind: "task",
    order: 61,
    iface: `chip CPU_ET16
in: inst[15:0], mem_rdata[15:0], rst
out: pc[15:0], mem_addr[15:0], mem_wdata[15:0], mem_wen`,
    templateCode: `// 终极挑战：把你亲手造出的 5 个大部件连成一台 16 位处理器！
CTRL_UNIT ctrl;
REGFILE4  rf;
ALU16     alu;
MUX4_16   wb;
MUX2_16   tgt;
AND       a_jz, a_jn;
OR        o_cond, o_load;
PC16      p;

// TODO: 把各个芯片的输出脚连到下一颗芯片的输入脚上！
`,
    specificationZh: `功能说明：
--------
最后一关！把你亲手做出来的 5 个大部件像拼电路板一样连起来：
1. **指令译码**：\`inst -> ctrl.inst;\`
2. **寄存器堆**：\`ctrl.rs1 -> rf.raddr1;\`、\`ctrl.rs2 -> rf.raddr2;\`、\`ctrl.rd -> rf.waddr;\`、\`ctrl.reg_wen -> rf.load;\`、\`wb.out -> rf.in;\`
3. **ALU 与外部内存**：\`rf.out1 -> alu.in1, mem_addr, tgt.in2;\`、\`rf.out2 -> alu.in2, mem_wdata, tgt.in1;\`、\`ctrl.alu_op -> alu.op;\`、\`ctrl.mem_wen -> mem_wen;\`
4. **写回选择**：\`alu.out -> wb.in1;\`、\`mem_rdata -> wb.in2;\`、\`ctrl.imm16 -> wb.in3;\`、\`0 -> wb.in4;\`、\`ctrl.wb_sel -> wb.sel;\`
5. **分支跳转**：\`ctrl.jmp_zero & alu.zf\` 或 \`ctrl.jmp_neg & alu.nf\` 或 \`ctrl.jmp_uncond\` 驱动 \`p.load\`；\`ctrl.jmp_uncond\` 同时切换 \`tgt.sel\`；
6. **程序计数器**：\`tgt.out -> p.in;\`、\`o_load.out -> p.load;\`、\`rst -> p.rst;\`、\`p.out -> pc;\`

测试说明：
--------
运行仿真后，平台会注入一段真实的机器码程序，逐拍校验复位、负数、全部 8 种算术逻辑运算、读写内存与跳转循环！`,
    referenceNand: 3400,
    prerequisites: ["CTRL_UNIT"],
    autoUnlocks: [],
    derivedRule: null,
    hasTests: true,
  },
];
