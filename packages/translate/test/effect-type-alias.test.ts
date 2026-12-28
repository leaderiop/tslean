import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { Effect, Option, Result } from "effect"
import { expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num, stringTerm as str } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-237: a function that names an `Effect`, a `Result` or an `Option` by an alias computes in Lean what it does in Node, also
 * where the library's type stands beside a nil of the program (`OS | undefined`: `undefined` is not `Option.none()`). */

const INPUT = "packages/translate/test/fixtures/effect-type-alias/input.ts"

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

/** The nil of the program, at a type that holds it, and `Option.none()`, at the library's type. */
const NONE = { term: "none", guard: "true" }

/** The Lean pattern of Node's answer. `nil` is the nil that the result's type holds beside the library's value, if there is one:
 * then the library's value is `some` of it, and `Option.none()` is not that nil. */
function pattern(value: unknown, nil?: "undef" | "null"): { readonly term: string; readonly guard: string } {
  if (value === undefined || value === null) {
    if (nil !== (value === undefined ? "undef" : "null")) throw new Error(`the result's type does not hold ${String(value)}`)
    return NONE
  }
  if (typeof value === "string") return { term: "v", guard: `decide (v = ${str(value)})` }
  if (typeof value === "number") return { term: "v", guard: `decide (v = ${num(value)})` }
  if (typeof value === "boolean") return { term: String(value), guard: "true" }
  if (typeof value === "object" && "_tag" in value && "n" in value) return { term: "v", guard: `decide (v._tag = ${str(value._tag as string)} ∧ v.n = ${num(value.n as number)})` }
  const inner = Option.isOption(value)
    ? Option.isNone(value) ? NONE : { ...pattern(value.value), term: "(some v)" }
    : Result.isResult(value)
      ? Result.isSuccess(value) ? { ...pattern(value.success), term: "(.right v)" } : { ...pattern(value.failure), term: "(.left v)" }
      : undefined
  if (inner === undefined) throw new Error("no Lean pattern for the value")
  return nil !== undefined ? { ...inner, term: `(some ${inner.term})` } : inner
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
  const nilOf = (name: string): "undef" | "null" | undefined => {
    const { result } = mod.functions.find((f) => f.name === name)!
    if (result.k !== "option") return undefined
    if (result.none !== "undef" && result.none !== "null") throw new Error(`${name} gives either nil`)
    return result.none
  }
  expect(names.filter((name) => nilOf(name) !== undefined)).toEqual(["first"])
  const guards = [
    ...COMPUTATIONS.map(([name, args]) => {
      const outcome = Effect.runSync(Effect.result(node(name, args) as Effect.Effect<unknown, unknown>))
      const { term, guard } = pattern(Result.isSuccess(outcome) ? outcome.success : outcome.failure)
      const arm = Result.isSuccess(outcome) ? `some (.ok ${term})` : `some (.error (.thrown (.fail ${term})))`
      return `#guard (match ${call(name, args)} with | some (.ok eff) => (match (eff ()).run with | ${arm} => ${guard} | _ => false) | _ => false)`
    }),
    ...VALUES.map(([name, args]) => {
      const { term, guard } = pattern(node(name, args), nilOf(name))
      return `#guard (match ${call(name, args)} with | some (.ok ${term}) => ${guard} | _ => false)`
    }),
  ]
  const outcome = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
  expect(outcome.output).toBe("")
  expect(outcome.status).toBe(0)
})
