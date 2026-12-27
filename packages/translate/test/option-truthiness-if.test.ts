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

/** T-P2-117: the truthiness of an option was a `match` whose `some` arm held the payload's test, itself a `match` for a
 * number (`match o with | some p => (match p with | .int 0 => false | .nan => false | _ => true) | none => false`). As
 * the condition of an emitted `if`, after the same mutable had been reassigned (`q := some …`), Lean rejected it
 * (`has type Bool but is expected to have type Prop`): `q || 5` at `number` over an optional `q` (a fallible `getDM`,
 * so the monadic `let or_N : <T> ← if <test> then do … else do …`, typed since T-P6-64), and also an `if (q)` statement and `q ? a : b`. The
 * option's test is now `_root_.Option.any (fun (p : T) => <payload test>) o` (`expr.ts` `optionTest`), an application whose
 * `Bool` type comes from its head, with no `match` nested in a `match` arm.
 *
 * The probes are the task's repro (`reassignedOr`), the T-P0-61 form `q ??= 7; q ||= 5` (`assignOr`), the same `||`
 * without the reassignment (`plainOr`, which elaborated before), an `if` statement, a pure and a monadic `? :`, and
 * `!q`. Each is extracted by the front-end, translated, and run in the real Lean compiler against a fresh Node run of
 * the same TypeScript, at a present, an absent, a `0` and a `NaN` operand. */

const DIR = "packages/translate/test/fixtures/option-truthiness-if"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const id = (name: string): string => `v:${REL}#${name}`

type Fn = (...args: unknown[]) => unknown

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
const nums = (vs: readonly number[]): string => `[${vs.map(num).join(", ")}]`
const bools = (vs: readonly boolean[]): string => `[${vs.join(", ")}]`

interface Probe {
  /** The Lean arguments after `(x, present)`. */
  readonly extra: string
  /** The JavaScript arguments after `(x, present)`. */
  readonly extraJs: readonly unknown[]
  /** The Lean list literal of Node's value. */
  readonly list: (node: unknown) => string
}

const numList: Probe = { extra: "", extraJs: [], list: (v) => nums(v as number[]) }
const PROBES: Readonly<Record<string, Probe>> = {
  reassignedOr: numList,
  assignOr: numList,
  plainOr: numList,
  reassignedIf: numList,
  reassignedTernary: numList,
  reassignedTernaryM: { extra: ` ${nums([9])}`, extraJs: [[9]], list: (v) => nums(v as number[]) },
  reassignedNot: { extra: "", extraJs: [], list: (v) => bools(v as boolean[]) },
}

/** Every probe at `(x, present)`: present and truthy, present `0`, present `NaN`, absent. */
const ARGS: readonly (readonly [number, boolean])[] = [
  [3, true],
  [0, true],
  [Number.NaN, true],
  [3, false],
]

function guardFor(fn: string, args: readonly [number, boolean], f: Fn): string {
  const probe = PROBES[fn] as Probe
  const call = `(${fn} (ε := Empty) ${num(args[0])} ${args[1]}${probe.extra})`
  const shown = `${Number.isNaN(args[0]) ? "NaN" : args[0]}, ${args[1]}`
  const value = f(...args, ...probe.extraJs)
  return `-- ${fn}(${shown}) — Node: ${JSON.stringify(value)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${probe.list(value)}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes: outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)) }
}

const program = (mod: TsirModule, guards: readonly string[]): string => [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")

/** The body of `def <name>` in the emitted text. */
function body(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  const next = emitted.indexOf("\ndef ", start + 1)
  const end = emitted.indexOf("\nend ", start + 1)
  const stop = next === -1 ? end : end === -1 ? next : Math.min(next, end)
  return emitted.slice(start, stop === -1 ? undefined : stop)
}

describe("an option's truthiness test is a well-typed `if` condition after a `some`-reassignment (T-P2-117)", () => {
  it("every probe is extracted and emitted", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const name of Object.keys(PROBES)) {
      expect({ name, extraction: outcomes.find((o) => o.decl === id(name))?.status, translation: translation.declarations.get(id(name))?.status }).toEqual({ name, extraction: "extracted", translation: "emitted" })
    }
  })

  it("each probe's option test is `_root_.Option.any` over the payload's test, never a `match` nested in a `some` arm", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const test = (term: string): string => `\\(_root_\\.Option\\.any \\(fun \\(present_\\d+ : TsLean\\.JsNum\\) => \\(match present_\\d+ with \\| TsLean\\.JsNum\\.int 0 => false \\| TsLean\\.JsNum\\.nan => false \\| _ => true\\)\\) ${term}\\)`
    for (const name of ["reassignedOr", "assignOr", "plainOr"]) {
      expect(body(emitted, name), name).toMatch(new RegExp(`let or_\\d+ : TsLean\\.JsNum ← if ${test("or_l_\\d+")} then do`))
    }
    expect(body(emitted, "reassignedIf")).toMatch(new RegExp(`\\n\\s+if ${test("q")} then\\n`))
    expect(body(emitted, "reassignedTernary")).toMatch(new RegExp(`:= \\(if ${test("q")} then \\(TsLean\\.JsNum\\.int 1\\) else`))
    expect(body(emitted, "reassignedTernaryM")).toMatch(new RegExp(`let cond_\\d+ ← if ${test("q")} then do`))
    expect(body(emitted, "reassignedNot")).toMatch(new RegExp(`\\(!${test("q")}\\)`))
    // The repro's reassignment (the `some`-wrapped nullish value), and no option test left as a nested `match`.
    expect(body(emitted, "reassignedOr")).toContain("q := (some (TsLean.Logic.nullish q")
    expect(emitted).not.toMatch(/\| some present_\d+ =>/)
  })

  it("every probe elaborates and agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = Object.keys(PROBES).flatMap((fn) => ARGS.map((args) => guardFor(fn, args, exports[fn] as Fn)))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node (`reassignedOr(3, false)` is [7], not [5]) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const result = await lean(program(mod, [`#guard (match (reassignedOr (ε := Empty) ${num(3)} false).run with | some (.ok v) => decide (v = ${nums([5])}) | _ => false)`]))
    expectRejected(result, FALSE_GUARD)
  })
})
