// Code outside the verified project that calls it with values its types allow, no cast. `args` (or `lean`, for a function) is the
// call as the model has it; `node` is the call in JavaScript, with what the caller does meanwhile.
import type { Call } from "./call.ts"
import { call2, optB, typeofA } from "../src/lib.ts"
import { h08cb, h08cb2 } from "../src/h08.ts"
import { h09cb } from "../src/h09.ts"
import { h12cb, h12w } from "../src/h12.ts"
import { h11g, h11u } from "../src/h11.ts"
import { h23m2, h23p, h23w, h23y } from "../src/h23.ts"
import { h26l } from "../src/h26.ts"
import { chainIndex } from "../src/n01.ts"
import { v3, v4, v9 } from "../src/r3.ts"
import { t5 } from "../src/r5.ts"
import { g1, g2, g3, g4, g5, lk, w1 } from "../src/r6.ts"
import { o4, o5, o6, readCfg, readTab, cfg, tab } from "../src/r8.ts"
import { hasC, lenB } from "../src/s03.ts"
import { gap, twice, voidCb, readCfgN, cfg as cfgN } from "../src/s11.ts"
import { K, makesWriter, readGiven, readK, readL, readMade, readPart, writesGiven, writesList, writesPart, writeX } from "../src/t441.ts"
import { anInner, Dearer, Priced, readGetter, readInherited, readInner, readMake, readReplaced, readTwice, replaces } from "../src/t466.ts"
import { leak, za, zb, zc, zd, ze, zg, zh, zi, zj, zn } from "../src/z1.ts"
import { y4, y5, y6, y7, y8, y9, y10, y11, y12 } from "../src/z2.ts"

const PURE = "(fun _ => pure ())"
const text = (s: string): string => `(TsLean.JsString.ofString ${JSON.stringify(s)})`
/** Calls `f`, writes, then waits for the result. */
const meanwhile = async <T>(result: Promise<T>, write: () => void): Promise<T> => { write(); return await result }

/** Defines a member of a class anew, runs, and puts back what was there. */
function replaced(on: object, name: string, by: PropertyDescriptor, run: () => unknown): unknown {
  const was = Object.getOwnPropertyDescriptor(on, name)
  Object.defineProperty(on, name, { configurable: true, ...by })
  try {
    return run()
  } finally {
    if (was === undefined) Reflect.deleteProperty(on, name)
    else Object.defineProperty(on, name, was)
  }
}
const two = (): number => 2
const notWritten = (name: string): NonNullable<Call["breaks"]> => ({ assumption: `a:unwritten.${name}.`, says: /no code outside the program is assumed to write it, its prototype or a class that extends it/ })

export const CALLS: readonly Call[] = [
  { file: "h08.ts", name: "h08cb", lean: `{ v := .int 1 } ${PURE}`, breaks: { assumption: "a:unwritten.h08cb.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return h08cb(o, () => { o.v = 7 }) } },
  { file: "h08.ts", name: "h08cb2", lean: "[.int 1] (fun n => pure (.int 2))", breaks: { assumption: "a:unwritten.h08cb2.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const xs = [1]; return h08cb2(xs, (n) => xs.push(n)) } },
  { file: "h12.ts", name: "h12cb", lean: `{ v := some (.int 1) } ${PURE}`, breaks: { assumption: "a:unwritten.h12cb.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const o: { v: number | undefined } = { v: 1 }; return h12cb(o, () => { o.v = undefined }) } },
  { file: "r6.ts", name: "g2", lean: `{ v := .int 1 } ${PURE}`, breaks: { assumption: "a:unwritten.g2.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return g2(o, (n) => { o.v = n + 8 }) } },
  { file: "r6.ts", name: "g5", lean: `TsLean.JsMap.empty ${PURE}`, breaks: { assumption: "a:unwritten.g5.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const m = new Map<string, number>(); return g5(m, () => { m.set("a", 1) }) } },
  { file: "s11.ts", name: "twice", lean: `{ v := .int 1 } ${PURE}`, breaks: { assumption: "a:unwritten.twice.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return twice(o, () => { o.v = 5 }) } },
  { file: "r3.ts", name: "v3", lean: PURE, node: () => v3(() => 5) },
  { file: "r3.ts", name: "v4", lean: PURE, node: () => v4(() => 5) },
  { file: "r3.ts", name: "v9", lean: PURE, node: () => v9(() => 5) },
  { file: "r8.ts", name: "o4", lean: `{ cb := ${PURE} }`, node: () => o4({ cb: () => 5 }) },
  { file: "r8.ts", name: "o5", lean: PURE, node: () => o5(() => 5) },
  { file: "r8.ts", name: "o6", lean: `[.int 1] ${PURE}`, node: () => o6([1], (x) => x) },
  { file: "s11.ts", name: "voidCb", lean: PURE, node: () => voidCb(() => 5) },
  { file: "h23.ts", name: "h23y", lean: "[.int 5, .int 5] (fun a => pure a)", breaks: { assumption: "a:function-input.h23y.", says: /its type shows 1 parameter and the call gives 3: it is assumed to read none/ }, node: () => h23y([5, 5], (a: number, b?: number): number => a + (b ?? 0)) },
  { file: "z1.ts", name: "za", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.za.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return meanwhile(za(o), () => { o.v = 5 }) } },
  { file: "z1.ts", name: "zb", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.zb.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return meanwhile(zb(o), () => { o.v = 5 }) } },
  { file: "z1.ts", name: "zc", args: [[1]], breaks: { assumption: "a:unwritten.zc.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const xs = [1]; return meanwhile(zc(xs), () => { xs.push(2) }) } },
  { file: "z1.ts", name: "zd", args: [new Map()], breaks: { assumption: "a:unwritten.zd.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const m = new Map<string, number>(); return meanwhile(zd(m), () => { m.set("k", 1) }) } },
  { file: "z1.ts", name: "ze", args: [{ in: { v: 1 } }], breaks: { assumption: "a:unwritten.ze.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { in: { v: 1 } }; return meanwhile(ze(o), () => { o.in.v = 5 }) } },
  { file: "z1.ts", name: "zh", args: [[{ v: 1 }, { v: 1 }]], breaks: { assumption: "a:unwritten.zh.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const xs = [{ v: 1 }, { v: 1 }]; return meanwhile(zh(xs), () => { xs[1]!.v = 5 }) } },
  { file: "z1.ts", name: "zi", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.zi.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return meanwhile(zi(o), () => { o.v = 5 }) } },
  { file: "z1.ts", name: "zj", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.zj.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return meanwhile(zj(o), () => { o.v = 5 }) } },
  { file: "z1.ts", name: "zn", args: [], breaks: { assumption: "a:unwritten.ro.", says: /`leak` gives it to code the program does not show: no code outside the program/ }, node: () => meanwhile(zn(), () => { leak().v = 5 }) },
  { file: "z1.ts", name: "zg", lean: "(fun _ => pure (.int 0))", breaks: { assumption: "a:function-input.zg.", says: /state it keeps/ }, node: () => { let c = 0; return zg(() => c++) } },
  { file: "s11.ts", name: "gap", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.gap.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return meanwhile(gap(o), () => { o.v = 5 }) } },
  { file: "h12.ts", name: "h12w", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.h12w.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o: { v: number | undefined } = { v: 1 }; return meanwhile(h12w(o), () => { o.v = undefined }) } },
  { file: "z2.ts", name: "y5", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.y5.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o: { v: number | undefined } = { v: 1 }; return meanwhile(y5(o), () => { o.v = undefined }) } },
  { file: "z2.ts", name: "y6", args: [[1]], breaks: { assumption: "a:unwritten.y6.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const xs = [1]; return meanwhile(y6(xs), () => { xs.push(2) }) } },
  { file: "z2.ts", name: "y7", args: [new Map()], breaks: { assumption: "a:unwritten.y7.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const m = new Map<string, number>(); return meanwhile(y7(m), () => { m.set("k", 1) }) } },
  { file: "z2.ts", name: "y8", args: [new Set()], breaks: { assumption: "a:unwritten.y8.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const s = new Set<number>(); return meanwhile(y8(s), () => { s.add(1) }) } },
  { file: "z2.ts", name: "y9", args: [{ v: 1 }], node: () => { const o = { v: 1 }; return meanwhile(y9(o), () => { o.v = 5 }) } },
  { file: "z2.ts", name: "y10", args: [{ v: 1 }], node: () => { const o = { v: 1 }; return meanwhile(y10(o), () => { o.v = 5 }) } },
  { file: "z2.ts", name: "y11", args: [[{ v: 1 }]], breaks: { assumption: "a:unwritten.y11.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const xs = [{ v: 1 }]; return meanwhile(y11(xs), () => { xs[0]!.v = 5 }) } },
  { file: "z2.ts", name: "y12", args: [{ v: 1 }], breaks: { assumption: "a:unwritten.y12.", says: /is read here after an `await`.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return meanwhile(y12(o), () => { o.v = 5 }) } },
  { file: "r8.ts", name: "readCfg", args: [], breaks: { assumption: "a:unwritten.cfg.", says: /another module can import it: no code outside the program/ }, node: () => { cfg.v = 9; return readCfg() } },
  { file: "r8.ts", name: "readTab", args: [], breaks: { assumption: "a:unwritten.tab.", says: /another module can import it: no code outside the program/ }, node: () => { tab.push(2); return readTab() } },
  { file: "s11.ts", name: "readCfgN", args: [], breaks: { assumption: "a:unwritten.cfg.", says: /another module can import it: no code outside the program/ }, node: () => { cfgN.n = 9; return readCfgN() } },
  { file: "t441.ts", name: "readK", args: [], breaks: { assumption: "a:unwritten.K.", says: /In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: .*`writeX` \([^ ]*t441\.ts:\d+\)/ }, node: () => { K.x = 1; writeX(K); return readK() } },
  { file: "t441.ts", name: "readMade", args: [], breaks: { assumption: "a:unwritten.K.", says: /In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: .*`makesWriter` \([^ ]*t441\.ts:\d+\)/ }, node: () => { K.x = 1; makesWriter()(K); return readMade() } },
  { file: "t441.ts", name: "readPart", args: [], breaks: { assumption: "a:unwritten.K.", says: /In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: .*`writesPart` \([^ ]*t441\.ts:\d+\)/ }, node: () => { K.x = 1; writesPart({ p: K }); return readPart() } },
  { file: "t441.ts", name: "readGiven", args: [], breaks: { assumption: "a:unwritten.K.", says: /In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: .*`writesGiven` \([^ ]*t441\.ts:\d+\)/ }, node: () => { K.x = 1; writesGiven(() => K); return readGiven() } },
  { file: "t441.ts", name: "readL", args: [], breaks: { assumption: "a:unwritten.K.", says: /In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: .*`writesList` \([^ ]*t441\.ts:\d+\)/ }, node: () => { K.l.length = 1; writesList(K.l); return readL() } },
  { file: "t466.ts", name: "readMake", args: [], breaks: notWritten("Priced"), node: () => replaced(Priced, "make", { value: two }, readMake) },
  { file: "t466.ts", name: "readTwice", args: [], breaks: notWritten("Priced"), node: () => replaced(Priced, "make", { value: two }, readTwice) },
  { file: "t466.ts", name: "readInherited", args: [], breaks: notWritten("Priced"), node: () => replaced(Dearer, "make", { value: two }, readInherited) },
  { file: "t466.ts", name: "readInner", args: [], breaks: notWritten("Inner"), node: () => replaced(anInner().constructor, "make", { value: two }, readInner) },
  { file: "t466.ts", name: "readGetter", args: [], breaks: notWritten("Inner"), node: () => replaced(Object.getPrototypeOf(anInner()) as object, "g", { get: two }, readGetter) },
  { file: "t466.ts", name: "readReplaced", args: [], breaks: { assumption: "a:unwritten.Priced.", says: /In the program, the code that is not verified is assumed not to write it either.*`replaces` \([^ ]*t466\.ts:\d+\)/ }, node: () => replaced(Priced, "make", { value: Priced.make, writable: true }, () => { replaces(Priced); return readReplaced() }) },
  { file: "s03.ts", name: "hasC", args: [{ a: 0, c: undefined }], node: () => hasC({ a: 0, c: undefined }) },
  { file: "s03.ts", name: "lenB", args: [{ b: "s" }], node: () => lenB({ b: "s" }) },
  { file: "n01.ts", name: "chainIndex", args: [{ a: [] }], node: () => chainIndex({ a: [] }) },
  { file: "r6.ts", name: "g1", lean: "(fun _ => pure (.int 0))", breaks: { assumption: "a:function-input.g1.", says: /state it keeps/ }, node: () => { let c = 0; return g1(() => c++) } },
  { file: "r6.ts", name: "g3", lean: "{ v := .int 1 } [.int 1] (fun _ => pure (.int 0))", breaks: { assumption: "a:unwritten.g3.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return g3(o, [1], () => { o.v = 5; return 0 }) } },
  { file: "r6.ts", name: "g4", lean: "{ v := .int 1 } (fun _ => pure (.int 0))", breaks: { assumption: "a:unwritten.g4.", says: /is read here after `f`, whose body.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return g4(o, () => { o.v = 5; return 0 }) } },
  { file: "r6.ts", name: "lk", args: [new Map([["a", 1]])], node: () => lk({ a: 1 }) },
  { file: "r6.ts", name: "w1", args: [{ a: 1 }], breaks: { assumption: "a:realm.6.w1.", says: /holds no property of that name/ }, node: () => { const wide = { a: 1, b: 5 }; const narrow: { readonly a: number } = wide; return w1(narrow) } },
  { file: "z2.ts", name: "y4", lean: "{ v := .int 1 } (fun _ => pure (.int 0))", breaks: { assumption: "a:unwritten.y4.", says: /is read here after `w`, whose body.*no code outside this declaration writes it/ }, node: () => { const o = { v: 1 }; return y4(o, () => { o.v = 5; return 0 }) } },
  { file: "h23.ts", name: "h23p", lean: `(fun _ => pure ${text("undefined")})`, breaks: { assumption: "a:function-input.h23p.", says: /`g` whose body the program does not show stands where a type shows 2 parameters, and its own type shows 1 parameter: it is assumed to read none/ }, node: () => h23p((_a: number, b?: string) => typeof b) },
  { file: "h23.ts", name: "h23m2", lean: `(fun _ => pure ${text("undefined")})`, breaks: { assumption: "a:function-input.h23m2.", says: /`g` whose body the program does not show stands where a type shows 2 parameters, and its own type shows 1 parameter: it is assumed to read none/ }, node: () => h23m2((_a: number, b?: string) => typeof b) },
  { file: "h23.ts", name: "h23w", lean: `(fun _ => pure ${text("undefined")})`, breaks: { assumption: "a:function-input.h23w.", says: /`g` whose body the program does not show stands where a type shows 2 parameters, and its own type shows 1 parameter: it is assumed to read none/ }, node: () => h23w((_a: number, b?: string) => typeof b) },
  { file: "lib.ts", name: "call2", lean: `(fun _ _ => pure ${text("x")})`, node: () => call2(() => "x") },
  { file: "lib.ts", name: "optB", args: [{ a: 1 }], node: () => optB({ a: 1 }) },
  { file: "lib.ts", name: "typeofA", args: [{ a: 1 }], node: () => typeofA({ a: 1 }) },
  { file: "h09.ts", name: "h09cb", lean: "[{ k := TsLean.JsString.ofString \"c\" }] (fun _ => pure (.int 1))", node: () => h09cb([{ k: "c" }], () => 1) },
  // The result has the type `{ a: number }`, which does not show `b`.
  { file: "h11.ts", name: "h11g", args: [{ a: 1, b: "s" }], node: () => ({ a: h11g({ a: 1, b: "s" }).a }) },
  { file: "h11.ts", name: "h11u", args: [{ a: 1 }], node: () => h11u({ t: "x", a: 1 }) },
  { file: "h26.ts", name: "h26l", args: [[[1], [2]]], node: () => h26l([[1], [2]]) },
  { file: "r5.ts", name: "t5", args: [[1, 2]], node: () => t5([1, 2]) },
]
