import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { SCHEMA_VERSION, toCanonicalJson, withContentHash } from "../src/index.ts"

const span = { file: "src/sample.ts", start: 0, end: 1, line: 1, column: 1 }
const num = { k: "num" }
const bool = { k: "bool" }
const str = { k: "str" }
const lit = (value, type = typeof value === "number" ? num : typeof value === "boolean" ? bool : str) => ({ k: "lit", value, type, span })
const variable = (ref = "l:x", type = num) => ({ k: "var", ref, type, span })
const expr = (k, fields, type = num) => ({ k, ...fields, type, span })

const typeSamples = [
  { k: "num" }, { k: "bigint" }, { k: "str" }, { k: "bool" }, { k: "undef" }, { k: "null" }, { k: "void" },
  { k: "lit", value: "fixed" }, { k: "ref", decl: "t:src/sample.ts#Rec" },
  { k: "array", elem: num, readonly: true }, { k: "tuple", elems: [num, str], readonly: true },
  { k: "option", some: str, none: "both" }, { k: "map", key: str, value: num }, { k: "set", elem: str },
  { k: "fn", params: [num], result: bool, throws: null },
  { k: "lib", model: "pkg:effect/Effect#Effect", args: [num, str] },
  { k: "opaque", origin: { k: "package", pkg: "opaque-pkg", module: "api", export: "Opaque" } },
]

const expressionSamples = [
  lit(1), expr("libConst", { model: "lib:es/Math#PI" }), variable(),
  expr("field", { obj: variable("l:obj", { k: "ref", decl: "t:src/sample.ts#Rec" }), name: "value", optionalChain: false }),
  expr("index", { arr: expr("array", { items: [{ k: "item", value: lit(1) }, { k: "spread", value: expr("array", { items: [] }, { k: "array", elem: num, readonly: true }) }] }, { k: "array", elem: num, readonly: true }), index: lit(0) }),
  expr("call", { callee: "v:src/sample.ts#sample", args: [lit(1)] }),
  expr("libCall", { model: "lib:es/Math#floor", receiver: null, args: [lit(1)], form: "Math.floor" }),
  expr("extCall", { ext: "x:external", args: [] }),
  expr("extCall", { ext: "x:es/ReadonlyArray#prototype.find", receiver: variable(), args: [variable("l:f")] }),
  expr("num", { op: "add", args: [lit(1), lit(2)] }), expr("strConcat", { parts: [lit("a"), lit("b")] }, str),
  expr("eq", { strict: true, negate: false, l: lit("a"), r: lit("b") }, bool),
  expr("logic", { op: "and", l: lit(true), r: lit(false) }, bool), expr("not", { arg: lit(true) }, bool),
  expr("cond", { test: lit(true), then: lit(1), else: lit(0) }),
  expr("object", { decl: "t:src/sample.ts#Rec", fields: [{ name: "value", value: lit(1) }] }, { k: "ref", decl: "t:src/sample.ts#Rec" }),
  expr("spreadUpdate", { base: variable("l:obj", { k: "ref", decl: "t:src/sample.ts#Rec" }), fields: [{ name: "value", value: lit(2) }] }, { k: "ref", decl: "t:src/sample.ts#Rec" }),
  expr("array", { items: [{ k: "item", value: lit(1) }, { k: "spread", value: expr("array", { items: [] }, { k: "array", elem: num, readonly: true }) }] }, { k: "array", elem: num, readonly: true }),
  expr("lambda", { params: [{ id: "l:p", name: "p", type: num }], body: variable("l:p"), captures: ["l:x"] }, { k: "fn", params: [num], result: num, throws: null }),
  expr("typeTest", { op: "typeof", arg: variable(), value: "number" }, bool),
  expr("assumeCast", { arg: variable(), to: num, assumption: "a:cast" }),
  expr("yieldStar", { arg: variable() }),
  // Appended last: the forOf sample above indexes this list by position.
  expr("spreadMerge", {
    sources: [
      { k: "props", fields: [{ name: "value", value: lit(1) }] },
      { k: "spread", value: variable("l:obj", { k: "ref", decl: "t:src/sample.ts#Rec" }) },
      { k: "when", test: lit(true), then: [{ k: "props", fields: [{ name: "value", value: lit(2) }] }], else: [] },
    ],
  }, { k: "ref", decl: "t:src/sample.ts#Rec" }),
  // tsir/0.13 (T-P6-20): a relational comparison on operands that are not both numbers.
  expr("rel", { op: "lt", l: lit("a"), r: lit("b") }, bool),
]

const body = [
  { k: "let", id: "l:x", name: "x", type: num, mutable: true, init: lit(1) },
  { k: "assign", target: { k: "local", local: "l:x" }, value: lit(2) },
  { k: "assign", target: { k: "field", base: { k: "local", local: "l:obj" }, name: "value" }, value: lit(2) },
  { k: "assign", target: { k: "index", base: { k: "local", local: "l:arr" }, index: lit(0) }, value: lit(2) },
  ...expressionSamples.map((sample) => ({ k: "expr", expr: sample })),
  // `l:x#2`: a later binding of `x` (tsir/0.2, one id per binding, CCR-EL-163).
  { k: "if", cond: lit(true), then: [{ k: "let", id: "l:x#2", name: "x", type: num, mutable: false, init: variable("l:x") }, { k: "continue", label: null }], else: [{ k: "break", label: "outer" }] },
  { k: "switch", scrutinee: variable(), cases: [{ match: { k: "literal", values: [0, 1] }, body: [{ k: "break", label: null }], fallsThrough: false }], default: [] },
  { k: "forOf", binding: "l:item", iterable: expressionSamples[16], body: [], label: null },
  { k: "loop", kind: "while", init: [], cond: lit(false), update: [], body: [], label: "outer" },
  { k: "loop", kind: "doWhile", init: [], cond: lit(false), update: [], body: [], label: null },
  { k: "loop", kind: "for", init: [], cond: null, update: [], body: [], label: null },
  { k: "throw", value: lit("error") },
  { k: "try", body: [], catchBinding: "l:error", handler: [], finalizer: [] },
  { k: "genBlock", lib: "pkg:effect/Effect#gen", body: [{ k: "return", value: lit(1) }] },
  { k: "return", value: lit(1) },
]

const assumptions = ["cast", "nonNull", "any", "tsIgnore", "external", "numberInput", "realm", "compilerOption", "exact"].map((k) => ({ id: `a:${k}`, k, span, note: `${k} sample` }))
const aliases = typeSamples.map((target, index) => ({ k: "alias", id: `t:src/sample.ts#T${index}`, name: `T${index}`, target }))
const unhashed = {
  schemaVersion: SCHEMA_VERSION,
  project: { tsconfig: "tsconfig.json", compilerOptions: { strict: true, target: "ESNext" }, typescriptVersion: "7.0.2" },
  dependencies: { effect: "4.0.0-rc.117" },
  modules: [{
    path: "src/sample.ts",
    types: [
      // tsir/0.10 (T-P0-27): a type declaration may carry its span (here Rec and Choice; Alt carries none).
      { k: "record", id: "t:src/sample.ts#Rec", name: "Rec", fields: [{ name: "value", type: num, optional: false }], exact: true, span },
      { k: "record", id: "t:src/sample.ts#Alt", name: "Alt", fields: [{ name: "tag", type: str, optional: false }], exact: true },
      { k: "union", id: "t:src/sample.ts#Choice", name: "Choice", tagField: "tag", variants: [{ tag: "alt", record: "t:src/sample.ts#Alt" }], span },
      { k: "enum", id: "t:src/sample.ts#Color", name: "Color", members: ["red", "blue"] },
      { k: "typeofUnion", id: "t:src/sample.ts#ColorOrNumber", name: "ColorOrNumber", members: [{ k: "ref", decl: "t:src/sample.ts#Color" }, num] },
      // tsir/0.8 (T-P6-14): a union discriminated by a boolean literal property.
      { k: "record", id: "t:src/sample.ts#Done", name: "Done", fields: [{ name: "value", type: num, optional: false }], exact: true },
      { k: "union", id: "t:src/sample.ts#Outcome", name: "Outcome", tagField: "ok", variants: [{ tag: true, record: "t:src/sample.ts#Done" }, { tag: false, record: "t:src/sample.ts#Alt" }] },
      ...aliases,
    ],
    functions: [{
      id: "v:src/sample.ts#sample", name: "sample", exported: true, typeParams: [],
      params: [{ id: "l:input", name: "input", type: num }], result: num, throws: str,
      effects: { throws: true, mutatesParams: ["l:input"], mutatesCaptures: false, async: false, libEffects: ["pkg:effect/Effect#gen"] },
      ownership: { ownedLocals: ["l:x"], borrowedLocals: ["l:input"], escapingLocals: [] }, body, span,
      specs: { requires: [lit(true)], ensures: [lit(true)] }, hoisted: true,
    }, {
      // tsir/0.11 (T-P4-17): a monomorphized instance links to its generic.
      id: "v:src/sample.ts#pick__num", name: "pick__num", exported: true, typeParams: [],
      params: [{ id: "l:value", name: "value", type: num }], result: num, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
      ownership: null, body: [{ k: "return", value: variable("l:value") }], span, specs: null, instanceOf: { name: "pick" },
    }],
    constants: [{ id: "v:src/sample.ts#answer", name: "answer", exported: true, type: num, value: lit(42), span }],
    externals: [
      { id: "x:local", origin: { k: "local", module: "src/other.ts", name: "localFn" }, params: [], result: num, throws: null },
      { id: "x:package", origin: { k: "package", pkg: "pkg", module: "api", export: "fn" }, params: [], result: num, throws: null },
      // tsir/0.9 (T-P3-17): a contracted external, which may write its receiver and its first argument and retain its second.
      { id: "x:contracted", origin: { k: "package", pkg: "pkg", module: "api", export: "contracted" }, params: [num, num], result: num, throws: null, contract: { modifies: ["receiver", 0], captures: [1] } },
      { id: "x:external", origin: { k: "lib", name: "Date" }, params: [], result: num, throws: null },
    ],
    assumptions,
  }],
  diagnostics: [{ code: "TSL-E200", category: "advisory", message: "sample diagnostic", span, hint: "sample hint" }],
}

writeFileSync(fileURLToPath(new URL("sample.tsir.json", import.meta.url)), toCanonicalJson(withContentHash(unhashed)), "utf8")
