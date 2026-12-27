import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const codec = valueCodec(typeTable([]))

/** T-FLOW-17 (C01.13, D-02): a call whose callee has an `Option` type (an optional function parameter, a local read
 * from an index, `Map#get`, `find` or a property, a `for…of` binding, a module constant) is applied to the callee
 * unwrapped by the narrowing unwrap `getDM (failModel unsupported)`, and `g?.(x)` is `g === undefined ? undefined :
 * g(x)`, so its arguments are evaluated only when `g` is present. Every probe is extracted by the front end,
 * translated, and run in the real Lean compiler against a fresh Node run of the same TypeScript.
 *
 * The documented divergence class is "narrowing violated": a callee the checker narrowed to a function but that is
 * `undefined` (a user type guard that lies) throws a `TypeError` in Node; Lean fails as a model failure (never a
 * default, never a skipped call). The rows that say `lean: "error"` record Node's outcome beside it. */

const DIR = "packages/translate/test/fixtures/callee-option-unwrap"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function term(v: unknown): string {
  if (v === undefined || v === null) return "none"
  if (typeof v === "number") return num(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (typeof v === "object") return `{ ${Object.entries(v as object).map(([k, f]) => `${k} := ${term(f)}`).join(", ")} }`
  throw new Error(`no Lean term for ${String(v)}`)
}

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"error"`: Lean must NOT produce `.ok` (the narrowing was violated: a model failure). Node's outcome is recorded. */
  readonly lean?: "error"
}

/** The 7 forms of the T-FLOW-15 sweep, then the other spellings; each with the callee present and absent. */
const FORMS = ["index", "map", "find", "property", "param", "forOf", "constant"] as const
const ROWS: readonly Row[] = [
  // (1) index read
  ...[3, 0, -4, 7].flatMap((n) => [{ fn: "indexPresent", args: [n] }, { fn: "indexAbsent", args: [n] }]),
  // (2) Map#get
  ...[3, 0, -1].flatMap((n) => [{ fn: "mapPresent", args: [n] }, { fn: "mapAbsent", args: [n] }]),
  // (3) find
  ...[3, 10].flatMap((n) => [{ fn: "findPresent", args: [n] }, { fn: "findAbsent", args: [n] }]),
  // (4) property
  ...[3, 0].flatMap((n) => [{ fn: "propertyPresent", args: [n] }, { fn: "propertyAbsent", args: [n] }]),
  // (5) optional parameter
  ...[3, 0, 9].flatMap((n) => [{ fn: "paramPresent", args: [n] }, { fn: "paramAbsent", args: [n] }]),
  // (6) for-of binding
  ...[3, 0].flatMap((n) => [{ fn: "forOfMixed", args: [n] }, { fn: "forOfNone", args: [n] }]),
  // (7) module constant
  ...[3, 0].flatMap((n) => [{ fn: "viaConstant", args: [n] }, { fn: "viaAbsentConstant", args: [n] }, { fn: "constantPassed", args: [n] }, { fn: "absentPassed", args: [n] }]),
  // other spellings
  ...[3, 0].flatMap((n) => [{ fn: "nullPresent", args: [n] }, { fn: "nullAbsent", args: [n] }, { fn: "aliasPresent", args: [n] }, { fn: "aliasAbsent", args: [n] }]),
  // narrowing shapes
  ...[3, 0].flatMap((n) => [{ fn: "earlyPresent", args: [n] }, { fn: "earlyAbsent", args: [n] }, { fn: "nePresent", args: [n] }, { fn: "neAbsent", args: [n] }, { fn: "truthyPresent", args: [n] }, { fn: "truthyAbsent", args: [n] }]),
  // `g && g(n)`: the absent callee is the value (T-P6-334)
  ...[3, 0].flatMap((n) => [{ fn: "andPresent", args: [n] }, { fn: "andAbsent", args: [n] }, { fn: "andNull", args: [n] }]),
  // ... which nil it is, asked with `=== null` and `=== undefined`
  ...[3, 0].flatMap((n) => ["andNullAsked", "andUndefinedAsked", "andPresentAsked", "andBothNull", "andBothUndefined"].map((fn) => ({ fn, args: [n] }))),
  // a local initialised by a conditional, a lambda parameter, a callee passed on
  ...[3, -3].map((n) => ({ fn: "localCond", args: [n] })),
  { fn: "lambdaParam", args: [3] },
  { fn: "passOnPresent", args: [3] },
  { fn: "passOnAbsent", args: [3] },
  { fn: "stmtOptPresent", args: [3] },
  { fn: "stmtOptAbsent", args: [3] },
  // a record argument that needs widening
  { fn: "recPresent", args: [4, 9] },
  { fn: "recAbsent", args: [4, 9] },
  // nested and repeated optional callees
  { fn: "nestedBoth", args: [3] },
  { fn: "nestedOne", args: [3] },
  { fn: "twicePresent", args: [3] },
  { fn: "twiceAbsent", args: [3] },
  // closure, loop, try
  { fn: "closurePresent", args: [3] },
  { fn: "closureAbsent", args: [3] },
  { fn: "loopPresent", args: [4] },
  { fn: "loopAbsent", args: [4] },
  { fn: "tryPresent", args: [3] },
  { fn: "tryPresent", args: [-3] },
  { fn: "tryAbsent", args: [-3] },
  // a callee that throws (Node's thrown value is compared)
  { fn: "throwPresent", args: [5] },
  { fn: "throwPresent", args: [-5] },
  { fn: "throwAbsent", args: [-5] },
  // a generic callee
  { fn: "genericPresent", args: [4] },
  { fn: "genericAbsent", args: [4] },
  // g?.(x)
  ...[3, 0, -2].flatMap((n) => [{ fn: "optPresent", args: [n] }, { fn: "optAbsent", args: [n] }, { fn: "defaultPresent", args: [n] }, { fn: "defaultAbsent", args: [n] }]),
  ...[3, 0].flatMap((n) => [{ fn: "narrowedPresent", args: [n] }, { fn: "narrowedAbsent", args: [n] }, { fn: "optNullPresent", args: [n] }, { fn: "optNullAbsent", args: [n] }]),
  { fn: "optNarrowedPresent", args: [5] },
  { fn: "optLocalPresent", args: [5] },
  { fn: "optOptSome", args: [5] },
  { fn: "optOptNone", args: [5] },
  { fn: "optOptAbsent", args: [5] },
  // the arguments of `g?.(x)` are not evaluated when `g` is absent: `thrower(n)` throws for a negative `n`
  { fn: "optArgThrowsAbsent", args: [-1] },
  { fn: "optArgThrowsAbsent", args: [1] },
  { fn: "optArgThrowsPresent", args: [-1] },
  { fn: "optArgThrowsPresent", args: [4] },
  // ... and, when present, evaluated left to right (the first throw wins)
  { fn: "twoArgsPresent", args: [5, 2] },
  { fn: "twoArgsPresent", args: [-5, -2] },
  { fn: "twoArgsPresent", args: [5, -2] },
  { fn: "twoArgsPresent", args: [-5, 2] },
  { fn: "twoArgsAbsent", args: [-5, -2] },
  { fn: "optClosurePresent", args: [3] },
  { fn: "optClosureAbsent", args: [3] },
  { fn: "optLoopPresent", args: [4] },
  { fn: "optLoopAbsent", args: [4] },
  { fn: "optRecPresent", args: [4, 9] },
  { fn: "optRecAbsent", args: [4, 9] },
  // a callback that returns `void`: called when present (its throw is Node's), not called when absent
  { fn: "voidArgPresent", args: [0] },
  { fn: "voidArgPresent", args: [5] },
  { fn: "voidArgAbsent", args: [5] },
  { fn: "voidNonePresent", args: [1] },
  { fn: "voidNoneAbsent", args: [1] },
  { fn: "voidKeptPresent", args: [1] },
  { fn: "voidKeptAbsent", args: [1] },
  // the model failure: a lying type guard narrows what is not there
  { fn: "holePresent", args: [4] },
  { fn: "holeAbsent", args: [4], lean: "error" },
]

/** The entry points whose Lean result is `Option JsNum`. */
const OPTIONAL_RESULT = new Set(["optPresent", "optAbsent", "optNullPresent", "optNullAbsent", "optOptSome", "optOptNone", "optOptAbsent", "optLocalPresent", "andPresent", "andAbsent"])
/** Those whose absent value is `null`, by their type. */
const NULL_RESULT = new Set(["andNull"])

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
  if (row.lean === "error") {
    // The narrowing is violated: Node throws a TypeError (the callee is not a function), Lean fails as a model failure.
    expect("threw" in outcome && outcome.value instanceof TypeError, `${row.fn}(${shown})`).toBe(true)
    return `-- ${row.fn}(${shown}) — Node: TypeError (the narrowing is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  }
  if ("threw" in outcome) {
    // The DRT captures a thrown value with `encodeUntyped`.
    const json = JSON.stringify(toJson(codec.encodeUntyped(outcome.value)))
    return `-- ${row.fn}(${shown}) — Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`
  }
  const v = outcome.value
  const expected = OPTIONAL_RESULT.has(row.fn) && v === undefined || NULL_RESULT.has(row.fn) && v === null ? "none" : OPTIONAL_RESULT.has(row.fn) || NULL_RESULT.has(row.fn) ? `(some ${term(v)})` : term(v)
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(v) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly refused: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, refused: program.modules.find((m) => m.path === REFUSED) as TsirModule, outcomes }
}

/** The Lean text of the module: the header, the emitted module (it calls no external: `Map#get` is a library row since
 * T-P2-138), and the guards. */
function program(mod: TsirModule, guards: readonly string[]): string {
  expect(collectExternalSignatures([mod])).toEqual([])
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

const id = (path: string, name: string): string => `v:${path}#${name}`

/** The body of `def <name> ` in the emitted module (to the next `def`). */
function bodyOf(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  expect(start, `def ${name}`).toBeGreaterThanOrEqual(0)
  const next = emitted.indexOf("\ndef ", start + 1)
  return emitted.slice(start, next === -1 ? undefined : next)
}

const GET_DM = String.raw`\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)`

describe("a call whose callee has an Option type unwraps it with the narrowing unwrap (T-FLOW-17)", () => {
  it("every entry point of the fixture is extracted and emitted, and the shapes that are not callees by name stay refused", async () => {
    const { outcomes, mod } = await extracted()
    const translation = translate([mod])
    // `Fn | null | undefined` is the option of both nils (T-P6-56): `viaBoth` tests both nils and calls; `g?.(n)` of it has no
    // call emission (TSL-E214).
    const refusedByExtraction = new Map([["optBoth", "TSL-E214"]])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) {
      const name = o.decl.split("#")[1]!
      if (o.status === "typeOnly") continue
      if (refusedByExtraction.has(name)) {
        expect({ name, status: o.status, code: (o.codes ?? [])[0] }).toEqual({ name, status: "refused", code: refusedByExtraction.get(name) })
        continue
      }
      expect({ name, extraction: o.status }).toEqual({ name, extraction: "extracted" })
      const t = translation.declarations.get(o.decl)
      expect({ name, translation: t?.status }).toEqual({ name, translation: "emitted" })
    }
    // A callee that is not a name is refused at the front, never an ill-typed call: a function-typed field (`o.g(n)`,
    // `o.g?.(n)`, `o.a?.b?.(n)`) is TSL-E214 (T-CHK-42), a call result (`m.get(k)?.(n)`) TSL-E213.
    // A record handed to an optional callee (a function value whose body is not in the program) is R-External's (T-P3-10).
    for (const [name, code] of [["memberCall", "TSL-E214"], ["memberOptCall", "TSL-E214"], ["chainOptCall", "TSL-E214"], ["mapGetCall", "TSL-E213"], ["viaRecordShared", "TSL-E309"], ["optRecordShared", "TSL-E309"]] as const) {
      const o = outcomes.find((x) => x.decl === id(REFUSED, name))
      expect({ name, status: o?.status, code: (o?.codes ?? [])[0] }).toEqual({ name, status: "refused", code })
    }
  })

  it("every form agrees with Node in the real Lean compiler, present and absent, and the violated narrowing is a model failure", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    // The rows cover every entry point of the fixture that takes numbers and is neither a callee nor a helper.
    const covered = new Set(ROWS.map((r) => r.fn))
    for (const form of FORMS) expect([...covered].some((n) => n.toLowerCase().startsWith(form === "forOf" ? "forof" : form === "constant" ? "viaconstant" : form)), form).toBe(true)
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the callee is unwrapped with `getDM` (a model failure on `none`) before the application, in every form", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const unwrapThenApply = (name: string): RegExp => new RegExp(String.raw`let ${name}_some_\d+ ← ${name}${GET_DM}\n\s+let ${name}_\d+ ← ${name}_some_\d+ `)
    // (1) index, (2) Map#get, (3) find, (4) property, (5) parameter, (7) constant: the local keeps its Option; the application takes the unwrapped value.
    for (const name of ["viaIndex", "viaMapGet", "viaFind", "viaProperty", "viaParameter"]) {
      expect(bodyOf(emitted, name), name).toMatch(unwrapThenApply("g"))
    }
    expect(bodyOf(emitted, "viaForOf")).toMatch(unwrapThenApply("g"))
    // A module constant of a function type carries its declared type (its `ε` is an auto-bound implicit of the definition).
    expect(bodyOf(emitted, "viaConstant")).toMatch(new RegExp(String.raw`let CONSTANT_some_\d+ ← \([\w.]*CONSTANT : \(Option \([^\n]*\)\)\)${GET_DM}\n\s+let CONSTANT_\d+ ← CONSTANT_some_\d+ n`))
    // ... and a constant narrowed and passed on (not called) is unwrapped with its declared type too.
    expect(bodyOf(emitted, "constantPassed")).toMatch(new RegExp(String.raw`let CONSTANT_some_\d+ ← \([\w.]*CONSTANT : \(Option \([^\n]*\)\)\)${GET_DM}`))
    expect(bodyOf(emitted, "viaNull")).toMatch(unwrapThenApply("g"))
    expect(bodyOf(emitted, "viaAlias")).toMatch(unwrapThenApply("g"))
    // The unwrap is NOT a default: no `getD`, `getDM` only with the model failure, `get!` never.
    expect(emitted).not.toMatch(/\.getD /)
    expect(emitted).not.toContain(".get!")
    // The application of an option is gone: no `← g n` with the Option `g` (the head of every application is a `_some` name or a non-option).
    expect(bodyOf(emitted, "viaParameter")).not.toMatch(/← g n/)
    // The unwrapped callee of a record argument takes the widened record (the flow site of the `fn` arm).
    expect(bodyOf(emitted, "viaRecord")).toMatch(/let g_some_\d+ ← g\.getDM[^\n]*\n\s+let g_\d+ ← g_some_\d+ \(let x := \(\{ n := n, m := m \} : [\w.]*Record_Wide\); \(\{ n := x\.n \} : [\w.]*Record_Rec\)\)/)
  })

  it("`g?.(x)` is `g === undefined ? undefined : g(x)`: the arguments are bound inside the present arm only", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    // The test, the `none` arm, then the present arm that evaluates the argument, unwraps and applies.
    expect(bodyOf(emitted, "optArgThrows")).toMatch(/if \(f\)\.isNone then do\n\s+pure none\n\s+else do\n\s+let thrower_\d+ ← [\w.]*thrower n\n\s+let f_some_\d+ ← f\.getDM[^\n]*\n\s+let f_\d+ ← f_some_\d+ thrower_\d+\n\s+pure \(some f_\d+\)/)
    // A callback that returns `void`: both arms are the one value of its type (T-P6-155, T-P6-262), and the present arm still runs the callback.
    for (const [name, absent] of [["voidArg", "TsLean.JsVoid.dropped"], ["voidNone", "TsLean.JsVoid.dropped"], ["voidKept", "()"]] as const) {
      expect(bodyOf(emitted, name), name).toMatch(/if \(cb\)\.isNone then do\n\s+pure \S+\n\s+else do\n\s+let cb_some_\d+ ← cb\.getDM[^\n]*\n\s+let (cb_\d+) ← cb_some_\d+ [^\n]*\n\s+pure \1\n/)
      expect(bodyOf(emitted, name), name).toContain(`isNone then do\n        pure ${absent}\n`)
    }
    // A `?.` on a callee that cannot be nullish (a module function, a non-optional parameter, an already narrowed one) is the plain call.
    expect(bodyOf(emitted, "optPlain")).not.toContain("isNone")
    expect(bodyOf(emitted, "optLocal")).not.toContain("isNone")
    expect(bodyOf(emitted, "optLocal")).not.toContain("getDM")
  })

  it("control: the same value without the unwrap is not the program's behaviour; a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (paramAbsent (ε := Empty) (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 6) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })

  it("a library method read as a value is refused with a located code; a property, a call and a record field of function type are unchanged", async () => {
    const { outcomes, refused } = await extracted()
    for (const name of ["detachedIndexOf", "detachedString", "detachedUnused", "detachedArgument", "detachedSet"]) {
      const o = outcomes.find((x) => x.decl === id(REFUSED, name))
      expect({ name, status: o?.status, code: (o?.codes ?? [])[0] }).toEqual({ name, status: "refused", code: "TSL-E214" })
    }
    for (const name of ["lengthRead", "methodCall", "recordFieldValue"]) {
      expect({ name, status: outcomes.find((x) => x.decl === id(REFUSED, name))?.status }).toEqual({ name, status: "extracted" })
    }
    // Nothing of the refused module that is emitted is ill-typed Lean: the emitted declarations are exactly the extracted ones.
    const translation = translate([refused])
    expect([...translation.declarations].filter(([key, d]) => key.startsWith("v:") && d.status === "emitted").map(([key]) => key).sort()).toEqual(
      ["lengthRead", "methodCall", "recordFieldValue"].map((n) => id(REFUSED, n)).sort(),
    )
  })
})
