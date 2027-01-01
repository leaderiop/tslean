import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect } from "effect"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num } from "./support/scalar-terms.ts"

const recorded = recordings(import.meta.url)

/** T-P6-342: what a program gives to a row of `Effect` lands at a flow site. Each function of `input.ts` and `classes.ts` is run in Node and in the real
 * Lean compiler; each of `refused.ts` gives in Node what the model would not say. */

const DIR = "packages/translate/test/fixtures/effect-row-flows"
const REFUSED = `${DIR}/refused.ts`

type Fn = (arg: unknown) => Effect.Effect<unknown, unknown>

let modules: readonly TsirModule[]
let status: ReadonlyMap<string, { readonly status: string; readonly codes: readonly string[] }>
beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  modules = program.modules
  status = new Map(outcomes.map((o) => [o.decl, o]))
}, 600000)
const moduleAt = (path: string): TsirModule => modules.find((m) => m.path === path)!
const exportsOf = async (path: string): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, Fn>

/** The Lean pattern and test that a run gives what Node gives: a number, a value that may be absent, or a variant of one number. */
function outcomeOf(computation: Effect.Effect<unknown, unknown>, optional: boolean): string {
  const { value, failed } = Effect.runSync(Effect.catch(Effect.map(computation, (value) => ({ value, failed: false })), (value) => Effect.succeed({ value, failed: true })))
  const [pattern, test] = typeof value === "object" ? [`(.${(value as { _tag: string })._tag} e)`, `e.v = ${num((value as { v: number }).v)}`] : ["r", `r = ${optional ? `some ${num(value as number)}` : num(value as number)}`]
  return `some ${failed ? `(.error (.thrown (.fail ${pattern})))` : `(.ok ${pattern})`} => decide (${test})`
}

describe("what a row of Effect is given (T-P6-342)", () => {
  it.each([["input", 33, "gains"], ["classes", 3, "gainsClass"]])("is converted to the channel, or to the parameter, as Node has it: %s.ts", { timeout: 900000 }, async (file, functions, control) => {
    const REL = `${DIR}/${file}.ts`
    const mod = moduleAt(REL)
    const node = await exportsOf(REL)
    expect([...translate([mod]).declarations].filter(([, d]) => d.status === "refused").map(([id, d]) => [id, d])).toEqual([])
    expect([...status].filter(([id, o]) => id.startsWith(`v:${REL}#`) && o.status === "refused")).toEqual([])
    const emitted = moduleText(mod).join("\n")
    const guard = (name: string, arg: number, outcome: string): string =>
      `#guard (match (${name}${emitted.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${num(arg)}).run with | some (.ok computation) => (match (computation ()).run with | ${outcome} | _ => false) | _ => false)`
    const guards = Object.entries(node).flatMap(([name, run]) => [1, 4].map((arg) => guard(name, arg, outcomeOf(run(arg), name.endsWith("Option") && !name.startsWith("gains")))))
    expect(guards.length).toBe(2 * functions)
    const head = [HEADER([mod]), emitted, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...head, ...guards].join("\n"), { name: `EffectRowFlows-${file}`, runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: a guard rejects another value.
    const rejected = await lean([...head, guard(control, 1, `some (.ok r) => decide (r = ${num(8)})`)].join("\n"), { name: `EffectRowFlowsControl-${file}`, runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused where it may have a key that its type does not name, which Node reads", async () => {
    const node = await exportsOf(REFUSED)
    expect(Object.keys(node).length).toBe(51)
    for (const [name, run] of Object.entries(node)) {
      expect(Effect.runSync(run({ _tag: "A", n: 1, in: { n: 1, z: 99 }, z: 99 }) as Effect.Effect<unknown>), name).toBe(99)
      expect({ name, ...status.get(`v:${REFUSED}#${name}`) }).toMatchObject({ name, status: "refused", codes: ["TSL-E305"] })
    }
  })
})
