import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P6-45: a destructuring parameter (of a declaration or a lambda, a contextually typed `map` callback included) is
 * one parameter `l:pat'` and a head that reads each name from it as `const <pattern> = pat'` does (T-P6-19); with a
 * default, `pat' ?? d` is bound first (T-P6-31). Every entry point of the fixture is extracted by the front end,
 * translated, and `#guard`-evaluated in the real Lean compiler against a fresh Node run of the same TypeScript (this
 * process imports the fixture). */

const DIR = "packages/translate/test/fixtures/destructuring-parameters"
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

const PAIRS: readonly (readonly [number, number])[] = [[3, 4], [0, -2], [-5, 6], [7, 7]]
const ARRAYS: readonly (readonly number[])[] = [[], [1], [1, 2], [4, 5, 6]]
const PAIR_FNS = ["declTuple", "lambdaTuple", "lambdaObject", "mapPairs", "declNested", "declDefault", "lambdaDefault", "declAssigns"]

const ROWS: readonly Row[] = [
  ...PAIRS.flatMap(([a, b]) => PAIR_FNS.map((fn) => ({ fn, args: [a, b] }))),
  ...ARRAYS.map((xs) => ({ fn: "second", args: [xs] })),
]

/** The entry points whose Lean result is `Option JsNum`. */
const OPTIONAL_RESULT = new Set(["second"])

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => `(${term(a)})`).join(" ")})`
  const v = f(...row.args)
  const expected = OPTIONAL_RESULT.has(row.fn) ? (v === undefined ? "none" : `(some ${term(v)})`) : term(v)
  return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${JSON.stringify(v) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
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

describe("destructuring parameters agree with Node in the real Lean compiler (T-P6-45)", () => {
  it("every declaration of the fixture is extracted and emitted", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    const ours = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`))
    expect(ours.length).toBe(13)
    for (const o of ours) {
      expect({ decl: o.decl, status: o.status }).toEqual({ decl: o.decl, status: "extracted" })
      expect({ decl: o.decl, status: translation.declarations.get(o.decl)?.status }).toEqual({ decl: o.decl, status: "emitted" })
    }
    // Every exported entry point is exercised by a row.
    const exported = mod.functions.filter((f) => f.exported).map((f) => f.name)
    expect([...new Set(ROWS.map((r) => r.fn))].sort()).toEqual([...exported].sort())
  })

  it("every row agrees with Node", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the parameter is one Lean argument `pat'`, and each name reads it", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const tuple = bodyOf(emitted, "tupleDecl")
    expect(tuple).toMatch(/^def tupleDecl[^\n]*\(pat' : /)
    expect(tuple).toMatch(/let a := pat'\.1\n\s+let b := pat'\.2/)
    // The assigned name is a `let mut`; the other is not.
    expect(bodyOf(emitted, "assigns")).toMatch(/let mut x := pat'\.1\n\s+let y := pat'\.2/)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (declTuple (ε := Empty) (TsLean.JsNum.int 3) (TsLean.JsNum.int 4)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 12) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})
