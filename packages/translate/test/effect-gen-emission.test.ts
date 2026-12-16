import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P5-03b (EL-COMP-011 rev 1.2 §10): the translator's Effect emission.
 *
 * An Effect computation is a pure term of `TsLean.Lib.Effect.EffM R E A`; a `gen` block is `fun (r : R) => do …` in
 * `JsResult (EffFault E)`. `input.ts` holds the accepted rows: each export runs in Node (`Effect.runSyncExit`) and in
 * the real Lean compiler on the same arguments, and the outcomes agree — a success value, a typed failure
 * (`EffFault.fail`), or a defect (`EffFault.die`). `refused.ts` holds the negative rows: a JavaScript exception in a gen
 * body or a row callback is a defect in Effect, never a typed failure, so every way one could reach the typed channel is
 * refused (TSL-E404 at the front end, TSL-E500 at the translator), and a `sync` thunk that may fail is refused (the
 * model's `sync` cannot fail). The opaque thrower called inside a computation is lifted by `liftJs` (its exception is a
 * `die`), and the Node-vs-Lean rows pin it to Node's `Die`. */

const DIR = "packages/translate/test/fixtures/effect-gen-emission"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const str = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`

async function fixture(): Promise<{
  readonly mod: (path: string) => TsirModule
  readonly status: (path: string, name: string) => { readonly status: string; readonly codes: readonly string[] } | undefined
}> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    mod: (path) => program.modules.find((m) => m.path === path) as TsirModule,
    status: (path, name) => {
      const o = outcomes.find((x) => x.decl === `v:${path}#${name}`)
      return o === undefined ? undefined : { status: o.status, codes: o.codes }
    },
  }
}

/** Node's outcome of running an Effect (`Effect.runSyncExit`; the JSON form of a cause spells its `reasons` `failures`): its success value, typed failure or defect. */
type Outcome = { readonly ok: unknown } | { readonly fail: unknown } | { readonly die: unknown }

interface Row {
  readonly fn: string
  readonly args: readonly number[]
}

const ROWS: readonly Row[] = [
  ...[0, 4, -3].map((n): Row => ({ fn: "doubled", args: [n] })),
  ...[[1, 5], [5, 5], [9, 5]].map((a): Row => ({ fn: "bounded", args: a })),
  ...[2, 0, -1].map((n): Row => ({ fn: "liftedDefect", args: [n] })),
  ...[0, 7].map((n): Row => ({ fn: "mapped", args: [n] })),
  ...[3, -2].map((n): Row => ({ fn: "mappedDefect", args: [n] })),
  ...[[1, 5], [9, 5]].map((a): Row => ({ fn: "chained", args: a })),
  ...[0, 6].map((n): Row => ({ fn: "pureSync", args: [n] })),
]

/** The Lean boolean that the run's outcome is Node's. */
function holds(outcome: Outcome): string {
  const other = "| _ => false"
  if ("ok" in outcome) return `| some (.ok v) => decide (v = ${num(outcome.ok as number)}) ${other}`
  if ("fail" in outcome) {
    const e = outcome.fail as { readonly _tag: string; readonly max: number }
    return `| some (.error (.thrown (.fail e))) => decide (e._tag = ${str(e._tag)} ∧ e.max = ${num(e.max)}) ${other}`
  }
  return `| some (.error (.thrown (.die (.str d)))) => decide (d = ${str(outcome.die as string)}) ${other}`
}

describe("Effect emission (T-P5-03b, EL-COMP-011 §10)", () => {
  it("every accepted computation is emitted, and its run agrees with Node's `Effect.runSyncExit` in the real Lean compiler (success, typed failure, defect)", { timeout: 900000 }, async () => {
    const f = await fixture()
    const mod = f.mod(INPUT)
    const fns = [...new Set(ROWS.map((r) => r.fn))]
    for (const fn of fns) expect({ fn, ...f.status(INPUT, fn) }).toEqual({ fn, status: "extracted", codes: [] })
    const translation = translate([mod])
    for (const fn of fns) expect({ fn, status: translation.declarations.get(`v:${INPUT}#${fn}`)?.status }).toEqual({ fn, status: "emitted" })
    const emitted = moduleText(mod).join("\n")
    // The opaque thrower is lifted (its exception is a defect), in a gen body and in a row callback; a never-throwing
    // callee is applied as it is.
    expect(emitted).toMatch(/TsLean\.Lib\.Effect\.liftJs \(TsLeanCorpus\.Packages\.Translate\.Test\.Fixtures\.EffectGenEmission\.Input\.checked n\)/)
    expect(emitted).toMatch(/TsLean\.Lib\.Effect\.liftJs \(TsLeanCorpus\.Packages\.Translate\.Test\.Fixtures\.EffectGenEmission\.Input\.checked x\)/)
    expect(emitted).not.toMatch(/liftJs \([^)]*\.twice /)
    const generic = (fn: string): boolean => new RegExp(`def ${fn} \\{ε : Type\\}`).test(emitted)
    const { Effect } = (await import("effect")) as unknown as { Effect: { runSyncExit: (e: unknown) => { _tag: string; value?: unknown; cause?: { reasons: readonly { _tag: string; error?: unknown; defect?: unknown }[] } } } }
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, Fn>
    const seen = new Set<string>()
    const guards = ROWS.map((row) => {
      const exit = Effect.runSyncExit((exports[row.fn] as Fn)(...row.args))
      const failure = exit.cause?.reasons[0]
      const outcome: Outcome = exit._tag === "Success" ? { ok: exit.value } : failure?._tag === "Fail" ? { fail: failure.error } : { die: failure?.defect }
      seen.add(Object.keys(outcome)[0]!)
      const call = `${row.fn}${generic(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(num).join(" ")}`
      return `-- Effect.runSyncExit(${row.fn}(${row.args.join(", ")})) — Node: ${JSON.stringify(outcome)}\n#guard (match (${call}).run with | some (.ok eff) => (match (eff ()).run with ${holds(outcome)}) | _ => false)`
    })
    // the rows exercise all three outcomes
    expect([...seen].sort()).toEqual(["die", "fail", "ok"])
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${prefixUnder(INPUT, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("never routes a JavaScript exception to the typed failure: throw/try in a gen body, a throwing callback, a declared thrower, a function value and a failing `sync` thunk are refused, located", async () => {
    const f = await fixture()
    // the front end refuses `throw` and `try` inside a gen body (TSL-E404, EL-COMP-008)
    for (const fn of ["throwInGen", "tryInGen"]) expect({ fn, ...f.status(REFUSED, fn) }).toEqual({ fn, status: "refused", codes: ["TSL-E404"] })
    const translation = translate([f.mod(REFUSED)])
    const refusal = (fn: string): { readonly status?: string; readonly code?: string; readonly detail?: string; readonly span?: { readonly line: number } } =>
      (translation.declarations.get(`v:${REFUSED}#${fn}`) ?? {}) as never
    const expected: Readonly<Record<string, RegExp>> = {
      // `sync` cannot fail in the model: the thunk calls a thrower
      throwingSync: /^the thunk of `Effect\.sync` may fail .* must be a pure, total term \(EL-COMP-011 §4 `sync`\)$/,
      // a throw in a row callback: only an expression-bodied callback is emitted
      throwInCallback: /^`Effect\.map` whose callback is not an arrow of one parameter with an expression body has no emission/,
      // a declared thrower: its exception would be a defect, whose channel carries an untyped value
      declaredThrower: /^a call of `v:.*refused\.ts#strict`, which throws a declared type, inside an Effect computation has no emission/,
      // a function value: its exception could not be routed to the defect channel
      functionValue: /^a call of the function value `l:f` inside an Effect computation has no emission/,
    }
    for (const [fn, detail] of Object.entries(expected)) {
      const r = refusal(fn)
      expect({ fn, status: r.status, code: r.code }).toEqual({ fn, status: "refused", code: "TSL-E500" })
      expect(r.detail, fn).toMatch(detail)
      expect(r.span?.line, fn).toBeGreaterThan(0)
    }
    // the plain functions of the module are still emitted; none of the refused rows is
    expect(translation.declarations.get(`v:${REFUSED}#strict`)?.status).toBe("emitted")
    const emitted = moduleText(f.mod(REFUSED)).join("\n")
    for (const fn of [...Object.keys(expected), "throwInGen", "tryInGen"]) expect(emitted, fn).not.toMatch(new RegExp(`def ${fn} `))
    // Node agrees that each is a defect, never a typed failure
    const { Effect } = (await import("effect")) as unknown as { Effect: { runSyncExit: (e: unknown) => { _tag: string; cause?: { reasons: readonly { _tag: string }[] } } } }
    const exports = (await import(pathToFileURL(join(REPO, REFUSED)).href)) as Record<string, Fn>
    for (const fn of ["throwingSync", "throwInGen", "throwInCallback"]) {
      const exit = Effect.runSyncExit((exports[fn] as Fn)(-1))
      expect({ fn, tag: exit._tag, reason: exit.cause?.reasons[0]?._tag }).toEqual({ fn, tag: "Failure", reason: "Die" })
    }
  })
})
