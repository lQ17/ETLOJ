import { getMissionByKey, getTestSuiteByKey } from "./catalog.js";
import { CustomDevice } from "./devices.js";
import { makeDiag } from "./diagnostics.js";
import { compileDesign, type CompiledDesign } from "./parser.js";
import type {
  CompactTestSuite,
  PinSignalValue,
  SignalDecl,
  TestRowResult,
  VerifyOptions,
  VerifyResult,
} from "./types.js";

function groupValues(decls: SignalDecl[], pinMap: Record<string, string>): PinSignalValue[] {
  return decls.map((d) => {
    if (d.width === 1) {
      return { name: d.name, width: 1, value: pinMap[d.name] ?? "-" };
    }
    // 0-based MSB -> LSB（[width-1] 最左，[0] 最右）
    let bits = "";
    for (let i = d.width - 1; i >= 0; i--) {
      bits += pinMap[`${d.name}[${i}]`] ?? "-";
    }
    return { name: d.name, width: d.width, value: bits };
  });
}

/**
 * 对编译完成的电路按三态测试向量逐拍推进仿真。
 */
export function simulateCompiled(
  compiled: CompiledDesign,
  suite: CompactTestSuite,
  options: { maxRows?: number; previewRows?: number } = {},
): {
  totalTests: number;
  passedTests: number;
  failedTests: number;
  testResults: TestRowResult[];
  truncated: boolean;
} {
  const top = new CustomDevice(
    "__TOP__",
    compiled.inputPins,
    compiled.outputPins,
    compiled.devices,
    compiled.deviceOrder,
    compiled.wires.map((w) => ({ start: w.start, end: w.end })),
  );
  top.reset();

  const totalTests = suite.vectors.length;
  let passedTests = 0;
  let failedTests = 0;
  const testResults: TestRowResult[] = [];
  let truncated = false;

  const previewRows = options.previewRows ?? Infinity;
  const maxRows = options.maxRows ?? Infinity;

  for (let idx = 0; idx < totalTests; idx++) {
    const [inVec, outVec] = suite.vectors[idx];
    const inputs: Record<string, string> = {};
    const expected: Record<string, string> = {};
    const actual: Record<string, string> = {};

    for (let i = 0; i < suite.inputPins.length; i++) {
      const pinName = suite.inputPins[i];
      const ch = inVec[i] ?? "-";
      inputs[pinName] = ch;
      if (ch === "0" || ch === "1") {
        top.inputs.get(pinName)?.setValue(ch === "1");
      }
    }

    top.preStep();
    top.step();
    top.postStep();

    let rowPass = true;
    const mismatchPins: string[] = [];

    for (let i = 0; i < suite.outputPins.length; i++) {
      const pinName = suite.outputPins[i];
      const expCh = outVec[i] ?? "-";
      expected[pinName] = expCh;
      const actVal = top.outputs.get(pinName)?.getValue() ? "1" : "0";
      actual[pinName] = actVal;
      if ((expCh === "0" || expCh === "1") && actVal !== expCh) {
        rowPass = false;
        mismatchPins.push(pinName);
      }
    }

    if (rowPass) passedTests++;
    else failedTests++;

    const shouldInclude =
      testResults.length < maxRows &&
      (idx < previewRows || !rowPass || maxRows === Infinity);

    if (shouldInclude) {
      testResults.push({
        index: idx + 1,
        passed: rowPass,
        inputs,
        expected,
        actual,
        inputGroups: groupValues(compiled.inputDecls, inputs),
        expectedGroups: groupValues(compiled.outputDecls, expected),
        actualGroups: groupValues(compiled.outputDecls, actual),
        mismatchPins,
      });
    } else {
      truncated = true;
    }
  }

  return { totalTests, passedTests, failedTests, testResults, truncated };
}

/**
 * 使用显式测试集仿真任意结构级 Verilog 源码。
 */
export function simulate(
  source: string,
  suite: CompactTestSuite,
  options: VerifyOptions = {},
): VerifyResult {
  const compiled = compileDesign(source, options);
  const errors = compiled.parsed.diagnostics.filter((d) => d.severity === "error");
  if (errors.length > 0) {
    return {
      missionKey: "CUSTOM",
      passed: false,
      compiled: false,
      diagnostics: compiled.parsed.diagnostics,
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      nandCount: null,
      referenceNand: null,
      testSource: "none",
      inputSignals: compiled.inputDecls,
      outputSignals: compiled.outputDecls,
      testResults: [],
      truncated: false,
      parsedSummary: {
        partCount: compiled.parsed.parts.length,
        wireCount: compiled.parsed.wires.length,
        isSequential: compiled.parsed.isSequential,
        usedTypes: Array.from(new Set(compiled.parsed.parts.map((p) => p.type))),
      },
    };
  }

  const sim = simulateCompiled(compiled, suite, {
    maxRows: options.maxRows,
    previewRows: options.previewRows,
  });

  return {
    missionKey: "CUSTOM",
    passed: sim.failedTests === 0 && sim.totalTests > 0,
    compiled: true,
    diagnostics: compiled.parsed.diagnostics,
    totalTests: sim.totalTests,
    passedTests: sim.passedTests,
    failedTests: sim.failedTests,
    nandCount: compiled.nandCount,
    referenceNand: null,
    testSource: "suite",
    inputSignals: compiled.inputDecls,
    outputSignals: compiled.outputDecls,
    testResults: sim.testResults,
    truncated: sim.truncated,
    parsedSummary: {
      partCount: compiled.parsed.parts.length,
      wireCount: compiled.parsed.wires.length,
      isSequential: compiled.parsed.isSequential,
      usedTypes: Array.from(new Set(compiled.parsed.parts.map((p) => p.type))),
    },
  };
}

/**
 * 权威端到端验证入口（由前端 Web Worker 与 NestJS 服务端共享）。
 */
export function verifyDesign(
  missionKey: string,
  code: string,
  options: VerifyOptions = {},
): VerifyResult {
  const key = missionKey.toUpperCase();
  const mission = getMissionByKey(key);

  if (!mission) {
    return {
      missionKey: key,
      passed: false,
      compiled: false,
      diagnostics: [makeDiag(1, 1, 1, "UNKNOWN_MISSION", `未知的实验任务 "${missionKey}"`, "Unknown mission")],
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      nandCount: null,
      referenceNand: null,
      testSource: "none",
      inputSignals: [],
      outputSignals: [],
      testResults: [],
      truncated: false,
      parsedSummary: { partCount: 0, wireCount: 0, isSequential: false, usedTypes: [] },
    };
  }

  const compiled = compileDesign(code, {
    ...options,
    expectedIface: options.expectedIface ?? mission.iface,
  });

  const errors = compiled.parsed.diagnostics.filter((d) => d.severity === "error");
  const usedTypes = Array.from(new Set(compiled.parsed.parts.map((p) => p.type)));

  if (errors.length > 0) {
    return {
      missionKey: key,
      passed: false,
      compiled: false,
      diagnostics: compiled.parsed.diagnostics,
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      nandCount: null,
      referenceNand: mission.referenceNand,
      testSource: "none",
      inputSignals: compiled.inputDecls,
      outputSignals: compiled.outputDecls,
      testResults: [],
      truncated: false,
      parsedSummary: {
        partCount: compiled.parsed.parts.length,
        wireCount: compiled.parsed.wires.length,
        isSequential: compiled.parsed.isSequential,
        usedTypes,
      },
    };
  }

  const activeSuite = getTestSuiteByKey(key);
  if (!activeSuite || activeSuite.vectors.length === 0) {
    return {
      missionKey: key,
      passed: false,
      compiled: true,
      diagnostics: [
        ...compiled.parsed.diagnostics,
        makeDiag(1, 1, 1, "NO_TESTS", `实验任务 "${key}" 没有可执行测试向量`, "No tests available"),
      ],
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      nandCount: compiled.nandCount,
      referenceNand: mission.referenceNand,
      testSource: "none",
      inputSignals: compiled.inputDecls,
      outputSignals: compiled.outputDecls,
      testResults: [],
      truncated: false,
      parsedSummary: {
        partCount: compiled.parsed.parts.length,
        wireCount: compiled.parsed.wires.length,
        isSequential: compiled.parsed.isSequential,
        usedTypes,
      },
    };
  }

  const sim = simulateCompiled(compiled, activeSuite, {
    maxRows: options.maxRows,
    previewRows: options.previewRows,
  });

  return {
    missionKey: key,
    passed: sim.failedTests === 0,
    compiled: true,
    diagnostics: compiled.parsed.diagnostics,
    totalTests: sim.totalTests,
    passedTests: sim.passedTests,
    failedTests: sim.failedTests,
    nandCount: compiled.nandCount,
    referenceNand: mission.referenceNand,
    testSource: "suite",
    inputSignals: compiled.inputDecls,
    outputSignals: compiled.outputDecls,
    testResults: sim.testResults,
    truncated: sim.truncated,
    parsedSummary: {
      partCount: compiled.parsed.parts.length,
      wireCount: compiled.parsed.wires.length,
      isSequential: compiled.parsed.isSequential,
      usedTypes,
    },
  };
}
