export class Pin {
  public readonly name: string;
  private value = false;
  public successorPins: Pin[] = [];

  constructor(name: string) {
    this.name = name;
  }

  public getValue(): boolean {
    return this.value;
  }

  public setValue(val: boolean): void {
    this.value = val;
    for (const next of this.successorPins) {
      next.setValue(val);
    }
  }

  public addSuccessorPin(pin: Pin): void {
    this.successorPins.push(pin);
  }

  public reset(): void {
    this.value = false;
  }
}

export abstract class Device {
  public readonly name: string;
  public readonly inputs = new Map<string, Pin>();
  public readonly outputs = new Map<string, Pin>();

  constructor(name: string) {
    this.name = name;
  }

  protected addInput(pinName: string): void {
    this.inputs.set(pinName, new Pin(pinName));
  }

  protected addOutput(pinName: string): void {
    this.outputs.set(pinName, new Pin(pinName));
  }

  public getInput(pinName: string): Pin | undefined {
    return this.inputs.get(pinName);
  }

  public getOutput(pinName: string): Pin | undefined {
    return this.outputs.get(pinName);
  }

  public preStep(): void {}
  public abstract step(): void;
  public postStep(): void {}

  public isSequential(): boolean {
    return false;
  }

  public reset(): void {
    for (const p of this.inputs.values()) p.reset();
    for (const p of this.outputs.values()) p.reset();
  }
}

function addBus(add: (p: string) => void, base: string, width: number): void {
  if (width === 1) {
    add(base);
  } else {
    for (let i = 0; i < width; i++) add(`${base}[${i}]`);
  }
}

function busKey(base: string, width: number, i: number): string {
  return width === 1 ? base : `${base}[${i}]`;
}

export class NandDevice extends Device {
  constructor(name: string, private readonly busSize: number) {
    super(name);
    addBus((p) => this.addInput(p), "in1", busSize);
    addBus((p) => this.addInput(p), "in2", busSize);
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      const a = this.inputs.get(busKey("in1", this.busSize, i))!.getValue();
      const b = this.inputs.get(busKey("in2", this.busSize, i))!.getValue();
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(!(a && b));
    }
  }
}

export class NotDevice extends Device {
  constructor(name: string, private readonly busSize: number) {
    super(name);
    addBus((p) => this.addInput(p), "in", busSize);
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      const a = this.inputs.get(busKey("in", this.busSize, i))!.getValue();
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(!a);
    }
  }
}

export class AndDevice extends Device {
  constructor(name: string, private readonly busSize: number) {
    super(name);
    addBus((p) => this.addInput(p), "in1", busSize);
    addBus((p) => this.addInput(p), "in2", busSize);
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      const a = this.inputs.get(busKey("in1", this.busSize, i))!.getValue();
      const b = this.inputs.get(busKey("in2", this.busSize, i))!.getValue();
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(a && b);
    }
  }
}

export class OrDevice extends Device {
  constructor(name: string, private readonly busSize: number) {
    super(name);
    addBus((p) => this.addInput(p), "in1", busSize);
    addBus((p) => this.addInput(p), "in2", busSize);
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      const a = this.inputs.get(busKey("in1", this.busSize, i))!.getValue();
      const b = this.inputs.get(busKey("in2", this.busSize, i))!.getValue();
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(a || b);
    }
  }
}

export class XorDevice extends Device {
  constructor(name: string, private readonly busSize: number) {
    super(name);
    addBus((p) => this.addInput(p), "in1", busSize);
    addBus((p) => this.addInput(p), "in2", busSize);
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      const a = this.inputs.get(busKey("in1", this.busSize, i))!.getValue();
      const b = this.inputs.get(busKey("in2", this.busSize, i))!.getValue();
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(a !== b);
    }
  }
}

export class OrReduceDevice extends Device {
  constructor(name: string, private readonly width: number) {
    super(name);
    addBus((p) => this.addInput(p), "in", width);
    this.addOutput("out");
  }
  step(): void {
    let any = false;
    for (let i = 0; i < this.width; i++) {
      if (this.inputs.get(`in[${i}]`)!.getValue()) {
        any = true;
        break;
      }
    }
    this.outputs.get("out")!.setValue(any);
  }
}

export class MuxDevice extends Device {
  private readonly selBits: number;
  constructor(name: string, private readonly ways: number, private readonly busSize: number) {
    super(name);
    this.selBits = Math.round(Math.log2(ways));
    for (let w = 0; w < ways; w++) {
      addBus((p) => this.addInput(p), `in${w + 1}`, busSize);
    }
    addBus((p) => this.addInput(p), "sel", this.selBits);
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  step(): void {
    let sel = 0;
    for (let b = 0; b < this.selBits; b++) {
      if (this.inputs.get(busKey("sel", this.selBits, b))!.getValue()) {
        sel |= 1 << b;
      }
    }
    for (let i = 0; i < this.busSize; i++) {
      const val = this.inputs.get(busKey(`in${sel + 1}`, this.busSize, i))!.getValue();
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(val);
    }
  }
}

export class DmuxDevice extends Device {
  private readonly selBits: number;
  constructor(name: string, private readonly ways: number) {
    super(name);
    this.selBits = Math.round(Math.log2(ways));
    this.addInput("in");
    addBus((p) => this.addInput(p), "sel", this.selBits);
    for (let w = 0; w < ways; w++) {
      this.addOutput(`out${w + 1}`);
    }
  }
  step(): void {
    let sel = 0;
    for (let b = 0; b < this.selBits; b++) {
      if (this.inputs.get(busKey("sel", this.selBits, b))!.getValue()) {
        sel |= 1 << b;
      }
    }
    const data = this.inputs.get("in")!.getValue();
    for (let w = 0; w < this.ways; w++) {
      this.outputs.get(`out${w + 1}`)!.setValue(w === sel ? data : false);
    }
  }
}

export class HalfAdderDevice extends Device {
  constructor(name: string) {
    super(name);
    this.addInput("in1");
    this.addInput("in2");
    this.addOutput("sum");
    this.addOutput("carry");
  }
  step(): void {
    const a = this.inputs.get("in1")!.getValue();
    const b = this.inputs.get("in2")!.getValue();
    this.outputs.get("sum")!.setValue(a !== b);
    this.outputs.get("carry")!.setValue(a && b);
  }
}

export class FullAdderDevice extends Device {
  constructor(name: string) {
    super(name);
    this.addInput("in1");
    this.addInput("in2");
    this.addInput("cin");
    this.addOutput("sum");
    this.addOutput("cout");
  }
  step(): void {
    const a = this.inputs.get("in1")!.getValue();
    const b = this.inputs.get("in2")!.getValue();
    const c = this.inputs.get("cin")!.getValue();
    this.outputs.get("sum")!.setValue((a !== b) !== c);
    this.outputs.get("cout")!.setValue((a && b) || (a && c) || (b && c));
  }
}

export class AdderDevice extends Device {
  constructor(name: string, private readonly busSize: number) {
    super(name);
    addBus((p) => this.addInput(p), "in1", busSize);
    addBus((p) => this.addInput(p), "in2", busSize);
    this.addInput("cin");
    addBus((p) => this.addOutput(p), "sum", busSize);
    this.addOutput("cout");
  }
  step(): void {
    let carry = this.inputs.get("cin")!.getValue();
    for (let i = 0; i < this.busSize; i++) {
      const a = this.inputs.get(busKey("in1", this.busSize, i))!.getValue();
      const b = this.inputs.get(busKey("in2", this.busSize, i))!.getValue();
      const sum = (a !== b) !== carry;
      carry = (a && b) || (a && carry) || (b && carry);
      this.outputs.get(busKey("sum", this.busSize, i))!.setValue(sum);
    }
    this.outputs.get("cout")!.setValue(carry);
  }
}

export class AluDevice extends Device {
  private readonly mask: number;
  constructor(name: string, private readonly busSize: number) {
    super(name);
    this.mask = (1 << busSize) - 1;
    addBus((p) => this.addInput(p), "in1", busSize);
    addBus((p) => this.addInput(p), "in2", busSize);
    addBus((p) => this.addInput(p), "op", 3);
    addBus((p) => this.addOutput(p), "out", busSize);
    this.addOutput("zf");
    this.addOutput("nf");
  }
  step(): void {
    let a = 0;
    let b = 0;
    for (let i = 0; i < this.busSize; i++) {
      if (this.inputs.get(busKey("in1", this.busSize, i))!.getValue()) a |= 1 << i;
      if (this.inputs.get(busKey("in2", this.busSize, i))!.getValue()) b |= 1 << i;
    }
    let op = 0;
    for (let i = 0; i < 3; i++) {
      if (this.inputs.get(`op[${i}]`)!.getValue()) op |= 1 << i;
    }
    let res = 0;
    switch (op) {
      case 0: res = (a + b) & this.mask; break;      // ADD
      case 1: res = (a - b) & this.mask; break;      // SUB
      case 2: res = a & b; break;                    // AND
      case 3: res = a | b; break;                    // OR
      case 4: res = a ^ b; break;                    // XOR
      case 5: res = (~a) & this.mask; break;         // NOT
      case 6: res = a & this.mask; break;            // PASS_A
      case 7: res = (a + 1) & this.mask; break;      // INC
    }
    for (let i = 0; i < this.busSize; i++) {
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(((res >>> i) & 1) === 1);
    }
    this.outputs.get("zf")!.setValue(res === 0);
    this.outputs.get("nf")!.setValue(((res >>> (this.busSize - 1)) & 1) === 1);
  }
}

export class DffDevice extends Device {
  private internalValue = false;
  constructor(name: string) {
    super(name);
    this.addInput("in");
    this.addOutput("out");
  }
  override isSequential(): boolean {
    return true;
  }
  step(): void {
    this.outputs.get("out")!.setValue(this.internalValue);
  }
  override postStep(): void {
    this.internalValue = this.inputs.get("in")!.getValue();
  }
  override reset(): void {
    super.reset();
    this.internalValue = false;
  }
}

export class RegisterDevice extends Device {
  private internalBits: boolean[];
  constructor(name: string, private readonly busSize: number) {
    super(name);
    this.internalBits = new Array(busSize).fill(false);
    addBus((p) => this.addInput(p), "in", busSize);
    this.addInput("load");
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  override isSequential(): boolean {
    return true;
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(this.internalBits[i]);
    }
  }
  override postStep(): void {
    if (this.inputs.get("load")!.getValue()) {
      for (let i = 0; i < this.busSize; i++) {
        this.internalBits[i] = this.inputs.get(busKey("in", this.busSize, i))!.getValue();
      }
    }
  }
  override reset(): void {
    super.reset();
    this.internalBits.fill(false);
  }
}

export class RamDevice extends Device {
  private readonly addrBits: number;
  private readonly mem: Map<number, boolean[]> = new Map();
  constructor(name: string, private readonly words: number, private readonly busSize: number) {
    super(name);
    this.addrBits = Math.round(Math.log2(words));
    addBus((p) => this.addInput(p), "in", busSize);
    addBus((p) => this.addInput(p), "addr", this.addrBits);
    this.addInput("load");
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  override isSequential(): boolean {
    return true;
  }
  private readAddress(): number {
    let addr = 0;
    for (let i = 0; i < this.addrBits; i++) {
      if (this.inputs.get(busKey("addr", this.addrBits, i))!.getValue()) {
        addr |= 1 << i;
      }
    }
    return addr;
  }
  step(): void {
    const addr = this.readAddress();
    const word = this.mem.get(addr);
    for (let i = 0; i < this.busSize; i++) {
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(word ? word[i] : false);
    }
  }
  override postStep(): void {
    if (this.inputs.get("load")!.getValue()) {
      const addr = this.readAddress();
      const word = new Array<boolean>(this.busSize);
      for (let i = 0; i < this.busSize; i++) {
        word[i] = this.inputs.get(busKey("in", this.busSize, i))!.getValue();
      }
      this.mem.set(addr, word);
    }
  }
  override reset(): void {
    super.reset();
    this.mem.clear();
  }
}

export class PcDevice extends Device {
  private internalBits: boolean[];
  constructor(name: string, private readonly busSize: number) {
    super(name);
    this.internalBits = new Array(busSize).fill(false);
    addBus((p) => this.addInput(p), "in", busSize);
    this.addInput("load");
    this.addInput("rst");
    addBus((p) => this.addOutput(p), "out", busSize);
  }
  override isSequential(): boolean {
    return true;
  }
  step(): void {
    for (let i = 0; i < this.busSize; i++) {
      this.outputs.get(busKey("out", this.busSize, i))!.setValue(this.internalBits[i]);
    }
  }
  override postStep(): void {
    // 优先级：rst > load > out + 1
    if (this.inputs.get("rst")!.getValue()) {
      this.internalBits.fill(false);
      return;
    }
    if (this.inputs.get("load")!.getValue()) {
      for (let i = 0; i < this.busSize; i++) {
        this.internalBits[i] = this.inputs.get(busKey("in", this.busSize, i))!.getValue();
      }
      return;
    }
    let carry = true;
    for (let i = 0; i < this.busSize && carry; i++) {
      if (this.internalBits[i]) {
        this.internalBits[i] = false;
      } else {
        this.internalBits[i] = true;
        carry = false;
      }
    }
  }
  override reset(): void {
    super.reset();
    this.internalBits.fill(false);
  }
}

export class RegFileDevice extends Device {
  private readonly regs: boolean[][];
  constructor(name: string) {
    super(name);
    this.regs = Array.from({ length: 4 }, () => new Array<boolean>(16).fill(false));
    addBus((p) => this.addInput(p), "raddr1", 2);
    addBus((p) => this.addInput(p), "raddr2", 2);
    addBus((p) => this.addInput(p), "waddr", 2);
    addBus((p) => this.addInput(p), "in", 16);
    this.addInput("load");
    addBus((p) => this.addOutput(p), "out1", 16);
    addBus((p) => this.addOutput(p), "out2", 16);
  }
  override isSequential(): boolean {
    return true;
  }
  private readIdx(base: string): number {
    let idx = 0;
    if (this.inputs.get(`${base}[0]`)!.getValue()) idx |= 1;
    if (this.inputs.get(`${base}[1]`)!.getValue()) idx |= 2;
    return idx;
  }
  step(): void {
    const r1 = this.regs[this.readIdx("raddr1")];
    const r2 = this.regs[this.readIdx("raddr2")];
    for (let i = 0; i < 16; i++) {
      this.outputs.get(`out1[${i}]`)!.setValue(r1[i]);
      this.outputs.get(`out2[${i}]`)!.setValue(r2[i]);
    }
  }
  override postStep(): void {
    if (this.inputs.get("load")!.getValue()) {
      const w = this.readIdx("waddr");
      for (let i = 0; i < 16; i++) {
        this.regs[w][i] = this.inputs.get(`in[${i}]`)!.getValue();
      }
    }
  }
  override reset(): void {
    super.reset();
    for (const r of this.regs) r.fill(false);
  }
}

const BUILTIN_FACTORIES: Record<string, (name: string) => Device> = {
  NAND: (n) => new NandDevice(n, 1),
  NAND8: (n) => new NandDevice(n, 8),
  NAND16: (n) => new NandDevice(n, 16),

  NOT: (n) => new NotDevice(n, 1),
  NOT8: (n) => new NotDevice(n, 8),
  NOT16: (n) => new NotDevice(n, 16),

  AND: (n) => new AndDevice(n, 1),
  AND8: (n) => new AndDevice(n, 8),
  AND16: (n) => new AndDevice(n, 16),

  OR: (n) => new OrDevice(n, 1),
  OR8: (n) => new OrDevice(n, 8),
  OR16: (n) => new OrDevice(n, 16),

  XOR: (n) => new XorDevice(n, 1),
  XOR8: (n) => new XorDevice(n, 8),
  XOR16: (n) => new XorDevice(n, 16),

  OR8_REDUCE: (n) => new OrReduceDevice(n, 8),
  OR16_REDUCE: (n) => new OrReduceDevice(n, 16),

  MUX2: (n) => new MuxDevice(n, 2, 1),
  MUX2_8: (n) => new MuxDevice(n, 2, 8),
  MUX2_16: (n) => new MuxDevice(n, 2, 16),
  MUX4: (n) => new MuxDevice(n, 4, 1),
  MUX4_8: (n) => new MuxDevice(n, 4, 8),
  MUX4_16: (n) => new MuxDevice(n, 4, 16),
  MUX8_8: (n) => new MuxDevice(n, 8, 8),
  MUX8_16: (n) => new MuxDevice(n, 8, 16),

  DMUX2: (n) => new DmuxDevice(n, 2),
  DMUX4: (n) => new DmuxDevice(n, 4),
  DMUX8: (n) => new DmuxDevice(n, 8),

  HALF_ADD: (n) => new HalfAdderDevice(n),
  FULL_ADD: (n) => new FullAdderDevice(n),
  ADD8: (n) => new AdderDevice(n, 8),
  ADD16: (n) => new AdderDevice(n, 16),

  ALU8: (n) => new AluDevice(n, 8),
  ALU16: (n) => new AluDevice(n, 16),

  DFF: (n) => new DffDevice(n),
  REG1: (n) => new RegisterDevice(n, 1),
  REG8: (n) => new RegisterDevice(n, 8),
  REG16: (n) => new RegisterDevice(n, 16),

  RAM8: (n) => new RamDevice(n, 8, 16),
  RAM64: (n) => new RamDevice(n, 64, 16),
  RAM4K: (n) => new RamDevice(n, 4096, 16),

  PC16: (n) => new PcDevice(n, 16),
  REGFILE4: (n) => new RegFileDevice(n),
};

export function isBuiltinDeviceType(typeName: string): boolean {
  return Object.prototype.hasOwnProperty.call(BUILTIN_FACTORIES, typeName);
}

export function createBuiltinDevice(instanceName: string, typeName: string): Device | null {
  const fn = BUILTIN_FACTORIES[typeName];
  return fn ? fn(instanceName) : null;
}

export function getAllBuiltinDeviceTypes(): string[] {
  return Object.keys(BUILTIN_FACTORIES);
}

/**
 * CustomDevice 封装由 ET-HDL 编译得到的子模块（例如 CPU_ET16 内部调用的 CTRL_UNIT），
 * 并按先稳定组合逻辑、再在时钟沿锁存时序元件的语义推进仿真。
 */
export class CustomDevice extends Device {
  public readonly subDevices = new Map<string, Device>();
  private readonly subDeviceList: Device[];
  private readonly constantWires: Array<{ target: Pin; value: boolean }> = [];
  private readonly sequentialFlag: boolean;

  constructor(
    name: string,
    inputPins: string[],
    outputPins: string[],
    devices: Map<string, Device>,
    deviceOrder: string[],
    wires: Array<{ start: string; end: string }>,
  ) {
    super(name);
    for (const p of inputPins) this.addInput(p);
    for (const p of outputPins) this.addOutput(p);
    for (const [id, dev] of devices.entries()) {
      dev.reset();
      this.subDevices.set(id, dev);
    }
    this.subDeviceList = deviceOrder.map((id) => devices.get(id)!).filter(Boolean);

    for (const w of wires) {
      const targetPin = this.resolveOutPin(w.end);
      if (!targetPin) continue;
      if (w.start === "0" || w.start === "1") {
        const val = w.start === "1";
        this.constantWires.push({ target: targetPin, value: val });
        targetPin.setValue(val);
      } else {
        const sourcePin = this.resolveInPin(w.start);
        sourcePin?.addSuccessorPin(targetPin);
      }
    }

    this.sequentialFlag = this.computeIsSequential(devices, wires);
  }

  private resolveInPin(spec: string): Pin | undefined {
    const dot = spec.indexOf(".");
    if (dot < 0) return this.inputs.get(spec);
    const dev = this.subDevices.get(spec.slice(0, dot));
    return dev?.getOutput(spec.slice(dot + 1));
  }

  private resolveOutPin(spec: string): Pin | undefined {
    const dot = spec.indexOf(".");
    if (dot < 0) return this.outputs.get(spec);
    const dev = this.subDevices.get(spec.slice(0, dot));
    return dev?.getInput(spec.slice(dot + 1));
  }

  private computeIsSequential(
    devices: Map<string, Device>,
    wires: Array<{ start: string; end: string }>,
  ): boolean {
    const hasSeq = Array.from(devices.values()).some((d) => d.isSequential());
    if (!hasSeq) return false;

    const adj = new Map<string, string[]>();
    const addEdge = (u: string, v: string) => {
      let list = adj.get(u);
      if (!list) {
        list = [];
        adj.set(u, list);
      }
      list.push(v);
    };

    const outputSet = new Set(this.outputs.keys());
    const inputSet = new Set(this.inputs.keys());

    for (const w of wires) {
      if (w.start === "0" || w.start === "1") continue;
      const startDot = w.start.indexOf(".");
      const endDot = w.end.indexOf(".");
      const srcNode = startDot < 0 ? `__IN__:${w.start}` : w.start.slice(0, startDot);
      const dstNode = endDot < 0 ? `__OUT__:${w.end}` : w.end.slice(0, endDot);
      if (!srcNode.startsWith("__IN__:")) {
        const sDev = devices.get(srcNode);
        if (sDev?.isSequential()) continue;
      }
      addEdge(srcNode, dstNode);
    }

    const visited = new Set<string>();
    const stack: string[] = [];
    for (const inp of inputSet) stack.push(`__IN__:${inp}`);
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      if (cur.startsWith("__OUT__:") && outputSet.has(cur.slice(8))) {
        return false;
      }
      const nexts = adj.get(cur);
      if (nexts) {
        for (const nx of nexts) stack.push(nx);
      }
    }
    return true;
  }

  override isSequential(): boolean {
    return this.sequentialFlag;
  }

  override preStep(): void {
    for (const dev of this.subDeviceList) dev.preStep();
  }

  override step(): void {
    for (const dev of this.subDeviceList) dev.step();
  }

  override postStep(): void {
    for (const dev of this.subDeviceList) dev.step();
    for (const dev of this.subDeviceList) dev.postStep();
  }

  override reset(): void {
    super.reset();
    for (const dev of this.subDevices.values()) dev.reset();
    for (const cw of this.constantWires) cw.target.setValue(cw.value);
  }
}
