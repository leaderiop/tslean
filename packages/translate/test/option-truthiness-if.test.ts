import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P2-117: the truthiness test of an option is a `Bool` term (`match o with | some p => … | none => false`). As the
 * condition of an emitted `if`, Lean has to coerce it to a `Prop` (`= true`), and it did not insert that coercion when
 * the same mutable had just been reassigned with a `some (TsLean.Logic.nullish …)` value: `a || 5` at `number` over an
 * optional `a` (a fallible `getDM`, so the monadic `let or_N ← if <test> then do … else do …`) failed to elaborate
 * (`has type Bool but is expected to have type Prop`). Every `if` condition the translator emits for a `Bool` test is
 * now explicit (`if (<test>) = true then`), so it never depends on the elaborator's coercion.
 *
 * The probes are the task's repro (`reassignedOr`), the T-P0-61 form `q ??= 7; q ||= 5` (`assignOr`), and the same `||`
 * without the reassignment (`plainOr`). Each is extracted by the front-end, translated, and run in the real Lean
 * compiler against a fresh Node run of the same TypeScript, at a present, an absent, a `0` and a `NaN` operand. */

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

const PROBES = ["reassignedOr", "assignOr", "plainOr"] as const

/** Every probe at `(x, present)`: present and truthy, present `0`, present `NaN`, absent. */
const ARGS: readonly (readonly [number, boolean])[] = [
  [3, true],
  [0, true],
  [Number.NaN, true],
  [3, false],
]

function guardFor(fn: string, args: readonly [number, boolean], f: Fn): string {
  const call = `(${fn} (ε := Empty) ${num(args[0])} ${args[1]})`
  const shown = `${Number.isNaN(args[0]) ? "NaN" : args[0]}, ${args[1]}`
  const value = f(...args) as number[]
  return `-- ${fn}(${shown}) — Node: ${JSON.stringify(value)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${nums(value)}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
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
    for (const name of PROBES) {
      expect({ name, extraction: outcomes.find((o) => o.decl === id(name))?.status, translation: translation.declarations.get(id(name))?.status }).toEqual({ name, extraction: "extracted", translation: "emitted" })
    }
  })

  it("each probe's `||` emits a monadic `if` whose condition is the option's test, compared with `true`", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    for (const name of PROBES) {
      expect(body(emitted, name), name).toMatch(/← if \(\(match or_l_\d+ with \| some present_\d+ => .* \| none => false\)\) = true then do/)
    }
    // The repro's reassignment is the `some`-wrapped nullish value that made Lean drop the coercion.
    expect(body(emitted, "reassignedOr")).toContain("TsLean.Logic.nullish")
  })

  it("every probe elaborates and agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = PROBES.flatMap((fn) => ARGS.map((args) => guardFor(fn, args, exports[fn] as Fn)))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node (`reassignedOr(3, false)` is [7], not [5]) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const result = await lean(program(mod, [`#guard (match (reassignedOr (ε := Empty) ${num(3)} false).run with | some (.ok v) => decide (v = ${nums([5])}) | _ => false)`]))
    expect(result.status).not.toBe(0)
  })
})
