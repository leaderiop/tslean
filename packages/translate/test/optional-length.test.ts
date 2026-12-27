import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-BLT-10: `.length` under `?.` and across an optional chain goes through the
 * built-in length rows (`TsLean.Array.length`, `TsLean.JsString.length`, both
 * `JsNum`), exactly as on a plain receiver. Each row runs the fixture function in
 * Node (this process imports the fixture) and becomes a `#guard` on the emitted
 * Lean, through the real compiler. The array rows failed before the fix with
 * `Type mismatch o.length : Nat, expected JsNum` (`List.length`), the chain
 * continuation with `Invalid field length` on `Option`; the string rows are the
 * regression guard (`JsString.length` happened to elaborate already). */

const REL = "packages/translate/test/fixtures/optional-length/input.ts"

/** The functions whose first parameter is an anonymous record (or an optional one); the alias each one's parameter
 * has is read off the extracted module, since an anonymous record's name ends in the digest of its structural
 * identity (T-CHK-11). */
const RECORD_FUNCTIONS = ["optLen", "optStrLen", "midLen", "lazyIdx", "eagerIdx", "strIdx", "chainField", "chainOptField", "mapSize", "setSize"]
type Aliases = Readonly<Record<string, string>>

function recordAliases(mod: TsirModule): Aliases {
  const refOf = (type: TsirType): string => {
    if (type.k === "option") return refOf(type.some)
    if (type.k !== "ref") throw new Error(`not a record parameter: ${JSON.stringify(type)}`)
    return type.decl
  }
  return Object.fromEntries(RECORD_FUNCTIONS.map((fn) => [fn, declName(refOf(mod.functions.find((f) => f.name === fn)!.params[0]!.type), "record")]))
}
/** Functions whose first parameter is `T | undefined` (an `Option` in Lean). */
const OPTIONAL = new Set(["optLen", "optStrLen", "maybeLen", "maybeIsUndefined", "midLen", "lazyIdx", "strIdx", "chainField", "chainOptField", "mapSize", "setSize"])
/** Functions whose result is `T | undefined` (an `Option` in Lean). */
const OPTIONAL_RESULT = new Set(["maybeLen", "lazyIdx", "strIdx", "chainField", "chainOptField", "mapSize", "setSize"])
/** Record fields that are optional (`Option _`) in the Lean structure. */
const OPTIONAL_FIELDS = new Set(["pb"])

interface Row {
  readonly fn: string
  readonly arg: unknown
  /** The second argument (a number), for the two-parameter functions. */
  readonly x?: number
  /** `"error"`: Lean must NOT produce `.ok` (the Node value is not compared). */
  readonly lean?: "error"
}

const ROWS: readonly Row[] = [
  { fn: "firstLen", arg: [[1, 2], [3]] },
  { fn: "firstLen", arg: [] },
  { fn: "firstLen", arg: [[]] },
  { fn: "firstStrLen", arg: ["abc"] },
  { fn: "firstStrLen", arg: [""] },
  { fn: "firstStrLen", arg: [] },
  { fn: "optLen", arg: { a: [1, 2, 3] } },
  { fn: "optLen", arg: { a: [] } },
  { fn: "optLen", arg: undefined },
  { fn: "optStrLen", arg: { s: "hello" } },
  { fn: "optStrLen", arg: { s: "" } },
  { fn: "optStrLen", arg: undefined },
  { fn: "maybeLen", arg: [4, 5] },
  { fn: "maybeLen", arg: [] },
  { fn: "maybeLen", arg: undefined },
  { fn: "maybeIsUndefined", arg: [] },
  { fn: "maybeIsUndefined", arg: undefined },
  // present / absent in the middle of `o?.a[0]?.length`.
  { fn: "midLen", arg: { items: ["xyz", "q"] } },
  { fn: "midLen", arg: { items: [""] } },
  { fn: "midLen", arg: { items: [] } },
  { fn: "midLen", arg: undefined },
  // Laziness: `o?.la[x + 0.5]` evaluates the index only when `o` is present. With
  // `o = none` the index (`JsNum.add x JsNum.frac`, which fails `nonIntegral`)
  // never runs, so the result is `some (.ok none)`. The same expression on a
  // present receiver, and on a plain receiver (`o.ea[x + 0.5]`), does run and is
  // NOT `.ok`: that keeps the `none` row from passing vacuously.
  { fn: "lazyIdx", arg: undefined, x: 3 },
  { fn: "lazyIdx", arg: { la: [1, 2, 3, 4] }, x: 3, lean: "error" },
  { fn: "eagerIdx", arg: { ea: [1, 2, 3, 4] }, x: 3, lean: "error" },
  // A string receiver goes through `TsLean.JsString.get` (T-BLT-13), not the array function.
  { fn: "strIdx", arg: { ss: "hey" }, x: 1 },
  { fn: "strIdx", arg: { ss: "hey" }, x: 5 },
  { fn: "strIdx", arg: { ss: "" }, x: 0 },
  { fn: "strIdx", arg: undefined, x: 0 },
  // A chain continuation through a record field: map (`o?.pa.qa`) and bind when the field is optional (`o?.pb?.qb`).
  { fn: "chainField", arg: { pa: { qa: 7 } } },
  { fn: "chainField", arg: undefined },
  { fn: "chainOptField", arg: { pb: { qb: 8 } } },
  { fn: "chainOptField", arg: { pb: undefined } },
  { fn: "chainOptField", arg: undefined },
  // `.size` of a Map / Set under a chain.
  { fn: "mapSize", arg: { mm: new Map() } },
  { fn: "mapSize", arg: undefined },
  { fn: "setSize", arg: { st: new Set() } },
  { fn: "setSize", arg: undefined },
]

function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "boolean") return v ? "true" : "false"
  if (typeof v === "number") return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (v instanceof Map && v.size === 0) return "TsLean.JsMap.empty"
  if (v instanceof Set && v.size === 0) return "TsLean.JsSet.empty"
  if (typeof v === "object" && v !== null) {
    const fields = Object.entries(v).map(([k, f]) => `${k} := ${OPTIONAL_FIELDS.has(k) && f !== undefined ? `(some ${term(f)})` : term(f)}`)
    return `{ ${fields.join(", ")} }`
  }
  throw new Error(`no Lean term for ${String(v)}`)
}

/** The Lean argument: the value, wrapped in `some` when the parameter is optional. */
function argTerm(row: Row, aliases: Aliases): string {
  if (row.arg === undefined) return "none"
  const alias = aliases[row.fn]
  const inner = alias === undefined ? term(row.arg) : `(${term(row.arg)} : ${alias})`
  return OPTIONAL.has(row.fn) ? `(some ${inner})` : inner
}

/** The result as an `Option`-typed Lean term for the `T | undefined` functions, a plain term otherwise. */
function resultTerm(fn: string, v: unknown): string {
  if (OPTIONAL_RESULT.has(fn)) return v === undefined ? "none" : `(some ${term(v)})`
  return term(v)
}

function guardFor(row: Row, node: unknown, aliases: Aliases): string {
  const call = `(${row.fn} (ε := Empty) ${argTerm(row, aliases)}${row.x === undefined ? "" : ` ${term(row.x)}`})`
  const head = `-- ${row.fn}(${JSON.stringify(row.arg) ?? "undefined"}${row.x === undefined ? "" : `, ${row.x}`}) — Node: ${JSON.stringify(node) ?? "undefined"}`
  if (row.lean === "error") return `${head} (Lean must not be .ok)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${resultTerm(row.fn, node)}) | _ => false)`
}

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/optional-length/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

describe("`.length` under an optional chain, in the real Lean compiler against fresh Node runs (T-BLT-10)", () => {
  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (x: unknown, y?: unknown) => unknown>
    const aliases = recordAliases(mod)
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as (x: unknown, y?: unknown) => unknown)(row.arg, row.x), aliases))
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The built-in rows, never a generic `o.length` projection.
    expect(emitted).toContain("TsLean.Array.length")
    expect(emitted).toContain("TsLean.JsString.length")
    expect(emitted).not.toMatch(/fun o => o\.length/)
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const wrong = `#guard (match (optLen (ε := Empty) (some ({ a := [] } : ${recordAliases(mod).optLen}))).run with | some (.ok v) => decide (v = TsLean.JsNum.int 1) | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })

  it("a method call on a chain receiver (`o?.a.map(f)`) is emitted, no longer refused TSL-E500 (T-BLT-12; the Node-vs-Lean differential is optional-chain-calls.test.ts)", async () => {
    const calls = "packages/translate/test/fixtures/optional-length/calls/input.ts"
    const { program, outcomes } = await recorded("packages/translate/test/fixtures/optional-length/calls/tsconfig.json")
    expect(outcomes.filter((o) => o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === calls) as TsirModule
    const declarations = translate([mod]).declarations
    const outcome = (name: string) => declarations.get(`v:${calls}#${name}`)
    expect(outcome("mapped")).toMatchObject({ status: "emitted" })
    expect(outcome("upper")).toMatchObject({ status: "emitted" })
    expect(outcome("plain")).toMatchObject({ status: "emitted" })
    // ... and the emitted Lean elaborates (the externals the module calls are declared opaque, as `External.lean` does).
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const externals = collectExternalSignatures([mod]).map((sig) => sig.decl)
    const text = [header, "namespace TsLeanCorpus.External", ...externals, "end TsLeanCorpus.External", moduleText(mod).join("\n")].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  }, 600000)
})
