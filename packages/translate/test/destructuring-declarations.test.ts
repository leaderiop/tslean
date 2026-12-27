import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const codec = valueCodec(typeTable([]))

/** T-P6-19: a destructuring `const`/`let` declaration lowers to one immutable temp holding the initializer (evaluated
 * once) and one binding per name, read by index (array pattern, holes skipped) or by property (object pattern),
 * recursively. Every entry point of the fixture is extracted by the front end, translated, and `#guard`-evaluated in
 * the real Lean compiler against a fresh Node run of the same TypeScript (this process imports the fixture). */

const DIR = "packages/translate/test/fixtures/destructuring-declarations"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "number") return num(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const PAIRS: readonly (readonly [number, number])[] = [[3, 4], [0, -2], [-5, 6]]
const ARRAYS: readonly (readonly number[])[] = [[], [1], [1, 2], [1, 2, 3], [4, 5, 6, 7]]

const ROWS: readonly Row[] = [
  ...PAIRS.flatMap(([a, b]) => ["tuplePair", "arrayPair", "objectPattern", "nestedTuple", "letPattern", "twoPatterns", "letNested", "forPattern"].map((fn) => ({ fn, args: [a, b] }))),
  ...ARRAYS.flatMap((xs) => [{ fn: "holes", args: [xs] }, { fn: "secondOnly", args: [xs] }]),
  ...[3, 0, -4].flatMap((n) => [{ fn: "objectInTuple", args: [n] }, { fn: "shadowTemp", args: [n] }]),
  // The initializer throws for a negative argument: Node's thrown value, once.
  ...[2, 0, -1].map((n) => ({ fn: "throwsOnce", args: [n] })),
]

/** The entry points whose Lean result is `Option JsNum`. */
const OPTIONAL_RESULT = new Set(["secondOnly"])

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
  const v = outcome.value
  const expected = OPTIONAL_RESULT.has(row.fn) ? (v === undefined ? "none" : `(some ${term(v)})`) : term(v)
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(v) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

function program(mod: TsirModule, guards: readonly string[]): string {
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

/** The body of `def <name> ` in the emitted module (to the next `def`). */
function bodyOf(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  expect(start, `def ${name}`).toBeGreaterThanOrEqual(0)
  const next = emitted.indexOf("\ndef ", start + 1)
  return emitted.slice(start, next === -1 ? undefined : next)
}

describe("destructuring declarations agree with Node in the real Lean compiler (T-P6-19)", () => {
  it("every declaration of the fixture is extracted and emitted", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    const ours = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`))
    expect(ours.length).toBeGreaterThan(10)
    for (const o of ours) {
      expect({ decl: o.decl, status: o.status }).toEqual({ decl: o.decl, status: "extracted" })
      expect({ decl: o.decl, status: translation.declarations.get(o.decl)?.status }).toEqual({ decl: o.decl, status: "emitted" })
    }
    // Every exported entry point is exercised by a row.
    const exported = mod.functions.filter((f) => f.exported).map((f) => f.name)
    expect([...new Set(ROWS.map((r) => r.fn))].sort()).toEqual([...exported].sort())
  })

  it("every row agrees with Node, a throwing initializer included", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    // The throwing rows are real: Node throws 7.
    expect(run(exports.throwsOnce as Fn, [-1])).toEqual({ threw: true, value: 7 })
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the initializer is bound once to the temp, and each name reads the temp", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    // One call of the initializer, held by `pat'`; the names read it by index.
    const arrayPair = bodyOf(emitted, "arrayPair")
    expect(arrayPair.match(/\.pairOf a b/g)).toHaveLength(1)
    expect(arrayPair).toMatch(/let pat' := pairOf_\d+\n\s+let x := TsLean\.Array\.getIndex pat' \(TsLean\.JsNum\.int 0\)\n\s+let y := TsLean\.Array\.getIndex pat' \(TsLean\.JsNum\.int 1\)/)
    const throwsOnce = bodyOf(emitted, "throwsOnce")
    expect(throwsOnce.match(/\.throwing n/g)).toHaveLength(1)
    // A hole advances the index: `[a, , c]` reads 0 and 2.
    expect(bodyOf(emitted, "holes")).toMatch(/let a := TsLean\.Array\.getIndex pat' \(TsLean\.JsNum\.int 0\)\n\s+let c := TsLean\.Array\.getIndex pat' \(TsLean\.JsNum\.int 2\)/)
    // A tuple member is the projection; a `let` pattern binds mutable names.
    expect(bodyOf(emitted, "letPattern")).toMatch(/let mut x := pat'\.1\n\s+let mut y := pat'\.2/)
    // A nested `let` pattern: the names bound through an inner pattern are mutable, the inner temps are not.
    const letNested = bodyOf(emitted, "letNested")
    expect(letNested).toMatch(/let mut x := /)
    expect(letNested).toMatch(/let mut y := /)
    expect(letNested).toMatch(/let mut k := /)
    expect(letNested).not.toMatch(/let mut «?pat'/)
    // A source `pat` and the synthesized temp are distinct bindings.
    expect(bodyOf(emitted, "shadowTemp")).toMatch(/let pat := \(TsLean\.JsNum\.int 7\)[\s\S]*let pat' :=/)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (holes (ε := Empty) [(TsLean.JsNum.int 1), (TsLean.JsNum.int 2), (TsLean.JsNum.int 3)]).run with | some (.ok v) => decide (v = TsLean.JsNum.int 12) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})
