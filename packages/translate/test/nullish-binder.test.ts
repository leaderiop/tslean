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

/** T-P2-116: the binder of every emitted `match … with | some <binder> =>` arm is a fresh name of the declaration's
 * supply (`ctx.names.fresh`), never the fixed `v` it used to be. With the fixed `v`, a source with a mutable local
 * named `v` emitted `let mut v := …` and then a `| some v =>` arm, and Lean rejected the module (`mutable variable `v`
 * cannot be shadowed`); in a pure term, an arm whose body mentioned a source `v` would have read the binder instead.
 *
 * One probe per emission site a source reaches: `a ?? b` with a fallible right operand (`expr.ts` `case "logic"`), the
 * truthiness of an option (`truthiness`; `o || p` landed at an option also tests `o` there), a value-returning `||` over
 * an option left operand landed at a non-optional result (`landedTest`'s `inOption`: `o || 5`), a template
 * literal over an option (`stringPart`) and a spread of an optional key over an earlier source (`convert.ts`
 * `spreadReadAt`). Each is extracted by the front-end, translated, and run in the real Lean compiler against a fresh
 * Node run of the same TypeScript. */

const DIR = "packages/translate/test/fixtures/nullish-binder"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const id = (name: string): string => `v:${REL}#${name}`

type Fn = (...args: unknown[]) => unknown

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
const str = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`
const optNum = (v: number | undefined): string => (v === undefined ? "none" : `(some ${num(v)})`)
const opt = (o: { readonly n?: number; readonly k: number }): string => `({ n := ${optNum(o.n)}, k := ${num(o.k)} } : Record_Opt)`

interface Probe {
  /** The Lean arguments of one call. */
  readonly args: (args: readonly unknown[]) => string
  /** The Lean test of the `.ok` value against Node's value. */
  readonly ok: (node: unknown) => string
  /** The error type is fixed by the declaration (it throws a declared record), not generic. */
  readonly fixedError?: true
}

const PROBES: Readonly<Record<string, Probe>> = {
  plainNullish: { args: ([x]) => num(x as number), ok: (n) => `decide (v = ${num(n as number)})`, fixedError: true },
  optTruthy: { args: ([o]) => optNum(o as number | undefined), ok: (n) => `decide (v = ${num(n as number)})` },
  optOr: { args: ([o, p]) => `${optNum(o as number | undefined)} ${optNum(p as number | undefined)}`, ok: (n) => `decide (v = ${optNum(n as number | undefined)})` },
  optOrNum: { args: ([o]) => optNum(o as number | undefined), ok: (n) => `decide (v = ${num(n as number)})` },
  optTemplate: { args: ([o]) => optNum(o as number | undefined), ok: (s) => `decide (v = ${str(s as string)})` },
  optSpread: {
    args: ([a, o]) => `${opt(a as { n?: number; k: number })} ${opt(o as { n?: number; k: number })}`,
    ok: (r) => {
      const m = r as { readonly n?: number; readonly k: number }
      return `decide (v.n = ${optNum(m.n)}) && decide (v.k = ${num(m.k)})`
    },
  },
}

const ROWS: readonly { readonly fn: keyof typeof PROBES & string; readonly args: readonly unknown[] }[] = [
  // `v ?? failNum()`: the right operand runs (and throws) only when `v` is `undefined`.
  { fn: "plainNullish", args: [3] },
  { fn: "plainNullish", args: [-1] },
  { fn: "plainNullish", args: [0] },
  // `o ? 10 : 20`: `0` and `NaN` are falsy, `undefined` is.
  { fn: "optTruthy", args: [5] },
  { fn: "optTruthy", args: [0] },
  { fn: "optTruthy", args: [Number.NaN] },
  { fn: "optTruthy", args: [undefined] },
  // `o || p`: `o` when truthy, else `p`.
  { fn: "optOr", args: [4, 9] },
  { fn: "optOr", args: [0, 9] },
  { fn: "optOr", args: [undefined, 9] },
  { fn: "optOr", args: [undefined, undefined] },
  // `o || 5` at `number`: the payload of `o` when truthy, else `5` (`0` and `NaN` are falsy).
  { fn: "optOrNum", args: [4] },
  { fn: "optOrNum", args: [0] },
  { fn: "optOrNum", args: [Number.NaN] },
  { fn: "optOrNum", args: [undefined] },
  // `${o}!`: `undefined` stringifies as "undefined".
  { fn: "optTemplate", args: [7] },
  { fn: "optTemplate", args: [undefined] },
  // `{ ...a, ...o, k: v }`: `o.n` when present, else `a.n`.
  // `o.n` is 7, not the final source `v` (2): a payload read as the local `v` gives a different record.
  { fn: "optSpread", args: [{ n: 1, k: 0 }, { n: 7, k: 0 }] },
  { fn: "optSpread", args: [{ n: 1, k: 0 }, { k: 0 }] },
  { fn: "optSpread", args: [{ k: 0 }, { k: 0 }] },
]

function guardFor(row: (typeof ROWS)[number], f: Fn): string {
  const probe = PROBES[row.fn] as Probe
  const call = `(${row.fn}${probe.fixedError ? "" : " (ε := Empty)"} ${probe.args(row.args)})`
  const shown = JSON.stringify(row.args, (_k, v) => (v === undefined ? "undefined" : Number.isNaN(v) ? "NaN" : v))
  let outcome: { readonly threw: true } | { readonly value: unknown }
  try {
    outcome = { value: f(...row.args) }
  } catch {
    outcome = { threw: true }
  }
  if ("threw" in outcome) return `-- ${row.fn}(${shown}) — Node: throws\n#guard (match ${call}.run with | some (.error _) => true | _ => false)`
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(outcome.value) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => ${probe.ok(outcome.value)} | _ => false)`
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

describe("every `match … | some <binder>` arm binds a fresh name: a source local `v` is never shadowed (T-P2-116)", () => {
  it("every probe is extracted and emitted, and keeps its mutable source local `v`", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    const emitted = moduleText(mod).join("\n")
    for (const name of Object.keys(PROBES)) {
      expect({ name, extraction: outcomes.find((o) => o.decl === id(name))?.status, translation: translation.declarations.get(id(name))?.status }).toEqual({ name, extraction: "extracted", translation: "emitted" })
      expect(body(emitted, name), name).toContain("let mut v :=")
    }
  })

  it("no emitted arm binds `some v`; each probe's arm (or, for a truthiness test, its `Option.any` binder, T-P2-117) binds a fresh `present_<n>`", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/\|\s*some v\b/)
    expect(emitted).not.toMatch(/\bfun v =>/)
    for (const name of Object.keys(PROBES)) expect(body(emitted, name), name).toMatch(/\| some present_\d+ =>|_root_\.Option\.any \(fun \(present_\d+ : [^\n]+?\) =>/)
  })

  it("every probe elaborates and agrees with Node in the real Lean compiler", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node (`plainNullish(3)` is 5, not 6) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const result = await lean(program(mod, [`#guard (match (plainNullish ${num(3)}).run with | some (.ok v) => decide (v = ${num(6)}) | _ => false)`]))
    expectRejected(result, FALSE_GUARD)
  })
})
