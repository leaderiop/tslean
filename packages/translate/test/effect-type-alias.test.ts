import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect, Option, Result } from "effect"
import { expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-237: a function that names an `Effect`, a `Result` or an `Option` by an alias computes in Lean what it does in Node, also
 * where the library's type stands beside a nil of the program (`OS | undefined`: `undefined` is not `Option.none()`). */

const INPUT = "packages/translate/test/fixtures/effect-type-alias/input.ts"

const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
const num = (n: number): string => `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`

/** A value of the program and the Lean term it is. */
interface Arg {
  readonly js: unknown
  readonly lean: string
}
const S = (s: string): Arg => ({ js: s, lean: str(s) })
const N = (n: number): Arg => ({ js: n, lean: num(n) })
const some = (s: string): Arg => ({ js: Option.some(s), lean: `(some ${str(s)})` })
const none: Arg = { js: Option.none(), lean: "none" }
/** The library's value where the program also admits a nil. */
const there = (a: Arg): Arg => ({ js: a.js, lean: `(some ${a.lean})` })
const undef: Arg = { js: undefined, lean: "none" }
const nil: Arg = { js: null, lean: "none" }
const success = (s: string): Arg => ({ js: Result.succeed(s), lean: `(.right ${str(s)})` })
const failure = (n: number): Arg => ({ js: Result.fail(n), lean: `(.left ${num(n)})` })
const effectOf = (s: string): Arg => ({ js: Effect.succeed(s), lean: `(TsLean.Lib.Effect.succeed ${str(s)})` })
const listOf = (...items: readonly Arg[]): Arg => ({ js: items.map((i) => i.js), lean: `[${items.map((i) => i.lean).join(", ")}]` })

/** The Lean pattern of Node's answer; `nilable` when the program's own nil may be one. */
function pattern(value: unknown, nilable: boolean): { readonly term: string; readonly guard: string } {
  if (value === undefined || value === null) return { term: "none", guard: "true" }
  if (typeof value === "string") return { term: "v", guard: `decide (v = ${str(value)})` }
  if (typeof value === "number") return { term: "v", guard: `decide (v = ${num(value)})` }
  if (typeof value === "boolean") return { term: String(value), guard: "true" }
  if (typeof value === "object" && "_tag" in value && "n" in value) return { term: "v", guard: `decide (v._tag = ${str(value._tag as string)} ∧ v.n = ${num(value.n as number)})` }
  const inner = Option.isOption(value)
    ? Option.isNone(value) ? { term: "none", guard: "true" } : { ...pattern(value.value, false), term: "(some v)" }
    : Result.isResult(value)
      ? Result.isSuccess(value) ? { ...pattern(value.success, false), term: "(.right v)" } : { ...pattern(value.failure, false), term: "(.left v)" }
      : undefined
  if (inner === undefined) throw new Error("no Lean pattern for the value")
  return nilable ? { ...inner, term: `(some ${inner.term})` } : inner
}

const COMPUTATIONS: readonly (readonly [string, readonly Arg[]])[] = [
  ["result", [S("a")]],
  ["withError", [N(3)]],
  ["withError", [N(-1)]],
  ["parameter", [effectOf("a")]],
  ["viaLocal", [S("b")]],
  ["field", [S("c")]],
  ["generic", [N(4)]],
  ["generic", [N(0)]],
  ["failed", [N(7)]],
]
const VALUES: readonly (readonly [string, readonly Arg[]])[] = [
  ["orElse", [undef, some("p")]],
  ["orElse", [there(none), some("p")]],
  ["orElse", [there(some("o")), none]],
  ["absent", [undef]],
  ["absent", [there(none)]],
  ["absent", [there(some("o"))]],
  ["notNull", [nil, some("p")]],
  ["notNull", [there(none), some("p")]],
  ["first", [listOf()]],
  ["first", [listOf(none, some("x"))]],
  ["first", [listOf(some("x"))]],
  ["nullResult", [nil, failure(2)]],
  ["nullResult", [there(success("s")), failure(2)]],
  ["nullResult", [there(failure(1)), success("s")]],
  ["useShadow", [S("z")]],
]
const NILABLE_RESULT = new Set(["first"])

it("an alias of a type of `effect` is emitted, and Lean agrees with Node", { timeout: 900000 }, async () => {
  const { program } = await recorded("packages/translate/test/fixtures/effect-type-alias/tsconfig.json")
  const mod = program.modules.find((m) => m.path === INPUT)!
  const translation = translate([mod])
  const names = [...new Set([...COMPUTATIONS, ...VALUES].map(([name]) => name))]
  expect(names.map((name) => `${name}: ${translation.declarations.get(`v:${INPUT}#${name}`)?.status}`)).toEqual(names.map((name) => `${name}: emitted`))
  const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
  const node = (name: string, args: readonly Arg[]): unknown => exports[name]!(...args.map((a) => a.js))
  const emitted = moduleText(mod).join("\n")
  const call = (name: string, args: readonly Arg[]): string => `((${name}${new RegExp(`def ${name} \\{ε : Type\\}`).test(emitted) ? " (ε := Empty)" : ""} ${args.map((a) => a.lean).join(" ")}).run)`
  const guards = [
    ...COMPUTATIONS.map(([name, args]) => {
      const outcome = Effect.runSync(Effect.result(node(name, args) as Effect.Effect<unknown, unknown>))
      const { term, guard } = pattern(Result.isSuccess(outcome) ? outcome.success : outcome.failure, false)
      const arm = Result.isSuccess(outcome) ? `some (.ok ${term})` : `some (.error (.thrown (.fail ${term})))`
      return `#guard (match ${call(name, args)} with | some (.ok eff) => (match (eff ()).run with | ${arm} => ${guard} | _ => false) | _ => false)`
    }),
    ...VALUES.map(([name, args]) => {
      const { term, guard } = pattern(node(name, args), NILABLE_RESULT.has(name))
      return `#guard (match ${call(name, args)} with | some (.ok ${term}) => ${guard} | _ => false)`
    }),
  ]
  const outcome = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
  expect(outcome.output).toBe("")
  expect(outcome.status).toBe(0)
})
