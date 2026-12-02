import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const codec = valueCodec(typeTable([]))

/** T-OUT-11 (C10.8, D-05): a record shape is a plain `structure`, so a function-typed field is `_ → JsResult TslValue _`.
 * A function that reads such a field (and applies it, passes it on or returns it) therefore has the error type
 * `TslValue`, as does every caller of it; a function that reads no function-typed field stays generic in `ε`. Every
 * probe is extracted by the front end, translated, and run in the real Lean compiler against a fresh Node run. */

const DIR = "packages/translate/test/fixtures/record-fn-field-error-type"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function term(v: unknown): string {
  if (v === undefined || v === null) return "none"
  if (typeof v === "number") return num(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const ROWS: readonly Row[] = [
  // applied through a local, directly typed, nested, in a closure, in a loop
  ...[3, 0, -4].map((n) => ({ fn: "localDbl", args: [n] })),
  ...[3, 0].map((n) => ({ fn: "typedLocalInc", args: [n] })),
  ...[3, 0].map((n) => ({ fn: "nestedDbl", args: [n] })),
  ...[3, -2].map((n) => ({ fn: "closureDbl", args: [n] })),
  ...[0, 4].map((n) => ({ fn: "loopInc", args: [n] })),
  // narrowed from an optional field, present and absent
  ...[3, 0].flatMap((n) => [{ fn: "optionalPresent", args: [n] }, { fn: "optionalAbsent", args: [n] }, { fn: "earlyPresent", args: [n] }, { fn: "earlyAbsent", args: [n] }]),
  // passed to a library callback
  ...[3, 0].map((n) => ({ fn: "lambdaMapDbl", args: [n] })),
  // returned, then applied
  ...[3, 0].map((n) => ({ fn: "returnedApplied", args: [n] })),
  ...[3, 0].map((n) => ({ fn: "returnedLocalApplied", args: [n] })),
  // a reader that throws itself, and a field value that throws (Node's thrown value is compared)
  ...[3, 0].map((n) => ({ fn: "throwingOk", args: [n] })),
  { fn: "throwingThrows", args: [3] },
  { fn: "fieldThrows", args: [5] },
  { fn: "fieldThrows", args: [-5] },
  // an array and a tuple of functions held by a record
  ...[3, 0].flatMap((n) => [{ fn: "manyFirstApplied", args: [n] }, { fn: "manyEmpty", args: [n] }, { fn: "manyLoopApplied", args: [n] }, { fn: "pairFirstApplied", args: [n] }]),
  // the other direction: a function typed under the function's own error type is written into a field, then read back
  ...[3, 0, -1].flatMap((n) => [{ fn: "storedParam", args: [n] }, { fn: "storedParamLambda", args: [n] }, { fn: "storedTypedLocal", args: [n] }, { fn: "storedInferredLocal", args: [n] }, { fn: "storedUpdate", args: [n] }, { fn: "storedViaCaller", args: [n] }, { fn: "storedLambda", args: [n] }, { fn: "storedModuleFn", args: [n] }, { fn: "storedIntoArray", args: [n] }]),
  ...[3, -3].map((n) => ({ fn: "storedTernary", args: [n] })),
  // module constants: one that reads a field, one chained on it, a function-typed one under it, a maker
  ...[3, 0].flatMap((n) => [{ fn: "viaFromField", args: [n] }, { fn: "viaChained", args: [n] }, { fn: "viaFields", args: [n] }, { fn: "viaMake", args: [n] }, { fn: "viaPlain", args: [n] }]),
  // a field that reaches a function through an alias; a number built by a local function; a caller of a thrower
  ...[3, 0].flatMap((n) => [{ fn: "aliasedApplied", args: [n] }, { fn: "buildsFromCallApplied", args: [n] }]),
  { fn: "callsThrowerApplied", args: [2] },
  { fn: "callsThrowerApplied", args: [-2] },
  // a DECLARED thrown type: the reader and the writer are TslValue too, and Node's thrown record is compared
  ...[3, -2].flatMap((n) => [{ fn: "typedReadApplied", args: [n] }, { fn: "typedStoreApplied", args: [n] }, { fn: "typedCaught", args: [n] }]),
  // the closure of the program: a caller of a caller of a reader
  ...[3, 0].map((n) => ({ fn: "callerOfReader", args: [n] })),
  // the controls: generic functions, with and without a record in sight
  { fn: "otherRead", args: [3] },
  { fn: "plain", args: [3] },
  { fn: "builtApplied", args: [3] },
]

const GENERIC = ["dbl", "inc", "noRecord", "readsOther", "buildsOnly", "builtApplied", "plain", "otherRead", "storeLambda", "storeModuleFn", "storeIntoArray", "storedIntoArray", "viaPlain", "PLAIN", "HOLDER", "buildsFromCall", "buildsFromCallApplied"]
const FIXED = ["viaLocal", "viaTypedLocal", "viaOptional", "viaOptionalEarly", "viaLambdaMap", "returned", "returnedLocal", "viaNested", "viaClosure", "viaLoop", "viaThrowing", "viaThrowingField", "callsReader", "callsReaderTwice", "callerOfReader", "localDbl", "typedLocalInc", "optionalPresent", "optionalAbsent", "earlyPresent", "earlyAbsent", "lambdaMapDbl", "returnedApplied", "returnedLocalApplied", "nestedDbl", "closureDbl", "loopInc", "throwingOk", "throwingThrows", "fieldThrows", "manyFirst", "manyLoop", "pairFirst", "manyFirstApplied", "manyEmpty", "manyLoopApplied", "pairFirstApplied", "storeParam", "storeParamLambda", "storeTypedLocal", "storeInferredLocal", "storeTernary", "storeUpdate", "callsStore", "storedParam", "storedParamLambda", "storedTypedLocal", "storedInferredLocal", "storedTernary", "storedUpdate", "storedViaCaller", "storedLambda", "storedModuleFn", "viaFromField", "viaChained", "viaFields", "viaMake", "viaAliased", "viaMapField", "aliasedApplied", "callsThrower", "callsThrowerApplied", "typedRead", "typedStore", "typedReadApplied", "typedStoreApplied", "typedCaught", "FROM_FIELD", "CHAINED", "FIELDS", "MAKE"]

function run(f: Fn, args: readonly unknown[]): { readonly threw: true; readonly value: unknown } | { readonly value: unknown } {
  try {
    return { value: f(...args) }
  } catch (error) {
    return { threw: true, value: error }
  }
}

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => `(${term(a)})`).join(" ")})`
  const outcome = run(f, row.args)
  const shown = JSON.stringify(row.args)
  if ("threw" in outcome) {
    const json = JSON.stringify(toJson(codec.encodeUntyped(outcome.value)))
    return `-- ${row.fn}(${shown}) — Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`
  }
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(outcome.value)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(outcome.value)}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

const id = (name: string): string => `v:${REL}#${name}`
const errorTypeOf = (translation: ReturnType<typeof translate>, name: string): string | undefined => (translation.declarations.get(id(name)) as { errorType?: string } | undefined)?.errorType

/** The signature line of `def <name> ` in the emitted module. */
function signatureOf(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  expect(start, `def ${name}`).toBeGreaterThanOrEqual(0)
  return emitted.slice(start, emitted.indexOf(" :=\n", start))
}

describe("a function that reads a function value out of a record field has the error type TslValue (T-OUT-11)", () => {
  it("every function of the fixture is extracted and emitted; the readers and their callers are TslValue, the rest stay generic", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    // R-External (T-P3-10): `xs.map(o.g)` hands the field's function value, whose body is not in the program, the array `xs`
    // (`map` passes its receiver to the callback), so `viaMap` is refused TSL-E309 and its caller `mapDbl` TSL-E217.
    const refusedByExtraction = new Map([[id("viaMap"), ["TSL-E309"]], [id("mapDbl"), ["TSL-E217"]]])
    for (const [decl, codes] of refusedByExtraction) expect(outcomes.find((o) => o.decl === decl)).toMatchObject({ status: "refused", codes })
    for (const o of outcomes.filter((x) => x.decl.startsWith("v:") && x.decl.startsWith(`v:${REL}#`) && !refusedByExtraction.has(x.decl))) {
      expect({ decl: o.decl, extraction: o.status }).toEqual({ decl: o.decl, extraction: "extracted" })
      expect({ decl: o.decl, translation: translation.declarations.get(o.decl)?.status }).toEqual({ decl: o.decl, translation: "emitted" })
    }
    // A lambda-valued `const` is a function in the TSIR (`MAKE`, `PLAIN`); `HOLDER`, `FROM_FIELD`, `CHAINED` and `FIELDS` are constants.
    const isConstant = (name: string): boolean => ["HOLDER", "FROM_FIELD", "CHAINED", "FIELDS"].includes(name)
    for (const name of FIXED.filter((n) => !isConstant(n))) expect({ name, errorType: errorTypeOf(translation, name) }).toEqual({ name, errorType: "opaque" })
    for (const name of GENERIC.filter((n) => !isConstant(n))) expect({ name, errorType: errorTypeOf(translation, name) }).toEqual({ name, errorType: "generic" })
    // The index says the same, and `throws` stays the thrown-value closure (a reader that never throws is not a thrower).
    const index = indexProgram([mod])
    for (const name of FIXED) expect({ name, fixed: index.fixedError(id(name)) }).toEqual({ name, fixed: true })
    for (const name of GENERIC) expect({ name, fixed: index.fixedError(id(name)) }).toEqual({ name, fixed: false })
    // The oracle reports the emitter's error type (a DRT run of a reader meets a `TslValue` outcome, never `ε := Empty`).
    const oracle = new Map(translation.oracle.map((e) => [e.key, e]))
    for (const name of FIXED.filter((n) => !isConstant(n))) expect({ name, throws: oracle.get(id(name))?.throws }).toEqual({ name, throws: "opaque" })
    for (const name of GENERIC.filter((n) => !isConstant(n))) expect({ name, throws: oracle.get(id(name))?.throws }).toEqual({ name, throws: null })
    // A function that throws a DECLARED record and meets no function field keeps that type; one that meets a field does not.
    expect(errorTypeOf(translation, "typedPlain")).toBeTypeOf("object")
    expect(index.fixedError(id("typedPlain"))).toBe(true)
    expect(index.meetsFunctionField(id("typedPlain"))).toBe(false)
    expect(index.meetsFunctionField(id("typedRead"))).toBe(true)
    expect(index.meetsFunctionField(id("typedReadApplied"))).toBe(true)
    expect(index.meetsFunctionField(id("viaThrowing"))).toBe(true)
    expect(index.meetsFunctionField(id("callsThrower"))).toBe(false)
    expect(index.throws(id("viaLocal"))).toBe(false)
    expect(index.throws(id("viaThrowing"))).toBe(true)
  })

  it("the control rows keep their text: a function that reads no function-typed field is still `{ε : Type}`, a reader is not", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    for (const name of ["noRecord", "readsOther", "buildsOnly", "builtApplied", "dbl", "inc"]) expect(signatureOf(emitted, name), name).toMatch(/^def \w+ \{ε : Type\} /)
    for (const name of ["viaLocal", "viaLambdaMap", "returned", "callsReader"]) {
      const signature = signatureOf(emitted, name)
      expect(signature, name).not.toContain("{ε : Type}")
      expect(signature, name).toMatch(/TsLean\.JsResult TsLean\.TslValue /)
    }
    // A constant of a function type is typed under `TslValue` when it meets a field, else under its auto-bound `ε`.
    for (const name of ["FROM_FIELD", "CHAINED", "FIELDS"]) expect(emitted, name).toMatch(new RegExp(String.raw`def ${name} : (?:(?! := ).)*TsLean\.TslValue(?:(?! := ).)* :=`))
    expect(signatureOf(emitted, "PLAIN")).toMatch(/^def PLAIN \{ε : Type\} /)
    expect(signatureOf(emitted, "MAKE")).not.toContain("{ε : Type}")
    // The shape keeps its function-typed field at `TslValue`: it cannot carry `ε`.
    const shapes = HEADER([mod])
    expect(shapes).toContain("g : (TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLean.JsNum)")
  })

  it("every form elaborates in the real Lean compiler and agrees with Node", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => errorTypeOf(translation, f.name) === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    // The rows cover every entry point of the fixture (each function that takes numbers only).
    const covered = new Set(ROWS.map((r) => r.fn))
    const helpers = new Set(["thrower", "dbl", "inc", "noRecord", "buildsOnly", "storeLambda", "storeModuleFn", "storeTypedLocal", "storeInferredLocal", "PLAIN", "buildsFromCall", "callsThrower", "typedPlain"])
    for (const f of mod.functions) if (f.params.every((p) => p.type.k === "num")) expect(covered.has(f.name) || helpers.has(f.name), f.name).toBe(true)
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (localDbl (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 7) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expect(result.status).not.toBe(0)
  })

  it("the index decides it on hand-built TSIR: through an alias (and a cyclic one), not through a record or a plain alias", () => {
    const P = "p.ts"
    const SPAN = { file: P, start: 0, end: 0, line: 1, column: 1 }
    const FN: TsirType = { k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null }
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${P}#${name}` }) as TsirType
    const types = [
      { k: "alias", id: `t:${P}#Callbacks`, name: "Callbacks", target: { k: "array", elem: FN, readonly: true } },
      { k: "alias", id: `t:${P}#Nested`, name: "Nested", target: ref("Callbacks") },
      { k: "alias", id: `t:${P}#Cycle`, name: "Cycle", target: ref("Cycle") },
      { k: "alias", id: `t:${P}#Count`, name: "Count", target: { k: "num" } },
      { k: "record", id: `t:${P}#Holder`, name: "Holder", fields: [{ name: "g", type: FN, optional: false }], exact: true },
    ] as unknown as TsirTypeDecl[]
    const read = (name: string, fieldType: TsirType): TsirModule["functions"][number] => {
      const field = { k: "field", obj: { k: "var", ref: "l:o", type: ref("Holder"), span: SPAN }, name: "x", optionalChain: false, type: fieldType, span: SPAN } as unknown as TsirExpr
      return {
        id: `v:${P}#${name}`, name, exported: true, typeParams: [], params: [{ id: "l:o", name: "o", type: ref("Holder") }], result: { k: "num" }, throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [{ k: "let", id: "l:v", name: "v", mutable: false, init: field, type: fieldType, span: SPAN }, { k: "return", value: { k: "lit", value: 0, type: { k: "num" }, span: SPAN } }], span: SPAN, specs: null,
      } as unknown as TsirModule["functions"][number]
    }
    const functions = [
      read("fnField", FN), read("arrayField", { k: "array", elem: FN, readonly: false }), read("aliasField", ref("Callbacks")), read("aliasOfAliasField", ref("Nested")),
      read("optionField", { k: "option", some: FN, none: "undefined" } as unknown as TsirType), read("tupleField", { k: "tuple", elems: [{ k: "num" }, FN], readonly: true }),
      read("mapField", { k: "map", key: { k: "str" }, value: FN } as unknown as TsirType),
      read("cycleField", ref("Cycle")), read("countField", ref("Count")), read("recordField", ref("Holder")), read("numField", { k: "num" }),
    ]
    const index = indexProgram([{ path: P, types, functions, constants: [], externals: [], assumptions: [] } as unknown as TsirModule])
    const fixed = Object.fromEntries(functions.map((f) => [f.name, index.fixedError(f.id as string)]))
    expect(fixed).toEqual({
      fnField: true, arrayField: true, aliasField: true, aliasOfAliasField: true, optionField: true, tupleField: true, mapField: true,
      cycleField: false, countField: false, recordField: false, numField: false,
    })
  })

  it.each(["viaLocal", "storeParam"])("control: without the change `%s` would be generic in ε, and Lean rejects the module (Type mismatch)", { timeout: 900000 }, async (name) => {
    const { mod } = await extracted()
    const text = program(mod, [])
    // The pre-change emission of the one definition: generic in `ε` (its signature only; the body is untouched).
    const start = text.indexOf(`def ${name} `)
    const end = text.indexOf(" :=\n", start)
    const generic = `${text.slice(0, start)}def ${name} {ε : Type} ${text.slice(start + `def ${name} `.length, end).replaceAll("TsLean.TslValue", "ε")}${text.slice(end)}`
    expect(generic).not.toBe(text)
    const result = await lean(generic)
    expect(result.status).not.toBe(0)
    expect(result.output).toContain("Type mismatch")
  })
})
