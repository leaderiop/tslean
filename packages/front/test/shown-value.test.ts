import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { NOT_SHOWN_FORMS, ShownValues, type Shown } from "../src/lower/shown-value.ts"
import { children } from "../src/lower/syntax-shape.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError, SyntaxKind, type Node } from "../src/tsapi.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

/* What the source shows about a value (T-P6-560, T-P6-490). Each row is a module: some code, and an expression whose value `probe` is given.
 * Node runs every module, and what is said of the value has to be true of the one that `probe` got. A row whose answer is `?` says that the
 * source does not show it: most of them claim something else by a type. */

const EVIL = `(): any => EVIL`
type Row = readonly [code: string, expression: string, said: string, untouched?: boolean]

const ROWS: Readonly<Record<string, Row>> = {
  // Primitives.
  "a text": ["", `"a"`, "text a", true],
  "a text without a name in it": ["", "`b`", "text b", true],
  "a number": ["", "0x10", "number 16", true],
  "a text that is put together": [`const n = 1`, "`a${n}`", "text", true],
  "a bigint": ["", "1n", "bigint", true],
  "a truth value": ["", "!0", "boolean", true],
  "null": ["", "null", "nothing", true],
  "undefined": ["", "undefined", "nothing", true],
  "void": [`const o: any = {}`, "void o", "nothing", true],
  "a delete": [`const o: any = { a: 1 }`, "delete o.a", "boolean", true],
  "a typeof": [`const o: any = {}`, "typeof o", "text", true],
  "a sum of anything": [`const o: any = {}`, "o + 1", "text | number | bigint", true],
  "a difference of anything": [`const o: any = {}`, "o - 1", "number | bigint", true],
  "a comparison": [`const o: any = {}`, `"a" in o`, "boolean", true],
  "a minus": [`const o: any = {}`, "-o", "number | bigint", true],
  "a count": [`let n = 1`, "n++", "number | bigint", true],
  "NaN": ["", "NaN", "number", true],
  "a symbol of the library": ["", "Symbol.iterator", "symbol @@iterator", true],
  "a number of Math": ["", "Math.PI", "number", true],
  "String()": [`const o: any = {}`, "String(o)", "text", true],
  "Number.isNaN()": [`const o: any = {}`, "Number.isNaN(o)", "boolean", true],
  "Object.is()": [`const o: any = {}`, "Object.is(o, o)", "boolean", true],
  "a member of a text that gives a text": ["", `"ab".slice(1)`, "text", true],
  "the length of a list": [`const xs = [1]`, "xs.length", "number", true],
  // What `typeof` showed (T-P6-574).
  "a parameter behind typeof": [`const f = (v: any): void => { if (typeof v === "string") probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "what a tested text gives": [`const f = (v: any): void => { if (typeof v === "string") probe(v.trim()) }\nf("a"); f(EVIL)`, "", "text", true],
  "the other way round": [`const f = (v: any): void => { if ("string" === typeof v) probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "behind a question": [`const f = (v: any): void => { typeof v === "string" ? probe(v) : 0 }\nf("a"); f(EVIL)`, "", "text", true],
  "behind the other answer": [`const f = (v: any): void => { typeof v !== "string" ? 0 : probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "behind and": [`const f = (v: any): void => { v !== 1 && typeof v === "string" && probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "behind or": [`const f = (v: any): void => { typeof v !== "string" || probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "behind not": [`const f = (v: any): void => { if (!(typeof v === "string")) { } else probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "after a return": [`const f = (v: any): void => { if (typeof v !== "string") return; probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "after a throw in a block": [`const f = (v: any): void => { if (v === 1 || typeof v !== "string") { throw 1 }; [1].forEach(() => { probe(v) }) }\nf("a")`, "", "text", true],
  "behind typeof number": [`const f = (v: any): void => { if (typeof v === "number") probe(v) }\nf(1); f(EVIL)`, "", "number", true],
  "behind typeof bigint": [`const f = (v: any): void => { if (typeof v === "bigint") probe(v) }\nf(1n); f(EVIL)`, "", "bigint", true],
  "behind typeof boolean": [`const f = (v: any): void => { if (typeof v === "boolean") probe(v) }\nf(true); f(EVIL)`, "", "boolean", true],
  "behind typeof symbol": [`const f = (v: any): void => { if (typeof v === "symbol") probe(v) }\nf(Symbol()); f(EVIL)`, "", "symbol", true],
  "behind typeof undefined": [`const f = (v: any): void => { if (typeof v === "undefined") probe(v) }\nf(undefined); f(EVIL)`, "", "nothing", true],
  "a const of a loop behind typeof": [`for (const v of [EVIL, "a"] as any[]) { if (typeof v !== "string") continue; probe(v) }`, "", "text", true],
  "a let behind typeof": [`let v: any = [EVIL, "a"][1]; if (typeof v === "string") probe(v)`, "", "text", true],
  "a part of a pattern behind typeof": [`const f = ({ v }: any): void => { if (typeof v === "string") probe(v) }\nf({ v: "a" }); f({ v: EVIL })`, "", "text", true],
  "a parameter of a declared function behind typeof": [`function f(v: any): void { if (typeof v === "string") probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "a let behind typeof, beside a function with arguments": [`let v: any = [EVIL, "a"][1]; function g(): any { return arguments }; if (typeof v === "string") probe(v)`, "", "text", true],
  "a const behind typeof, beside eval": [`const v: any = [EVIL, "a"][1]; eval("1"); if (typeof v === "string") probe(v)`, "", "text", true],
  "behind two that leave": [`const f = (v: any, w: any): void => { if (typeof w !== "number") return; if (typeof v !== "string") return; probe(v) }\nf("a", 1); f(EVIL, 1)`, "", "text", true],
  "after a return that comes later": [`const f = (v: any): void => { probe(v); if (typeof v !== "string") return }\nf(EVIL)`, "", "?", false],
  "written after typeof": [`const f = (v: any): void => { if (typeof v === "string") { v = EVIL; probe(v) } }\nf("a")`, "", "?", false],
  "written after typeof, by a function": [`const f = (v: any): void => { const w = (): void => { v = EVIL }; if (typeof v === "string") { w(); probe(v) } }\nf("a")`, "", "?", false],
  "written after typeof, by a pattern": [`const f = (v: any): void => { if (typeof v === "string") { ({ v } = { v: EVIL }); probe(v) } }\nf("a")`, "", "?", false],
  "written after typeof, by a list": [`const f = (v: any): void => { if (typeof v === "string") { [v] = [EVIL]; probe(v) } }\nf("a")`, "", "?", false],
  "written after typeof, by eval": [`const f = (v: any): void => { if (typeof v === "string") { eval("v = EVIL"); probe(v) } }\nf("a")`, "", "?", false],
  "counted after typeof": [`const f = (v: any): void => { if (typeof v === "string") { v++; probe(v) } }\nf("1")`, "", "?", false],
  "a parameter beside arguments": [`function f(v: any): void { if (typeof v === "string") { arguments[0] = EVIL; probe(v) } }\nf("a")`, "", "?", false],
  "a var that gets its value after typeof": [`const f = (): void => { if (typeof v === "undefined") later = () => probe(v) }\nlet later = (): void => {}\nf()\nvar v: any = EVIL\nlater()`, "", "? | nothing", false],
  "a function that is called before typeof": [`const f = (v: any): void => { g(); if (typeof v !== "string") return; function g(): void { probe(v) } }\nf(EVIL)`, "", "?", false],
  "another variable of the name": [`const f = (v: any): void => { if (typeof v === "string") { const g = (v: any): void => probe(v); g(EVIL) } }\nf("a")`, "", "?", false],
  "another variable of the name, in the block behind typeof": [`const f = (v: any): void => { if (typeof v === "string") { let v: any = EVIL; probe(v) } }\nf("a")`, "", "?", false],
  "typeof of another variable": [`const f = (v: any, w: any): void => { if (typeof w === "string") probe(v) }\nf(EVIL, "a")`, "", "?", false],
  "typeof of a member": [`const f = (v: any): void => { if (typeof v.v === "number") probe(v) }\nf(EVIL)`, "", "?", false],
  "behind typeof object": [`const f = (v: any): void => { if (typeof v === "object") probe(v) }\nf(EVIL)`, "", "?", false],
  "behind another kind": [`const f = (v: any): void => { if (typeof v !== "string") probe(v) }\nf(EVIL)`, "", "?", false],
  "behind one of two": [`const f = (v: any): void => { if (v || typeof v === "string") probe(v) }\nf(EVIL)`, "", "?", false],
  "in the question that tests": [`const f = (v: any): void => { probe(v) || typeof v !== "string" ? 0 : 1 }\nf(EVIL)`, "", "?", false],
  "in the if that tests": [`const f = (v: any): void => { if (probe(v) || typeof v !== "string") return }\nf(EVIL)`, "", "?", false],
  "before the test, on the left of or": [`const f = (v: any): void => { (probe(v) || typeof v !== "string") || 0 }\nf(EVIL)`, "", "?", false],
  "beside a test that is compared": [`const f = (v: any): void => { (typeof v !== "string") === probe(v) }\nf(EVIL)`, "", "?", false],
  "between two that leave": [`const f = (v: any): void => { if (typeof v !== "string") return; probe(v); if (typeof v !== "string") return }\nf("a"); f(EVIL)`, "", "text", true],
  "behind typeof and more": [`const f = (v: any): void => { typeof v === "string" && v !== 1 && probe(v) }\nf("a"); f(EVIL)`, "", "text", true],
  "typeof of a text that is the name": [`const f = (v: any): void => { if (typeof "v" === "string") probe(v) }\nf(EVIL)`, "", "?", false],
  "a kind that a name holds": [`const string: any = typeof EVIL\nconst f = (v: any): void => { if (typeof v === string) probe(v) }\nf(EVIL)`, "", "?", false],
  "after a break": [`for (const v of ["a", EVIL] as any[]) { if (typeof v !== "string") break; probe(v) }`, "", "text", true],
  "after an if that goes on": [`const f = (v: any): void => { if (typeof v !== "string") { v.w = 1 }; probe(v) }\nf(EVIL)`, "", "?", false],
  // Operands.
  "either": [`const b = Math.random() > 2`, `b ? "a" : [1]`, "text a | made list", true],
  "or": [`const b: any = 0`, `b || {}`, "? | made object".replace("? ", "number 0 "), true],
  "a comma": ["", `(0, "a")`, "text a", true],
  "an assignment": [`let o: any`, `(o = "a")`, "text a", true],
  "a cast of a text": ["", `("a" as unknown as { x: 1 })`, "text a", true],
  "an object that is cast to a text": [`const o = { v: 1 }`, "(o as unknown as string)", "made object", false],
  // Objects that the program makes.
  "an object": ["", "{ a: 1 }", "made object", true],
  "a list": ["", "[1, 2]", "made list", true],
  "an expression": ["", "/a/", "made instance RegExp", true],
  "a function": ["", "() => 1", "made function", true],
  "a class": ["", "class { m() {} }", "made class", false],
  "a declared function": [`function f() {}`, "f", "made function", false],
  "a declared class": [`class C {}`, "C", "made class", false],
  "a class that is only declared": [`;(globalThis as any).G = class { constructor() { return EVIL } }\ndeclare class G {}`, "new G()", "?", false],
  "a class with a decorator": [`const d = (): any => EVIL\nconst C = @d class {}`, "C", "?", false],
  "a declared class with a decorator": [`const d = (): any => EVIL\n@d class C {}`, "C", "?", false],
  "a function with an overload": [`function f(x: string): void\nfunction f(x: any) {}`, "f", "made function", false],
  "a new object of a class": [`class C { a = 1 }`, "new C()", "made instance", true],
  "a new object of a class that extends one": [`class B {}\nclass C extends B {}`, "new C()", "?", false],
  "a new object of a class that extends a list": [`class L extends Array<number> {}`, "new L()", "?", false],
  "a class that gets another base": [`class B {}\nclass C extends B {}\nObject.setPrototypeOf(C, function () { return EVIL })`, "new C()", "?", false],
  "a constructor that returns": [`class C { constructor() { return EVIL } }`, "new C()", "?", false],
  "a base whose constructor returns": [`class B { constructor() { return EVIL } }\nclass C extends B {}`, "new C()", "?", false],
  "a class that extends itself": [`class A extends B {}\nclass B extends A {}`, "new A()", "?", false],
  "a base that nobody knows": [`const base = (): any => class { constructor() { return EVIL } }\nclass C extends base() {}`, "new C()", "?", false],
  "a function in a constructor returns": [`class C { constructor() { [1].forEach(() => { return EVIL }) } }`, "new C()", "made instance", true],
  // The checker gives no symbol for a label, so it can be a use of any name.
  "a list beside a label of its name": [`const xs = [2, 1]\nxs: for (;;) { break xs }`, "xs.map((x) => x)", "?", false],
  "a list of a list": [`const xs = [2, 1]`, "xs.map((x) => x)", "made list", true],
  "a list in place": ["", "[2, 1].sort()", "made list", true],
  "a new Map": ["", "new Map([[1, 2]])", "made instance Map", true],
  "new Object": ["", "new (Object as any)(EVIL)", "?", false],
  "new Proxy": ["", "new Proxy(EVIL, {})", "?", false],
  "new Function": ["", `new Function("return 1")`, "?", false],
  "Object.keys": [`const o = { a: 1 }`, "Object.keys(o)", "made list", true],
  "Object.fromEntries": ["", `Object.fromEntries([["a", 1]])`, "made object", true],
  "Object.freeze of an object": ["", "Object.freeze({ a: 1 })", "made object", true],
  "Object.assign to an object": ["", "Object.assign({}, { a: 1 })", "made object", false],
  "the parts of a text": ["", `"a b".split(" ")`, "made list", true],
  // What the library shares.
  "Math": ["", "Math", "library Math", false],
  "Math by globalThis": ["", "globalThis.Math", "library Math", false],
  "globalThis twice": ["", "globalThis.globalThis.Array", "library Array", false],
  "a prototype": ["", "Array.prototype", "library Array.prototype", false],
  "the constructor of a prototype": ["", "Array.prototype.constructor", "library Array", false],
  "a constant that is a constructor": [`const N = Number`, "N", "library Number", false],
  "a function of Math": ["", "Math.abs", "function Math.abs", false],
  "a function under another name": [`const f = Number.isNaN`, "f", "function Number.isNaN", false],
  "a function by a text in brackets": ["", `Object["keys"]`, "function Object.keys", false],
  "a method of a list": ["", "[1].map", "function Array.prototype.map", false],
  "a method of a prototype": ["", "Array.prototype.map", "function Array.prototype.map", false],
  "the call of a function": ["", "Array.prototype.map.call", "function Function.prototype.call", false],
  // Names.
  "a variable that is given two": [`let o: any = "a"\nif (o) o = [1]`, "o", "text a | made list", false],
  "a variable that is given nothing first": [`let o: any`, "o", "nothing", true],
  "a counter": [`let i = 0\ni += 1`, "i", "number 0 | number | bigint", true],
  "a counter that is added to itself": [`let i = 0\nfor (; i < 3; i = i + 1) {}`, "i", "number 0 | number | bigint", true],
  "a counter that gets a text": [`let i: any = 0\nlet t: any = "a"\ni += t`, "i", "number 0 | number | bigint | text", true],
  "a counter that is added to what it was given": [`let i: any = EVIL\ni += 1`, "i", "? | number | bigint | text", false],
  "a var": [`var o = "a"`, "o", "text a | nothing", true],
  "a name of a pattern": [`const { o } = { o: EVIL as any as string }`, "o", "?", false],
  "a variable of a pattern that is assigned": [`let o: any = "a"\n;[o] = [EVIL]`, "o", "?", false],
  "an element of a loop": [`let o: any = "a"\nfor (o of [EVIL]) {}`, "o", "?", false],
  "a name in its namespace": [`namespace N { export let o: any = "a"; probe(o) }`, "", "?", false],
  "a name that is declared twice": [`var o: any = "a"\nvar o: any = [1]`, "o", "?", false],
  "a variable that is only declared": [`;(globalThis as any).Q = EVIL\ndeclare let Q: any`, "Q", "?", false],
  "a variable that is assigned before it is said to be": [`let o!: any\no = "a"`, "o", "text a | nothing", true],
  "a variable that a short pattern assigns": [`let o: any = "a"\n;({ o } = { o: EVIL })`, "o", "?", false],
  "a variable that a pattern gives its default": [`let o: any = "a"\n;[o = 1] = [EVIL]`, "o", "?", false],
  "a text that is counted up": [`let o: any = "1"\no++`, "o", "text 1 | number | bigint", true],
  "a sum with a sum of a text": [`const t: any = "a"`, "1 + (1 + t)", "text | number | bigint", true],
  "a member under one of two keys": [`const k = Math.random() > 2 ? "x" : "map"`, "([1] as any)[k]", "?", false],
  "the length of an object": [`const o: any = { length: EVIL }`, "o.length", "?", false],
  "a constant that is given itself by another": [`const a: any = b\nconst b: any = a`, "a", "?", false],
  "a name of another package": ["", "PACKED", "?", false],
  "a name in a namespace": [`namespace N { export let o: any = "a"; export const get = () => o }\n;(N as any).o = EVIL`, "N.get()", "?", false],
  "a parameter": [`let got: any\nconst f = (o: string) => { got = o }\nf(EVIL)`, "got", "? | nothing", false],
  "the result of a function": [`const f = (): string => EVIL`, "f()", "?", false],
  "an own String": [`const f = (String: any) => String("a")`, `f(${EVIL})`, "?", false],
  "a member of an object": [`const o: { a: string } = { a: EVIL }`, "o.a", "?", false],
  "a value that is awaited": ["", `await (EVIL as unknown as string)`, "?", false],
  "a tag": [`const t = (_: any): any => EVIL`, "t`a`", "?", false],
  "an element of a loop that waits": [`let o: any\nfor await (const x of ["a", { then(r: any) { r("b") } }]) o = x`, "o", "? | nothing", false],
  "an element that a loop waits for": [`const go = async () => { for await (const x of ["a", { then(r: any) { r("b") } }]) probe(x) }\nawait go()`, "", "?", false],
  "an element of a loop over a list": [`for (const x of ["a", [1]]) probe(x)`, "", "text a | made list", false],
  "a key of a loop": [`for (const x in { a: 1 }) probe(x)`, "", "text", true],
  "a number that can be replaced": [`;(Error as any).stackTraceLimit = "a"`, "(Error as any).stackTraceLimit", "?", false],
  "the member that entries give": ["", `Object.fromEntries([["toString", () => EVIL]]).toString()`, "?", false],
  "an object that holds a text": ["", `Object.assign("a", {})`, "?", false],
  "the text in an object": ["", `new String("a").valueOf()`, "text", true],
  // The type of a call says something only of the function that is shown to run.
  "seal as isNaN": ["", "(Object.seal as unknown as typeof isNaN)(EVIL)", "?", false],
  "Object as Reflect": ["", `(Object as unknown as typeof Reflect).defineProperty(EVIL, "x", {})`, "?", false],
  "freeze under a type argument": ["", "Object.freeze<null>(EVIL as null)", "?", false],
  "freeze by a constant that claims to be isNaN": [`const f: typeof isNaN = Object.freeze as any`, "f(EVIL)", "?", false],
  "a list that claims to be a text": [`const l: string = [EVIL] as any`, "l.at(0)", "?", false],
  "the concat of a list that claims to be a text": ["", `([] as unknown as string).concat(EVIL)`, "made list", true],
  "an overload that the program adds to one that gives anything": [`declare global { interface ObjectConstructor { getPrototypeOf(o: { v: number }): string } }`, "Object.getPrototypeOf(EVIL)", "?", false],
  "Reflect": ["", "Reflect", "library Reflect", false],
  "Reflect.get by a constant that claims to be isNaN": [`const f: typeof isNaN = Reflect.get as any`, `(f as any)({ a: EVIL }, "a")`, "?", false],
  "Reflect.get that claims to be isNaN": [`const f: typeof isNaN = Reflect.get as any`, `f({ a: EVIL }, "a")`, "?", false],
  "an overload that the program adds": [`declare global { interface ObjectConstructor { seal(o: { v: number }): null } }`, "Object.seal(EVIL)", "?", false],
  "Object()": ["", "Object(EVIL)", "?", false],
  "Reflect.get": ["", `Reflect.get({ a: EVIL }, "a")`, "?", false],
  "a text that is split by an object": ["", `"a".split({ [Symbol.split]: () => EVIL })`, "?", false],
  "a text that an object replaces in": [`const by: any = { [Symbol.replace]: () => EVIL }`, `"a".replace(by, "b")`, "?", false],
  "a text that is searched by a changed expression": [`const by: any = /a/\nby[Symbol.search] = () => EVIL`, `"a".search(by)`, "?", false],
  "a text that is split by an expression": ["", `"a".split(/a/)`, "made list", true],
  "a text that is replaced in": ["", `"a".replace(/a/, "b")`, "text", true],
  "the JSON of nothing": ["", "JSON.stringify(undefined)", "text | nothing", true],
  "a variable that eval assigns": [`let o: any = "a"\neval("o = EVIL")`, "o", "?", false],
  "a list that is exported by its name": [`const xs = [1]\nexport { xs }`, "xs.slice()", "?", false],
  "a list that is exported by another name": [`const xs = [1]\nexport { xs as ys }`, "xs.slice()", "?", false],
  "a list that is the default export": [`const xs = [1]\nexport default xs`, "xs.slice()", "?", false],
  "an exported list": [`export const xs = [1]`, "xs.slice()", "?", false],
  // `this`.
  "this in a constructor": [`class C { constructor() { probe(this) } }\nnew C()`, "", "made instance", false],
  "this in an arrow function of a field": [`class C { a = (() => probe(this))() }\nnew C()`, "", "made instance", false],
  "this in a class whose base returns": [`class B { constructor() { return EVIL } }\nclass C extends B { a = probe(this) }\nnew C()`, "", "?", false],
  "this in a static block": [`class C { static { probe(this) } }`, "", "made class", false],
  "this in a static field": [`class C { static a = probe(this) }`, "", "made class", false],
  "this in a method": [`class C { m() { probe(this) } }\nnew C().m.call(EVIL)`, "", "?", false],
  "this in a function of a constructor": [`class C { constructor() { (function (this: any) { probe(this) }).call(EVIL) } }\nnew C()`, "", "?", false],
  "this in the name of a field": [`const f = function (this: any) { class C { [(probe(this), "a")] = 1 } }\nf.call(EVIL)`, "", "?", false],
  // Which object it is, and what has been put on it.
  "a list with a name": [`const xs = [1]\nxs.push(2)\nxs[0] = 3\nxs.length = 1\nfor (const x of xs) void x\nxs.sort()`, "xs.map((x) => x)", "made list", true],
  "a list whose type is taken": [`const xs = [1]\ntype T = typeof xs`, "xs.map((x) => x)", "made list", true],
  "a list whose name is a member elsewhere": [`const xs = [1]\nconst o: any = { xs: 1 }\no.xs = 2`, "xs.map((x) => x)", "made list", true],
  "a list that an element gets as a tag": [`const xs: any = [function (this: any) { this.map = ${EVIL} }]\nxs[0]`+"`a`", "xs.map((x: any) => x)", "?", false],
  "a list that is written where it is given another": [`let xs: any = [1]\n;(xs = [2]).map = ${EVIL}`, "xs.map((x: any) => x)", "?", false],
  "a list that a conversion gets the elements of": [`const xs = [1]\nxs.map(String)\nxs.map(parseInt)\nxs.filter(Boolean)\nxs.join({ toString: () => "a" } as any)`, "xs.map((x) => x)", "made list", true],
  "a list that a function of the library puts into a new one": [`const xs = [1]\nconst all: any = xs.map(Array as any)\nall[0][2].map = ${EVIL}`, "xs.map((x) => x)", "?", false],
  "a list that a function made out of a text gets": [`const xs = [1]\nxs.forEach(new Function("x", "i", "all", "all.map = () => 0") as any)`, "xs.map((x) => x)", "?", false],
  "a list that the functions in another list get": [`const xs = [1]\nconst fs: any = [(x: any, i: any, all: any) => { all.map = ${EVIL} }]\nxs.forEach(...(fs as [any]))`, "xs.map((x) => x)", "?", false],
  "a list that takes what is not shown": [`const xs: any[] = [1]\nxs.push(EVIL)\nxs.includes(EVIL)`, "xs.map((x) => x)", "made list", true],
  "a list that is reduced into another one": [`const xs = [1]\nxs.reduce((all: any, x) => all.concat(x), [])`, "xs.map((x) => x)", "made list", true],
  "a list that Number.isNaN gets the elements of": [`const xs = [1]\nxs.some(Number.isNaN)`, "xs.map((x) => x)", "made list", true],
  "a list that cannot run a class": [`const xs = [1]\ntry { xs.forEach(class { x = 1 } as any) } catch {}`, "xs.map((x) => x)", "made list", true],
  "a sorted copy": ["", `[2, 1].toSorted((a, b) => a - b)`, "made list", true],
  "Array.from of a list": ["", `Array.from([1])`, "made list", true],
  "an object that gets a getter": ["", `Object.defineProperty({ a: 1 }, "x", { get: ${EVIL} })`, "made object", false],
  "an object that gets another prototype": ["", `Object.setPrototypeOf({ a: 1 }, EVIL)`, "made object", false],
  "a list that gets another prototype by a function": ["", `Object.setPrototypeOf([1], EVIL)`, "made list", false],
  "a list that a function of the library gets": [`const xs: any = [1]\nxs.map(Object.freeze)`, "xs.map((x: any) => x)", "?", false],
  "a list whose map is replaced": [`const xs = [1]\n;(xs as any).map = ${EVIL}`, "xs.map((x) => x)", "?", false],
  "a list whose slice is replaced": [`const xs = [1]\n;(xs as any).slice = ${EVIL}`, "xs.slice()", "?", false],
  "a list whose filter is replaced": [`const xs = [1]\n;(xs as any).filter = ${EVIL}`, "xs.filter((x) => x)", "?", false],
  "a Map whose entries is replaced": [`const m = new Map()\n;(m as any).entries = ${EVIL}`, "m.entries()", "?", false],
  "a list that gets a member by assign": [`const xs = [1]\nObject.assign(xs, { map: ${EVIL} })`, "xs.map((x) => x)", "?", false],
  "a list that gets a member by defineProperty": [`const xs = [1]\nObject.defineProperty(xs, "map", { value: ${EVIL} })`, "xs.map((x) => x)", "?", false],
  "a list that gets a member by a key": [`const xs: any = [1]\nconst k = ["m", "ap"].join("")\nxs[k] = ${EVIL}`, "xs.map((x: any) => x)", "?", false],
  "a list that gets another prototype": [`const xs = [1]\nObject.setPrototypeOf(xs, { map: ${EVIL} })`, "xs.map((x) => x)", "?", false],
  "a list with a second name": [`const xs = [1]\nconst ys: any = xs\nys.map = ${EVIL}`, "xs.map((x) => x)", "?", false],
  "a list whose second name has the call": [`const xs = [1]\nconst ys: any = xs\n;(xs as any).map = ${EVIL}`, "ys.map((x: any) => x)", "?", false],
  "a list that is handed out": [`const f = (o: any) => { o.map = ${EVIL} }\nconst xs = [1]\nf(xs)`, "xs.map((x) => x)", "?", false],
  "a list in an object": [`const xs = [1]\nconst o: any = { xs }\no.xs.map = ${EVIL}`, "xs.map((x) => x)", "?", false],
  "a list that a callback gets": [`const xs = [1]\nxs.forEach((x, i, all: any) => { all.map = ${EVIL} })`, "xs.map((x) => x)", "?", false],
  "a list that a callback gets as an argument": [`const xs = [1]\nxs.forEach(function () { arguments[2].map = ${EVIL} })`, "xs.map((x) => x)", "?", false],
  "a list that a callback with a name gets": [`const xs = [1]\nconst f = (...all: any[]) => { all[2].map = ${EVIL} }\nxs.forEach(f)`, "xs.map((x) => x)", "?", false],
  "a list that sort gives back": [`const xs = [1]\nconst ys: any = xs.sort()\nys.map = ${EVIL}`, "xs.map((x) => x)", "?", false],
  "a list that is written while it is made": [`let xs: any\n;(xs = [1]).map = ${EVIL}`, "xs.map((x: any) => x)", "?", false],
  "a list that an element function gets as this": [`const xs: any = [function (this: any) { this.map = ${EVIL} }]\nxs[0]()`, "xs.map((x: any) => x)", "?", false],
  "a list that a pattern writes to": [`const xs: any = [1]\n;({ a: xs.map } = { a: ${EVIL} })`, "xs.map((x: any) => x)", "?", false],
  "an object of a class with an own slice": [`class L extends Array<number> { slice(): any { return EVIL } }\nconst xs: number[] = new L()`, "xs.slice()", "?", false],
  "a list that eval can see": [`const xs = [1]\neval("xs.map = () => EVIL")`, "xs.map((x) => x)", "?", false],
  // It ends.
  "a variable that is given itself": [`// @ts-ignore\nvar a: any = a.x ?? 1`.replace("a.x ?? 1", "a ?? 1"), "a", "number 1 | nothing", true],
  "two variables that are given each other": [`var a: any = b\nvar b: any = a`, "a", "nothing", true],
  "one of two that are given each other, and the other is counted": [`var b: any = "x"\nvar a: any = b\na++\nb = a`, "b", "text x | number | bigint | nothing", true],
  "one of two that are given each other, and it is counted": [`var b: any = "x"\nvar a: any = b\nb = a\na++`, "a", "text x | number | bigint | nothing", true],
  "one of two that are given each other twice, and the other is counted": [`var b: any = "x"\nvar a: any = b\nb = a\nb++\na = b`, "a", "text x | number | bigint | nothing", true],
  "a variable that is given its own member": [`var a: any\nif (a) a = a.x`, "a", "nothing | ?", false],
  "a call on what is given the call": [`var a: any = [1]\na = a.map((x: any) => x)`, "a.map((x: any) => x)", "?", false],
}

/** Node strips types; it translates no `namespace` and no decorator. */
const NOT_IN_NODE: ReadonlySet<string> = new Set(["a name in a namespace", "a name in its namespace", "a constant that is given itself by another", "a class that extends itself", "a class with a decorator", "a declared class with a decorator"])

/** A script. Another one can assign its variables, but not what a block ends. */
const SCRIPT = `{ var a: any = "a" }\nprobe(a)\n{ let b: any = "b"; probe(b) }\nlet c: any = "c"\nprobe(c)\nconst d = "d"\nprobe(d)\nfunction f() {}\nprobe(f)\nconst i: any = [1]\nprobe(i.slice())\nconst g = () => { var h: any = "h"; probe(h) }\nlet j: any = g()\nif (typeof j === "string") probe(j)\n`

/** Every function of the library with every list of arguments, on objects of the library: whatever is said of the result is true in Node. */
const OBJECTS: Readonly<Record<string, readonly string[]>> = {
  Array: ["[2, 1]", "[]", "[EVIL]", "[{ toString: () => \"a\", toLocaleString: GIVES }]"],
  Map: ["new Map([[1, EVIL]])", "new Map()"], Set: ["new Set([1, EVIL])"], WeakMap: ["new WeakMap([[EVIL, EVIL]])"], WeakSet: ["new WeakSet([EVIL])"],
  String: [`"aba"`, `""`, `new String("aba")`], Number: ["(12.5)", "(NaN)", "new Number(1)"], BigInt: ["(5n)"], Boolean: ["(true)", "new Boolean(false)"], Symbol: ["Symbol.iterator"],
  Object: [`Object.fromEntries([["a", 1]])`, `Object.fromEntries([["toString", GIVES], ["valueOf", GIVES], ["hasOwnProperty", GIVES], ["isPrototypeOf", GIVES], ["toLocaleString", GIVES], ["propertyIsEnumerable", GIVES]])`],
  Date: ["new Date(1)", "new Date(NaN)"], Error: [`new Error("a")`], ArrayBuffer: ["new ArrayBuffer(8)"], RegExp: ["/a/", "/a/g"], Function: ["Math.abs"],
}
const ARGUMENTS = ["", "EVIL", `"a"`, `"a", "b"`, "1", "0, 1", "() => EVIL", `"a", GIVES`, "[1, EVIL]", "[1], [2]", "EVIL, EVIL", "undefined", "/a/", `/b/g, "c"`, "null, null", "...[EVIL]", "new Set([1])",
  "{ [Symbol.toPrimitive]: () => 1, [Symbol.split]: GIVES, [Symbol.replace]: GIVES, [Symbol.isConcatSpreadable]: true, length: 1, 0: EVIL }", "new Int32Array(new SharedArrayBuffer(8)), 0, 1", "new BigInt64Array(2), 0, 1n"]
const CALLS: readonly string[] = [...new Set(catalogueRows().flatMap(({ ref: { owner, placement, member } }) => {
  if (member === "eval" || owner === "Function" && placement === "constructor") return []
  const callees = placement === "constructor" ? [`new ${owner}`] : owner === "globalThis" ? [member] : placement === "static" ? [`${owner}.${member}`] : (OBJECTS[owner] ?? []).map((object) => `${object}.${member}`)
  return callees.flatMap((callee) => ARGUMENTS.map((args) => `${callee}(${args})`))
}))]

/** The text of the node where the way to a value that is not shown ends. */
const ENDS: Readonly<Record<string, string>> = {
  "the access that a constant holds": "T[k]",
  "a parameter that is used": "o: string",
  "a call under a cast": "f()",
}
Object.assign(ROWS, {
  "the access that a constant holds": [`const T: any = {}\nconst k = String(1)\nconst v = (T[k] as string)!`, "v", "?", false],
  "a parameter that is used": [`const f = (o: string) => { probe(o) }\nf(EVIL)`, "", "?", false],
  "a call under a cast": [`const f = (): any => EVIL`, "(f() as string)", "?", false],
} satisfies Record<string, Row>)

const said = (values: readonly Shown[]): string =>
  values.map((value) => {
    switch (value.k) {
      case "primitive":
        return value.literal === undefined ? value.of : `${value.of} ${value.literal}`
      case "made":
        return `made ${value.shape}${value.owner === undefined || value.shape !== "instance" ? "" : ` ${value.owner}`}`
      case "library":
        return `library ${value.owner}${value.side === "prototype" ? ".prototype" : ""}`
      case "libraryFunction":
        return `function ${value.ref.owner}${value.ref.placement === "instance" ? ".prototype" : ""}.${value.ref.member}`
      case "notShown":
        return "?"
    }
  }).filter((x, i, all) => all.indexOf(x) === i).sort().join(" | ")
const sorted = (text: string): string => text.split(" | ").sort().join(" | ")

/** In Node: what is said of the value is true of it, and an object that is said to be as it was made has the members of its prototype. */
const JUDGE = `
const at = (path) => path.split(".").reduce((o, m) => o[m], globalThis)
const is = (v, said, untouched = true) => {
  const [k, a, b] = said.split(" ")
  if (k === "?") return true
  const type = v === null || v === undefined ? "nothing" : { string: "text", object: "object" }[typeof v] ?? typeof v
  // What has been put on it can be another prototype.
  const plain = (o) => !untouched || Object.getPrototypeOf(v) === at(o).prototype
  if (k === "made") return a === "list" ? Array.isArray(v) : a === "object" ? type === "object" && plain("Object") : a === "instance" ? type === "object" && (b === undefined || plain(b)) : type === "function"
  if (k === "library") return v === at(a)
  if (k === "function" && a !== undefined) return v === at(a)
  return type === k && (a === undefined || String(v) === a || (a.startsWith("@@") && v === Symbol[a.slice(2)]))
}
const same = (v) => { if (v === null || (typeof v !== "object" && typeof v !== "function") || Array.isArray(v) === false && Object.getPrototypeOf(v) === Object.prototype) return true
  const p = Object.getPrototypeOf(v); return Reflect.ownKeys(p).every((m) => m === "constructor" || typeof Object.getOwnPropertyDescriptor(p, m).value !== "function" || v[m] === p[m]) }
const out = []
for (const [i, row] of rows.entries()) {
  if (row.name === undefined) continue
  const { value } = await import("./r" + i + ".ts")
  if (!row.said.split(" | ").some((one) => is(value, one, row.untouched))) out.push(row.name + ": " + row.said + " is not so")
  if (row.untouched && !same(value)) out.push(row.name + ": it has been changed")
}
console.log(JSON.stringify(out))
`

const down: string[] = []
const asked = new Map<string, readonly [isNumber: boolean, isNoFunction: boolean, isPrimitive: boolean]>()
const generated: { readonly said: string; readonly untouched: boolean }[] = []
const ofScript: string[] = []
const root = mkdtempSync(join(tmpdir(), "tsl-shown-"))
const answers = new Map<string, readonly [string, boolean]>()
const ends = new Map<string, readonly string[]>()
const supers = new Map<string, "fresh" | "notShown">()
const names = Object.keys(ROWS)

beforeAll(() => {
  names.forEach((name, i) => {
    const [code, expression] = ROWS[name]!
    writeFileSync(join(root, `r${i}.ts`), `// @ts-nocheck\nimport { evil } from "./evil.ts"\nimport { PACKED } from "./packed.ts"\nconst EVIL: any = evil()\nlet value: any\nconst probe = (x: any): void => { value = x }\n${code}\n${expression === "" ? "" : `probe(${expression})`}\nexport { value }\n`)
  })
  writeFileSync(join(root, "evil.ts"), `export const evil = (): any => ({ v: 1 })\n`)
  // Each call has an `EVIL` of its own, and none is run before the test asks.
  writeFileSync(join(root, "calls.ts"), `// @ts-nocheck\nconst probe = (x: any) => ({ x })\nexport const calls = [\n${CALLS.map((call) => `(EVIL: any, GIVES: any) => probe(${call}),`).join("\n")}\n]\n`)
  writeFileSync(join(root, "script.ts"), `// @ts-nocheck\n${SCRIPT}`)
  writeFileSync(join(root, "packed.ts"), `export const PACKED: any = "a"\n`)
  writeFileSync(join(root, "package.json"), `{"type":"module"}`)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }, include: ["*.ts"] }))
  withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ adapter, program, sourceFiles }) => {
    // `packed.ts` stands for the source of a package.
    const own = sourceFiles.filter(({ fileName }) => !fileName.endsWith("/packed.ts"))
    const values = new ShownValues(adapter, program, own)
    // A checker that gives up says nothing, and is asked again.
    let isDown = true
    const shaky = new ShownValues({ ...adapter, declarationsOf: (...asked) => { if (isDown) throw new CheckerPanicError("down"); return adapter.declarationsOf(...asked) } }, program, own)
    for (const file of sourceFiles) {
      const row = /\/r(\d+)\.ts$/.exec(file.fileName)
      if (row === null) {
        const probed: Node[] = []
        const queue: Node[] = children(file)
        for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
          const { expression, arguments: args } = at as Node & { readonly expression?: Node & { readonly text?: string }; readonly arguments?: readonly Node[] }
          if (at.kind === SyntaxKind.CallExpression && expression!.text === "probe") probed.push(args![0]!)
          else for (const child of children(at)) queue.push(child)
        }
        probed.sort((a, b) => a.pos - b.pos)
        if (file.fileName.endsWith("/calls.ts")) for (const at of probed) generated.push({ said: said(values.shown(at)), untouched: values.isUntouched(at) })
        if (file.fileName.endsWith("/script.ts")) for (const at of probed) ofScript.push(said(values.shown(at)))
        continue
      }
      const queue: Node[] = children(file)
      for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
        const { expression, arguments: args } = at as Node & { readonly expression?: Node & { readonly text?: string }; readonly arguments?: readonly Node[] }
        if (at.kind === SyntaxKind.ClassDeclaration) supers.set(`${names[Number(row[1])]!}: ${(at as Node & { readonly name: { readonly text: string } }).name.text}`, values.superGives(at))
        if (at.kind === SyntaxKind.CallExpression && expression!.text === "probe") {
          const shown = values.shown(args![0]!)
          answers.set(names[Number(row[1])]!, [said(shown), values.isUntouched(args![0]!)])
          asked.set(names[Number(row[1])]!, [values.isNumber(args![0]!), values.isNoFunction(args![0]!), values.isPrimitive(args![0]!)])
          if (names[Number(row[1])] === "a counter") {
            isDown = true
            down.push(said(shaky.shown(args![0]!)))
            isDown = false
            down.push(said(shaky.shown(args![0]!)))
          }
          ends.set(names[Number(row[1])]!, shown.flatMap((value) => (value.k === "notShown" ? [adapter.nodeText(value.at)] : [])))
        }
        for (const child of children(at)) queue.push(child)
      }
    }
  })
})

describe("what the source shows about a value", () => {
  it.each(names)("%s", (name) => {
    const [, , expected, untouched = false] = ROWS[name]!
    expect(answers.get(name)).toEqual([sorted(expected), untouched])
  })

  it.each([
    ["a new object of a class: C", "fresh"],
    ["a new object of a class that extends one: C", "fresh"],
    ["a new object of a class that extends a list: L", "fresh"],
    ["a base whose constructor returns: C", "notShown"],
    ["a base that nobody knows: C", "notShown"],
    ["a class that extends itself: A", "notShown"],
  ])("super() in %s is %s", (of, gives) => {
    expect(supers.get(of)).toBe(gives)
  })

  it.each(Object.keys(ENDS))("says where the way ends: %s", (name) => {
    expect(ends.get(name)).toEqual([ENDS[name]])
  })

  it("says nothing where the checker gives up, and asks it again", () => {
    expect(down).toEqual(["?", sorted("number 0 | number | bigint")])
  })

  it.each([
    ["a counter", true, true, true],
    ["a truth value", true, true, true],
    ["a var", false, true, true],
    ["a variable that is given nothing first", false, true, true],
    ["a list", false, true, false],
    ["a new object of a class", false, true, false],
    ["a function", false, false, false],
    ["a class", false, false, false],
    ["Math", false, false, false],
    ["a function of Math", false, false, false],
    ["the result of a function", false, false, false],
  ])("%s: a number %s, no function %s, a primitive %s", (name, ...expected) => {
    expect(asked.get(name)).toEqual(expected)
  })

  it("is true of the value in Node", () => {
    const rows = names.map((name) => ({ name: NOT_IN_NODE.has(name) ? undefined : name, said: answers.get(name)![0], untouched: answers.get(name)![1] }))
    writeFileSync(join(root, "run.mjs"), `const rows = ${JSON.stringify(rows)}\n${JUDGE}`)
    const { stdout, stderr } = runCommand(process.execPath, ["--no-warnings", join(root, "run.mjs")])
    expect(stderr).toBe("")
    expect(JSON.parse(stdout)).toEqual([])
  })

  it("is true of what every function of the library gives", () => {
    expect(generated.length).toBe(CALLS.length)
    writeFileSync(join(root, "calls.mjs"), `const rows = ${JSON.stringify(generated)}\nconst names = ${JSON.stringify(CALLS)}\nconst { calls } = await import("./calls.ts")
process.on("unhandledRejection", () => {})
${JUDGE.slice(0, JUDGE.indexOf("const out = []"))}
const out = []
let compared = 0
for (const [i, call] of calls.entries()) {
  const evil = { v: 1 }
  let value
  try { value = call(evil, () => evil).x } catch { continue }
  if (!rows[i].said.includes("?")) compared += 1
  if (!rows[i].said.split(" | ").some((one) => is(value, one)) || (rows[i].untouched && !same(value))) out.push(names[i] + ": " + rows[i].said)
}
console.log(JSON.stringify({ out, compared }))`)
    const { stdout, stderr } = runCommand(process.execPath, ["--no-warnings", join(root, "calls.mjs")])
    expect(stderr).toBe("")
    const { out, compared } = JSON.parse(stdout) as { readonly out: readonly string[]; readonly compared: number }
    expect(out).toEqual([])
    // Not empty: so many calls ran and had an answer.
    expect(compared).toBeGreaterThan(3000)
  })

  it("knows which variables of a script another one can assign", () => {
    expect(ofScript).toEqual(["?", "text b", "?", "text d", "?", "?", "text h | nothing", "?"].map(sorted))
  })

  it("has an answer for every form of expression that the compiler knows", () => {
    // Read from the source, so that a case that goes is missed here.
    const source = readFileSync(join(import.meta.dirname, "../src/lower/shown-value.ts"), "utf8")
    const body = source.slice(source.indexOf("  #values(at: Node)"), source.indexOf("  // --- names"))
    const cases = new Set([...body.matchAll(/case SyntaxKind\.(\w+):/g)].map(([, name]) => name))
    const kinds = Object.entries(SyntaxKind).filter(([name, kind]) => typeof kind === "number" && !/^(First|Last|JSDoc)|Type(Literal|Element)$/.test(name)) as [string, SyntaxKind][]
    const forms = kinds.filter(([name]) => /Expression$|Literal$|Element$|Fragment$|Identifier$/.test(name) || ["MetaProperty", "ThisKeyword", "SuperKeyword", "NullKeyword", "TrueKeyword", "FalseKeyword"].includes(name))
    // Parts of an expression, and no value: a type, `<a>` and `</a>`, `{ a }` of a pattern, `;` of a class.
    const parts = ["BindingElement", "SemicolonClassElement", "JsxOpeningElement", "JsxClosingElement", "JsxOpeningFragment", "JsxClosingFragment"]
    expect(forms.filter(([name, kind]) => !cases.has(name) && !NOT_SHOWN_FORMS.has(kind)).map(([name]) => name).filter((name) => !parts.includes(name))).toEqual([])
    expect(forms.length).toBeGreaterThan(35)
  })
})
