import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect } from "effect"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num, stringTerm } from "./support/scalar-terms.ts"
import { leanTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-343: a row of `Effect` takes the function it is given whatever way it is written: with a block, a default, a pattern, a
 * further parameter, or by its name. Each function of `input.ts` is run in Node and in the real Lean compiler. */

const DIR = "packages/translate/test/fixtures/effect-callback-body"
const REL = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Args = readonly unknown[]
type Fn = (...args: Args) => Effect.Effect<unknown, unknown>

const l = { v: 3, n: 4 }
const none = { v: undefined, n: 4 }
const a = { _tag: "A", v: 5 }
const c = { _tag: "C", v: 6 }
/** The arguments of each function, by the names of its parameters. */
const VALUES: Readonly<Record<string, readonly Args[]>> = {
  l: [[l], [none]],
  u: [[a], [c]],
  n: [[0], [2], [101]],
  "n,m": [[2, 5]],
  "made,x": [[2, 5]],
}
/** The value that a parameter which may be absent is given beside a number. */
const ABSENT = ["byDefault", "byDefaultFlat"]

let modules: readonly TsirModule[]
beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  modules = program.modules
  // The result of a function by its name lands in the success of the row, where nothing says that it has no further key (T-P6-342).
  expect(outcomes.flatMap((o) => (o.status === "refused" ? [[o.decl.split("#")[1], o.codes]] : []))).toEqual([["gains", ["TSL-E305"]]])
}, 600000)
const moduleAt = (path: string): TsirModule => modules.find((m) => m.path === path)!

const refusals = (mod: TsirModule): Readonly<Record<string, string>> =>
  Object.fromEntries([...translate([mod]).declarations].flatMap(([id, d]) => (d.status === "refused" ? [[id.split("#")[1]!, `${d.code}: ${d.detail}`]] : [])))

/** The Lean pattern and test that a run gives what Node gives: a success, a typed failure (the variant and its number), or a defect
 * with its message. */
function outcomeOf(computation: Effect.Effect<unknown, unknown>): string {
  const seen = Effect.runSync(Effect.catchDefect(
    Effect.catch(Effect.map(computation, (value) => ({ k: "ok", value })), (value) => Effect.succeed({ k: "failed", value })),
    (value) => Effect.succeed({ k: "defect", value }),
  ))
  if (seen.k === "defect") return `some (.error (.thrown (.die (.recV [(_, _), (_, .str m)])))) => m == ${stringTerm((seen.value as Error).message)}`
  if (seen.k === "failed") return `some (.error (.thrown (.fail (.${(seen.value as { _tag: string })._tag} e)))) => decide (e.v = ${num((seen.value as { v: number }).v)})`
  // Nothing is said of a `void`.
  if (seen.value === undefined) return "some (.ok (_ : TsLean.JsVoid)) => true"
  return `some (.ok r) => decide (r = ${typeof seen.value === "string" ? stringTerm(seen.value) : num(seen.value)})`
}

describe("the function handed to a row of Effect (T-P6-343)", () => {
  it("gives the value, the failure or the defect of Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = moduleAt(REL)
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    expect(refusals(mod)).toEqual({})
    const emitted = moduleText(mod).join("\n")
    const guards = Object.entries(node).flatMap(([name, run]) => {
      const { params } = mod.functions.find((f) => f.name === name)!
      const cases = [...VALUES[params.map((p) => p.name).join(",")]!, ...(ABSENT.includes(name) ? [[undefined]] : [])]
      return cases.map((args) => ({ name, args, outcome: outcomeOf(run(...args)), terms: params.map((p, i) => leanTerm(args[i], p.type, mod)) }))
    })
    expect(new Set(guards.filter((g) => g.outcome.includes(".die")).map((g) => g.name))).toEqual(new Set(["byNameThrows", "blockThrows", "caughtNot", "nothingCalled", "nothingByName", "nothingFlat"]))
    expect(guards.filter((g) => g.outcome.includes(".fail")).length).toBeGreaterThan(4)
    const guard = ({ name, terms, outcome }: (typeof guards)[number]): string =>
      `#guard (match (${name}${emitted.includes(`def ${name} {ε : Type}`) ? " (ε := TsLean.TslValue)" : ""} ${terms.join(" ")}).run with | some (.ok computation) => (match (computation ()).run with | ${outcome} | _ => false) | _ => false) -- ${name}`
    const head = [HEADER([mod]), emitted, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`]
    const outcome = await lean([...head, ...guards.map(guard)].join("\n"), { name: "EffectCallbackBody", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    // Control: another value is rejected.
    const rejected = await lean([...head, guard({ ...guards.find((g) => g.name === "block")!, outcome: `some (.ok r) => decide (r = ${num(4)})` })].join("\n"), { name: "EffectCallbackBodyControl", runTimeoutMs: 600000 })
    expect(rejected.output).toContain("did not evaluate to `true`")
  })

  it("is refused where its exception has no place, and the rest of the module elaborates", { timeout: 900000 }, async () => {
    const mod = moduleAt(REFUSED)
    const neither = "TSL-E500: `Effect.map` whose callback is neither written in the call nor a function of the program by its name has no emission: its exception could not be routed to the defect channel (EL-COMP-011 §2)"
    const fiber = "TSL-E500: `Effect.flatMap` whose callback declares a further parameter has no emission: Effect may hand it the fiber that runs it. Write `(x) => f(x)`"
    // Node says why: the further parameter is no 60, and the rest is not empty.
    const node = (await import(pathToFileURL(join(REPO, REFUSED)).href)) as Record<string, Fn>
    expect([Effect.runSync(node["fiberDefault"]!(1)), Effect.runSync(node["fiberRest"]!(1))]).toEqual(["1object", 3])
    expect(refusals(mod)).toEqual({
      throws: expect.stringMatching(/^TSL-E500: a `throw` inside an Effect computation has no emission/),
      tries: expect.stringMatching(/^TSL-E500: a `try` inside an Effect computation has no emission/),
      parameter: neither,
      made: neither,
      fiberDefault: fiber,
      fiberRest: fiber,
      fiberName: fiber,
      gainsRun: "TSL-E512: result at `Effect.flatMap`'s callback: the value converts through a position nothing checks for an excess key (z)",
      claimed: "TSL-E500: `Effect.map` whose callback `either` is read at another type than it is declared with has no emission: write the call, `(x) => f(x)`",
    })
    const text = moduleText(mod).join("\n")
    expect(text).toContain("def kept ")
    const outcome = await lean([HEADER([mod]), text].join("\n"), { name: "EffectCallbackBodyRefused", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
