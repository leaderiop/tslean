import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { assertTypeValid, extractTypeValid } from "../../front/src/extract.ts"
import { extractProgram as extractKeeping } from "../../front/src/lower/module.ts"
import { ownershipFindings } from "../../front/src/ownership/integrate.ts"
import { libraryRegistry } from "../../front/src/registry/index.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-FLOW-18 (C01.14, D-02): the success type declared on an `Effect.gen` block is a flow position, decided by the one site
 * relation that decides an ordinary function's declared result. An `Effect.gen` block has no Lean emission yet (the translator
 * refuses it TSL-E500, the library adapters are T-P5-03b), so the real Lean compiler can check only the PLAIN-FUNCTION TWINS
 * (`input.ts`: the same body, the declared type on the function's result) against Node. The gen rows (`blocks.ts`) are then pinned
 * to the twins: the same declarations are accepted, the same ones are refused with the SAME exactness message, and the translator
 * refuses the accepted ones with the located TSL-E500, never emits them as something else. */

const DIR = "packages/translate/test/fixtures/gen-type-arguments"
const INPUT = `${DIR}/input.ts`
const BLOCKS = `${DIR}/blocks.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const str = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`
const nums = (xs: readonly number[]): string => `([${xs.map(num).join(", ")}] : List TsLean.JsNum)`
const optStr = (s: string | undefined): string => (s === undefined ? "none" : `(some ${str(s)})`)

async function twins(): Promise<{ readonly mod: TsirModule; readonly status: (name: string) => string | undefined; readonly findings: (name: string) => readonly string[] }> {
  const { program, outcomes, exactnessFindings } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    mod: program.modules.find((m) => m.path === INPUT) as TsirModule,
    status: (name) => outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)?.status,
    findings: (name) => exactnessFindings.filter((f) => f.decl === `v:${INPUT}#${name}`).map((f) => f.message),
  }
}

async function blocks(): Promise<{ readonly mod: TsirModule; readonly status: (name: string) => string | undefined; readonly findings: (name: string) => readonly string[] }> {
  const { program, outcomes } = await extractKeeping(`${DIR}/tsconfig.json`, { repoRoot: REPO, keepEffectComputations: true, onLoaded: assertTypeValid })
  const found = ownershipFindings(program, { registry: await libraryRegistry })
  return {
    mod: program.modules.find((m) => m.path === BLOCKS) as TsirModule,
    status: (name) => outcomes.find((o) => o.decl === `v:${BLOCKS}#${name}`)?.status,
    findings: (name) => found.exactness.filter((f) => f.decl === `v:${BLOCKS}#${name}`).map((f) => f.message),
  }
}

const ACCEPTED = ["matching", "widening", "narrowing", "control", "excessField", "recordIntoLen"]
const REFUSED = ["hole", "opaqueIntoRecord"]

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** The Lean spelling of each argument. */
  readonly lean: readonly string[]
  /** The Lean boolean over the result `v` for Node's value. */
  readonly holds: (value: any) => string
}

const pair = (a: number, b: number) => ({ a, b })
const leanPair = (p: { a: number; b: number }): string => `({ a := ${num(p.a)}, b := ${num(p.b)} } : Record_Pair)`
const noted = (condition: string, effect: string, note?: string) => (note === undefined ? { condition, effect } : { condition, effect, note })
const leanNoted = (r: { condition: string; effect: string; note?: string }): string => `({ condition := ${str(r.condition)}, effect := ${str(r.effect)}, note := ${optStr(r.note)} } : Record_NotedRule)`
const leanLen = (n: number): string => `({ length := ${num(n)} } : Record_Len)`

const ROWS: readonly Row[] = [
  // matching A
  { fn: "matching", args: [], lean: [], holds: (v) => `decide (v = ${num(v)})` },
  // widening / the declared mutable array: the list is the value itself
  ...[[], [1], [3, -2, 0]].flatMap((xs): Row[] => [
    { fn: "widening", args: [xs], lean: [nums(xs)], holds: (v) => `v == ${nums(v)}` },
    { fn: "narrowing", args: [xs], lean: [nums(xs)], holds: (v) => `v == ${nums(v)}` },
  ]),
  // control: the declared type is the value's own record
  ...[pair(1, 2), pair(-5, 0)].map((p): Row => ({ fn: "control", args: [p], lean: [leanPair(p)], holds: (v) => `decide (v.a = ${num(v.a)} ∧ v.b = ${num(v.b)})` })),
  // a record with an extra optional field at a narrower declared record: converted, the declared fields survive; the extra one is gone
  ...[noted("c", "e", "n"), noted("c2", "e2")].map((r): Row => ({ fn: "excessField", args: [r], lean: [leanNoted(r)], holds: (v) => `decide (v.condition = ${str(v.condition)} ∧ v.effect = ${str(v.effect)})` })),
  // a record of the right shape at a declared record
  ...[0, 3].map((n): Row => ({ fn: "recordIntoLen", args: [{ length: n }], lean: [leanLen(n)], holds: (v) => `decide (v.length = ${num(v.length)})` })),
]

describe("a block's declared success type is decided by the relation of an ordinary function's result (T-FLOW-18)", () => {
  it("the twins of the accepted rows are extracted and emitted, and agree with fresh Node values in the real Lean compiler (the control rows)", { timeout: 900000 }, async () => {
    const t = await twins()
    for (const name of ACCEPTED) expect({ name, status: t.status(name), findings: t.findings(name) }).toEqual({ name, status: "extracted", findings: [] })
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, Fn>
    const translation = translate([t.mod])
    for (const name of ACCEPTED) expect({ name, status: translation.declarations.get(`v:${INPUT}#${name}`)?.status }).toEqual({ name, status: "emitted" })
    const guards = ROWS.map((row) => {
      const value = (exports[row.fn] as Fn)(...row.args)
      return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${JSON.stringify(value)}\n#guard (match (${row.fn} (ε := Empty) ${row.lean.join(" ")}).run with | some (.ok v) => ${row.holds(value)} | _ => false)`
    })
    // a guard exists for every accepted declaration
    for (const name of ACCEPTED) expect(ROWS.some((r) => r.fn === name), name).toBe(true)
    const emitted = moduleText(t.mod).join("\n")
    const result = await lean(`${HEADER([t.mod])}\n${emitted}\nopen ${namespacePrefix(INPUT)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the hole twin and the opaque twin are refused TSL-E305 and never emitted", async () => {
    const t = await twins()
    for (const name of REFUSED) {
      expect({ name, status: t.status(name) }).toEqual({ name, status: "refused" })
      expect(t.findings(name), name).toHaveLength(1)
      expect(t.findings(name)[0], name).toMatch(/^structural flow of .* into Len: the value there is an array, not an object record/)
    }
    expect(t.mod.functions.some((f) => REFUSED.includes(f.name))).toBe(false)
    // The refusal is Node-grounded: Node accepts the program, and the value is an array, whose `length` a spread would not copy.
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, Fn>
    const node = (exports.hole as Fn)([1, 2, 3]) as object
    expect(Object.keys({ ...node })).toEqual(["0", "1", "2"])
    expect({ ...node }).not.toHaveProperty("length")
  })

  it("each gen row is decided as its twin is: the same declarations are accepted, and the refused ones carry the SAME exactness message", async () => {
    const t = await twins()
    const b = await blocks()
    for (const name of ACCEPTED) expect({ name, status: b.status(name), findings: b.findings(name) }).toEqual({ name, status: "extracted", findings: [] })
    for (const name of REFUSED) {
      expect(b.findings(name), name).toEqual(t.findings(name))
      expect(b.findings(name), name).toHaveLength(1)
    }
    // the declared generator return type is the same site as the explicit type argument
    expect(b.findings("declaredReturn")).toEqual(t.findings("hole"))
  })

  it("the translator refuses every accepted gen block TSL-E500, located (the block owner has no facade row, no emission yet) and never emits it as something else", async () => {
    const b = await blocks()
    const translation = translate([b.mod])
    for (const name of ACCEPTED) {
      const declaration = translation.declarations.get(`v:${BLOCKS}#${name}`)
      expect({ name, status: declaration?.status, code: (declaration as { code?: string } | undefined)?.code }).toEqual({ name, status: "refused", code: "TSL-E500" })
      // located at the declaration, naming the call that has no emission (the block's owner)
      expect((declaration as { detail?: string }).detail, name).toContain("`pkg:effect/Effect#gen`")
      expect((declaration as { span?: { line: number } }).span?.line, name).toBeGreaterThan(0)
    }
    const emitted = moduleText(b.mod).join("\n")
    for (const name of ACCEPTED) expect(emitted, name).not.toMatch(new RegExp(`def ${name} `))
  })
})
