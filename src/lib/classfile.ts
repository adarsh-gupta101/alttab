/* Java .class file parser: constant pool, fields, methods, and a javap -c style bytecode disassembler. */

const OPS: Record<number, [string, number]> = {
  0: ["nop", 0], 1: ["aconst_null", 0], 2: ["iconst_m1", 0], 3: ["iconst_0", 0], 4: ["iconst_1", 0], 5: ["iconst_2", 0], 6: ["iconst_3", 0], 7: ["iconst_4", 0], 8: ["iconst_5", 0], 9: ["lconst_0", 0], 10: ["lconst_1", 0], 11: ["fconst_0", 0], 12: ["fconst_1", 0], 13: ["fconst_2", 0], 14: ["dconst_0", 0], 15: ["dconst_1", 0],
  16: ["bipush", 1], 17: ["sipush", 2], 18: ["ldc", -1], 19: ["ldc_w", -2], 20: ["ldc2_w", -2], 21: ["iload", 1], 22: ["lload", 1], 23: ["fload", 1], 24: ["dload", 1], 25: ["aload", 1],
  26: ["iload_0", 0], 27: ["iload_1", 0], 28: ["iload_2", 0], 29: ["iload_3", 0], 30: ["lload_0", 0], 31: ["lload_1", 0], 32: ["lload_2", 0], 33: ["lload_3", 0], 34: ["fload_0", 0], 35: ["fload_1", 0], 36: ["fload_2", 0], 37: ["fload_3", 0], 38: ["dload_0", 0], 39: ["dload_1", 0], 40: ["dload_2", 0], 41: ["dload_3", 0],
  42: ["aload_0", 0], 43: ["aload_1", 0], 44: ["aload_2", 0], 45: ["aload_3", 0], 46: ["iaload", 0], 47: ["laload", 0], 48: ["faload", 0], 49: ["daload", 0], 50: ["aaload", 0], 51: ["baload", 0], 52: ["caload", 0], 53: ["saload", 0],
  54: ["istore", 1], 55: ["lstore", 1], 56: ["fstore", 1], 57: ["dstore", 1], 58: ["astore", 1], 59: ["istore_0", 0], 60: ["istore_1", 0], 61: ["istore_2", 0], 62: ["istore_3", 0], 63: ["lstore_0", 0], 64: ["lstore_1", 0], 65: ["lstore_2", 0], 66: ["lstore_3", 0],
  67: ["fstore_0", 0], 68: ["fstore_1", 0], 69: ["fstore_2", 0], 70: ["fstore_3", 0], 71: ["dstore_0", 0], 72: ["dstore_1", 0], 73: ["dstore_2", 0], 74: ["dstore_3", 0], 75: ["astore_0", 0], 76: ["astore_1", 0], 77: ["astore_2", 0], 78: ["astore_3", 0],
  79: ["iastore", 0], 80: ["lastore", 0], 81: ["fastore", 0], 82: ["dastore", 0], 83: ["aastore", 0], 84: ["bastore", 0], 85: ["castore", 0], 86: ["sastore", 0], 87: ["pop", 0], 88: ["pop2", 0], 89: ["dup", 0], 90: ["dup_x1", 0], 91: ["dup_x2", 0], 92: ["dup2", 0], 93: ["dup2_x1", 0], 94: ["dup2_x2", 0], 95: ["swap", 0],
  96: ["iadd", 0], 97: ["ladd", 0], 98: ["fadd", 0], 99: ["dadd", 0], 100: ["isub", 0], 101: ["lsub", 0], 102: ["fsub", 0], 103: ["dsub", 0], 104: ["imul", 0], 105: ["lmul", 0], 106: ["fmul", 0], 107: ["dmul", 0], 108: ["idiv", 0], 109: ["ldiv", 0], 110: ["fdiv", 0], 111: ["ddiv", 0],
  112: ["irem", 0], 113: ["lrem", 0], 114: ["frem", 0], 115: ["drem", 0], 116: ["ineg", 0], 117: ["lneg", 0], 118: ["fneg", 0], 119: ["dneg", 0], 120: ["ishl", 0], 121: ["lshl", 0], 122: ["ishr", 0], 123: ["lshr", 0], 124: ["iushr", 0], 125: ["lushr", 0], 126: ["iand", 0], 127: ["land", 0], 128: ["ior", 0], 129: ["lor", 0], 130: ["ixor", 0], 131: ["lxor", 0],
  132: ["iinc", 2], 133: ["i2l", 0], 134: ["i2f", 0], 135: ["i2d", 0], 136: ["l2i", 0], 137: ["l2f", 0], 138: ["l2d", 0], 139: ["f2i", 0], 140: ["f2l", 0], 141: ["f2d", 0], 142: ["d2i", 0], 143: ["d2l", 0], 144: ["d2f", 0], 145: ["i2b", 0], 146: ["i2c", 0], 147: ["i2s", 0],
  148: ["lcmp", 0], 149: ["fcmpl", 0], 150: ["fcmpg", 0], 151: ["dcmpl", 0], 152: ["dcmpg", 0], 153: ["ifeq", 2], 154: ["ifne", 2], 155: ["iflt", 2], 156: ["ifge", 2], 157: ["ifgt", 2], 158: ["ifle", 2], 159: ["if_icmpeq", 2], 160: ["if_icmpne", 2], 161: ["if_icmplt", 2], 162: ["if_icmpge", 2], 163: ["if_icmpgt", 2], 164: ["if_icmple", 2], 165: ["if_acmpeq", 2], 166: ["if_acmpne", 2],
  167: ["goto", 2], 168: ["jsr", 2], 169: ["ret", 1], 170: ["tableswitch", -9], 171: ["lookupswitch", -9], 172: ["ireturn", 0], 173: ["lreturn", 0], 174: ["freturn", 0], 175: ["dreturn", 0], 176: ["areturn", 0], 177: ["return", 0],
  178: ["getstatic", -2], 179: ["putstatic", -2], 180: ["getfield", -2], 181: ["putfield", -2], 182: ["invokevirtual", -2], 183: ["invokespecial", -2], 184: ["invokestatic", -2], 185: ["invokeinterface", -4], 186: ["invokedynamic", -4], 187: ["new", -2], 188: ["newarray", 1], 189: ["anewarray", -2], 190: ["arraylength", 0], 191: ["athrow", 0],
  192: ["checkcast", -2], 193: ["instanceof", -2], 194: ["monitorenter", 0], 195: ["monitorexit", 0], 196: ["wide", -9], 197: ["multianewarray", -3], 198: ["ifnull", 2], 199: ["ifnonnull", 2], 200: ["goto_w", 4], 201: ["jsr_w", 4],
};

const JAVA_VERSIONS: Record<number, string> = { 45: "1.1", 46: "1.2", 47: "1.3", 48: "1.4", 49: "5", 50: "6", 51: "7", 52: "8", 53: "9", 54: "10", 55: "11", 56: "12", 57: "13", 58: "14", 59: "15", 60: "16", 61: "17", 62: "18", 63: "19", 64: "20", 65: "21", 66: "22", 67: "23", 68: "24", 69: "25" };
export const javaVersion = (major: number) => JAVA_VERSIONS[major] ?? `? (major ${major})`;

type CP = { tag: number; v?: unknown; a?: number; b?: number };

export function parseDescriptor(d: string): { params: string[]; ret: string } | string {
  let i = 0;
  const one = (): string => {
    const c = d[i++];
    switch (c) {
      case "B": return "byte"; case "C": return "char"; case "D": return "double"; case "F": return "float"; case "I": return "int"; case "J": return "long"; case "S": return "short"; case "Z": return "boolean"; case "V": return "void";
      case "L": { const e = d.indexOf(";", i); const s = d.slice(i, e).replace(/\//g, "."); i = e + 1; return s.replace(/^java\.lang\.(?=[A-Z]\w*$)/, ""); }
      case "[": return one() + "[]";
      default: return "?";
    }
  };
  if (d[0] !== "(") return one();
  i = 1;
  const params: string[] = [];
  while (d[i] !== ")") params.push(one());
  i++;
  return { params, ret: one() };
}

const ACC_CLASS: [number, string][] = [[0x0001, "public"], [0x0010, "final"], [0x0400, "abstract"], [0x0200, "interface"], [0x2000, "@interface"], [0x4000, "enum"]];
const ACC_MEMBER: [number, string][] = [[0x0001, "public"], [0x0002, "private"], [0x0004, "protected"], [0x0008, "static"], [0x0010, "final"], [0x0020, "synchronized"], [0x0040, "volatile"], [0x0080, "transient"], [0x0100, "native"], [0x0400, "abstract"]];
const flags = (f: number, list: [number, string][]) => list.filter(([b]) => f & b).map(([, n]) => n);

export function parseClass(buf: Uint8Array) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 0;
  const u1 = () => v.getUint8(p++);
  const u2 = () => { const x = v.getUint16(p); p += 2; return x; };
  const u4 = () => { const x = v.getUint32(p); p += 4; return x; };
  if (u4() !== 0xcafebabe) throw new Error("Not a Java class file (missing CAFEBABE magic).");
  const minor = u2();
  const major = u2();
  const n = u2();
  const cp: CP[] = [{ tag: 0 }];
  for (let i = 1; i < n; i++) {
    const tag = u1();
    switch (tag) {
      case 1: { const len = u2(); cp[i] = { tag, v: new TextDecoder().decode(buf.subarray(p, p + len)) }; p += len; break; }
      case 3: cp[i] = { tag, v: v.getInt32(p) }; p += 4; break;
      case 4: cp[i] = { tag, v: v.getFloat32(p) }; p += 4; break;
      case 5: cp[i] = { tag, v: v.getBigInt64(p) }; p += 8; cp[++i] = { tag: 0 }; break;
      case 6: cp[i] = { tag, v: v.getFloat64(p) }; p += 8; cp[++i] = { tag: 0 }; break;
      case 7: case 8: case 16: case 19: case 20: cp[i] = { tag, a: u2() }; break;
      case 9: case 10: case 11: case 12: case 17: case 18: cp[i] = { tag, a: u2(), b: u2() }; break;
      case 15: cp[i] = { tag, a: u1(), b: u2() }; break;
      default: throw new Error(`Unknown constant pool tag ${tag} at entry ${i}.`);
    }
  }
  const utf = (i: number) => String(cp[i]?.v ?? "");
  const cls = (i: number) => utf(cp[i]?.a ?? 0).replace(/\//g, ".");
  const ref = (i: number): string => {
    const e = cp[i];
    if (!e) return `#${i}`;
    switch (e.tag) {
      case 1: return JSON.stringify(e.v);
      case 3: case 4: case 6: return String(e.v);
      case 5: return `${e.v}L`;
      case 7: return cls(i);
      case 8: return JSON.stringify(utf(e.a!));
      case 9: case 10: case 11: { const nt = cp[e.b!]; return `${cls(e.a!)}.${utf(nt.a!)}:${utf(nt.b!)}`; }
      case 12: return `${utf(e.a!)}:${utf(e.b!)}`;
      case 18: { const nt = cp[e.b!]; return `#${e.a}:${utf(nt.a!)}:${utf(nt.b!)}`; }
      default: return `#${i}`;
    }
  };
  const access = u2();
  const thisClass = cls(u2());
  const superIdx = u2();
  const superClass = superIdx ? cls(superIdx) : "";
  const interfaces = Array.from({ length: u2() }, () => cls(u2()));
  const readAttrs = () => Array.from({ length: u2() }, () => { const name = utf(u2()); const len = u4(); const data = buf.subarray(p, p + len); p += len; return { name, data }; });
  const members = () => Array.from({ length: u2() }, () => { const acc = u2(); const name = utf(u2()); const desc = utf(u2()); return { acc, name, desc, attrs: readAttrs() }; });
  const fields = members();
  const methods = members();
  const attrs = readAttrs();
  const sourceFile = attrs.find((a) => a.name === "SourceFile");
  const src = sourceFile ? utf(new DataView(sourceFile.data.buffer, sourceFile.data.byteOffset).getUint16(0)) : "";

  function disasm(code: Uint8Array) {
    const d = new DataView(code.buffer, code.byteOffset, code.byteLength);
    const lines: string[] = [];
    let pc = 0;
    while (pc < code.length) {
      const op = code[pc];
      const [name, kind] = OPS[op] ?? [`op_${op}`, 0];
      let arg = "";
      let len = 1;
      if (kind === 1) { arg = name === "newarray" ? ["", "", "", "", "boolean", "char", "float", "double", "byte", "short", "int", "long"][code[pc + 1]] : String(name === "bipush" ? d.getInt8(pc + 1) : code[pc + 1]); len = 2; }
      else if (kind === 2) { const x = d.getInt16(pc + 1); arg = /^(if|goto|jsr)/.test(name) ? String(pc + x) : name === "iinc" ? `${code[pc + 1]}, ${d.getInt8(pc + 2)}` : String(x); len = 3; }
      else if (kind === 4) { arg = String(pc + d.getInt32(pc + 1)); len = 5; }
      else if (kind === -1) { arg = `#${code[pc + 1]} // ${ref(code[pc + 1])}`; len = 2; }
      else if (kind === -2) { const i = d.getUint16(pc + 1); arg = `#${i} // ${ref(i)}`; len = 3; }
      else if (kind === -3) { const i = d.getUint16(pc + 1); arg = `#${i}, ${code[pc + 3]} // ${ref(i)}`; len = 4; }
      else if (kind === -4) { const i = d.getUint16(pc + 1); arg = `#${i} // ${ref(i)}`; len = 5; }
      else if (op === 170 || op === 171) {
        let q = pc + 1;
        while (q % 4) q++;
        const def = d.getInt32(q);
        if (op === 170) { const lo = d.getInt32(q + 4), hi = d.getInt32(q + 8); arg = `{ ${lo}..${hi}, default: ${pc + def} }`; len = q + 12 + (hi - lo + 1) * 4 - pc; }
        else { const np = d.getInt32(q + 4); arg = `{ ${np} cases, default: ${pc + def} }`; len = q + 8 + np * 8 - pc; }
      } else if (op === 196) { const inner = code[pc + 1]; len = inner === 132 ? 6 : 4; arg = `${OPS[inner]?.[0]} ${d.getUint16(pc + 2)}`; }
      lines.push(`${String(pc).padStart(6)}: ${name}${arg ? " " + arg : ""}`);
      pc += Math.max(1, len);
    }
    return lines;
  }

  const sig = (m: { acc: number; name: string; desc: string }, isMethod: boolean) => {
    const pd = parseDescriptor(m.desc);
    const mods = flags(m.acc, ACC_MEMBER).filter((f) => isMethod || !["synchronized", "native"].includes(f)).join(" ");
    if (!isMethod || typeof pd === "string") return `${mods ? mods + " " : ""}${typeof pd === "string" ? pd : pd.ret} ${m.name};`;
    const simple = thisClass.split(".").pop();
    const head = m.name === "<init>" ? simple : m.name === "<clinit>" ? "static" : `${pd.ret} ${m.name}`;
    return m.name === "<clinit>" ? "static {};" : `${mods ? mods + " " : ""}${head}(${pd.params.map((t, i) => `${t} arg${i}`).join(", ")});`;
  };

  return {
    version: `${major}.${minor} (Java ${javaVersion(major)})`,
    major,
    className: thisClass,
    superClass,
    interfaces,
    classFlags: flags(access, ACC_CLASS),
    sourceFile: src,
    constants: n - 1,
    fields: fields.map((f) => ({ sig: sig(f, false) })),
    methods: methods.map((m) => {
      const code = m.attrs.find((a) => a.name === "Code");
      let bytecode: string[] = [];
      if (code) {
        const dv = new DataView(code.data.buffer, code.data.byteOffset, code.data.byteLength);
        const len = dv.getUint32(4);
        bytecode = disasm(code.data.subarray(8, 8 + len));
      }
      const exc = m.attrs.find((a) => a.name === "Exceptions");
      const throws = exc ? Array.from({ length: new DataView(exc.data.buffer, exc.data.byteOffset).getUint16(0) }, (_, k) => cls(new DataView(exc.data.buffer, exc.data.byteOffset).getUint16(2 + k * 2))) : [];
      return { sig: sig(m, true).replace(/;$/, throws.length ? ` throws ${throws.join(", ")};` : ";"), bytecode };
    }),
  };
}
