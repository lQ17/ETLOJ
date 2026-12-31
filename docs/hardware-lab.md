# 芯源计划：ET-16 数字逻辑与处理器实验平台

ETLOJ 原创内置的数字电路仿真与计算机组成原理实训平台，完全复用 ETLOJ 现有技术栈（React 18 + Monaco + NestJS 11 + Prisma 5 + MariaDB/MySQL），零外部运行时依赖。

## 核心特色

- **C++ 风格极简连线语法 (ET-HDL v5)**：只需两种语句——声明元件（`NAND n1, n2;`）和拉导线（`in1 -> n1.in1; in2 -> n1.in2;` / `in -> n1.in1, n1.in2;`），**每条语句末尾必须加分号 `;`**（与 C++ 一致），通用引脚统一为 `in / in1 / in2 / out / out1 / out2 / load`，支持 `[in1, in2]` 拼接、`sext(x, 16)`、`repeat(x, 8)` 和 `0/1/0b/0x` 常量；禁用 `=`、行为级运算符（`~ & | ^ + -` 等）和 `if/for/while`。
- **原创 ET-16 单周期 RISC 处理器架构**：涵盖 1 位 → 8 位 → 16 位总线阵列、3-bit 8 功能 `ALU8`/`ALU16`、4×16 位双读单写通用寄存器堆 `REGFILE4`、以及包含 R-型运算、`LDI`/`LD`/`ST`/`JMP`/`JZ`/`JN`/`NOP` 的 16 位处理器 `CPU_ET16`。
- **100% 程序化测试生成**：纯 TypeScript 确定性生成全部 23 项实验的穷举/边界/汇编程序激励向量。
- **自动 SVG 芯片引脚框图**：前端根据模块接口实时渲染矢量 SVG 引脚框图，并支持浅/暗色主题自适应。
- **双重验证模式**：未登录时通过 Web Worker + `localStorage`（`etloj_hardware_lab_v5`）即时验证与草稿保存；登录后自动同步并由 NestJS 服务端权威重验。

## 课程路线（46 项目录）

- **新手引导（1）**：`LAB0_START`
- **基础逻辑门（7 核心 + 1 原子 + 9 派生）**：`NAND` → `NOT` → `AND` → `OR` → `XOR` → `NOT8` → `AND8` / `OR8_REDUCE`（自动派生 16 位与扩展门）
- **路由与算术电路（8 核心 + 9 派生）**：`MUX2` / `DMUX2` → `MUX4` / `DMUX4`、`HALF_ADD` → `FULL_ADD` → `ADD8` → `ALU8`（自动派生 `MUX*_8/16`、`DMUX8`、`ADD16`、`ALU16`）
- **时序与存储电路（5 核心 + 1 原子 + 3 派生）**：`DFF` → `REG1` → `REG8` → `RAM8` / `PC16` / `REGFILE4`（自动派生 `REG16`、`RAM64`、`RAM4K`）
- **ET-16 处理器（2 核心）**：`CTRL_UNIT` → `CPU_ET16`

## 目录结构

### 1. 共享核心引擎：`hardware-core/`

零 DOM、零 Node 专属运行时 API，同时编译 ESM（前端/Web Worker/Vite）与 CJS（NestJS/Jest）。

```text
hardware-core/
├── src/
│   ├── types.ts          # 统一类型定义与安全限额
│   ├── catalog.ts        # 静态课程/手册访问入口与默认 CTRL_UNIT 实现
│   ├── diagnostics.ts    # 中文诊断信息与行号定位
│   ├── devices.ts        # 0-based 逻辑/算术/时序器件与 CustomDevice
│   ├── progression.ts    # 依赖解锁图与精确等效 NAND 门数计算
│   ├── parser.ts         # C++ 风格极简连线语法词法/语法解析器
│   ├── simulator.ts      # 仿真执行与权威验证入口 verifyDesign
│   ├── autocomplete.ts   # 纯函数连线语法代码补全引擎
│   ├── index.ts          # 统一导出
│   └── content/
│       ├── missions.ts   # 原创课程定义（46 项）
│       ├── docs.ts       # 原创技术手册与阶段导读（9 篇）
│       └── testgen.ts    # 程序化确定性测试向量与汇编激励生成器
└── tests/
    ├── parser-diagnostics.test.ts
    ├── missions-golden.test.ts
    └── autocomplete.test.ts
```

### 2. 前端模块：`client/`

- `client/src/editor/languages/et-hdl.ts`：Monaco `et-hdl` 语言高亮与补全注册。
- `client/src/pages/hardware-lab/`：
  - `index.tsx`：实验列表总览页。
  - `detail.tsx`：全屏分栏实验详情页。
  - `PinDiagram.tsx`：SVG 芯片引脚框图组件。
  - `SpecContent.tsx` / `SpecPanel.tsx`：结构化规格说明与真值表渲染。
  - `HdlEditor.tsx`：Monaco 编辑器封装、中文诊断波浪线与 `Ctrl+Enter` 运行。
  - `VerifyPanel.tsx`：诊断跳转、等效门数统计与测试表。
  - `ReferencePanels.tsx`：手册浏览器与已解锁元件库（0-based 引脚徽章与元件声明片段复制）。
  - `storage.ts`：`etloj_hardware_lab_v5` 本地草稿存储。

### 3. 后端模块：`server/src/hardware/`

REST 接口（前缀 `/api`）：`GET /hardware/missions`、`GET /hardware/missions/:key`、`GET /hardware/progress`、`PUT /hardware/progress/:key`、`POST /hardware/progress/sync`、`POST /hardware/submissions`。服务端全量复用 `hardware-core` 完成权威判题，并发原子更新 `bestNand`。

## 构建与验证命令

```bash
# 1. 核心引擎
cd hardware-core
npm run build && npm test

# 2. 后端
cd ../server
npm test -- --runInBand --testPathIgnorePatterns=category.integration.spec.ts
npm run build

# 3. 前端
cd ../client
npm run build
```
