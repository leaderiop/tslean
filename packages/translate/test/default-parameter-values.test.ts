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

/** T-P6-31: a parameter with a default value (`x: T = e`) is a `T | undefined` parameter whose body binding is
 * `x' ?? e`, `e` evaluated at each call after the parameters before it. The translator needs no new calling convention:
 * a call that omits the argument passes `none`, padded from the callee's signature as for `x?: T` (T-FLOW-27), and an
 * explicit `undefined` is `none` too. Every probe of the shared fixture (`packages/front/test/fixtures/
 * default-parameter-values/input.ts`) is extracted by the front end, translated, and `#guard`-evaluated in the real
 * Lean compiler against a fresh Node run of the same TypeScript. */

const DIR = "packages/front/test/fixtures/default-parameter-values"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "number") return num(v)
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  if (typeof v === "boolean") return v ? "true" : "false"
  throw new Error(`no Lean term for ${String(v)}`)
}
/** An argument at a `T | undefined` parameter: `some v`, or `none` for `undefined`. */
const optTerm = (v: unknown): string => (v === undefined ? "none" : `(some ${term(v)})`)

interface Row {
  readonly fn: string
  /** One Lean term builder per argument (a plain value or an option). */
  readonly args: readonly (readonly [unknown, "plain" | "opt"])[]
}

const plain = (v: unknown) => [v, "plain"] as const
const opt = (v: unknown) => [v, "opt"] as const

const ROWS: readonly Row[] = [
  // called from Lean with every parameter: the default taken (`none`) and not taken (`some`)
  ...[3, 0, -7].flatMap((n) => [
    { fn: "inc", args: [plain(n), opt(undefined)] },
    { fn: "inc", args: [plain(n), opt(4)] },
    { fn: "width", args: [plain(n), opt(undefined)] },
    { fn: "width", args: [plain(n), opt(n + 2)] },
    { fn: "scale", args: [plain(n), opt(undefined)] },
    { fn: "scale", args: [plain(n), opt(5)] },
    { fn: "flag", args: [plain(n), opt(undefined)] },
    { fn: "flag", args: [plain(n), opt(true)] },
  ]),
  { fn: "pair", args: [opt(undefined), opt(undefined)] },
  { fn: "pair", args: [opt(5), opt(undefined)] },
  { fn: "pair", args: [opt(undefined), opt(1)] },
  { fn: "pair", args: [opt(4), opt(9)] },
  { fn: "optTyped", args: [opt(undefined)] },
  { fn: "optTyped", args: [opt(10)] },
  { fn: "countdown", args: [opt(undefined)] },
  { fn: "countdown", args: [opt(5)] },
  { fn: "greet", args: [opt(undefined)] },
  { fn: "greet", args: [opt("ada")] },
  { fn: "compareLists", args: [opt(undefined), opt(undefined)] },
  // callers in TypeScript: an omitted argument, an explicit `undefined`, a given one
  ...[3, 0, -7].flatMap((n) => ["incOmit", "incUndefined", "incGiven", "widthOmit", "pairFirst", "pairSkip", "needGiven", "needOmitted", "seedOmit", "scaleOmit", "localDefault", "localBlockDefault", "flagOmit"].map((fn) => ({ fn, args: [plain(n)] }))),
  { fn: "pairNone", args: [] },
  ...[3, 0, -7].map((n) => ({ fn: "localOrderDefault", args: [plain(n), plain(2)] })),
  ...[3, 0, -7].flatMap((n) => [{ fn: "maybeDefault", args: [plain(n), opt(undefined)] }, { fn: "maybeDefault", args: [plain(n), opt(9)] }, { fn: "maybeDefaultOmit", args: [plain(n)] }, { fn: "thisDefault", args: [plain(n), opt(undefined)] }, { fn: "thisDefaultOmit", args: [plain(n)] }, { fn: "fnExprDefault", args: [plain(n)] }]),
  ...[3, 0, -7].flatMap((n) => [{ fn: "above", args: [plain(n), opt(undefined)] }, { fn: "above", args: [plain(n), opt(2)] }, { fn: "aboveOmit", args: [plain(n)] }]),
  // the initializer is `undefined` itself: the binding stays `T | undefined` (review F2)
  { fn: "revUndef", args: [opt(undefined)] },
  ...[3, 0, -7].map((n) => ({ fn: "revUndef", args: [opt(n)] })),
  { fn: "revUndefOmit", args: [] },
  { fn: "restDefaultOmit", args: [] },
  ...[3, 0, -7].map((n) => ({ fn: "restDefaultGiven", args: [plain(n)] })),
  { fn: "compareOmit", args: [] },
  { fn: "greetOmit", args: [] },
]

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""}${row.args.map(([v, kind]) => ` ${kind === "opt" ? optTerm(v) : term(v)}`).join("")})`
  const v = f(...row.args.map(([value]) => value))
  return `-- ${row.fn}(${row.args.map(([value]) => JSON.stringify(value) ?? "undefined").join(", ")}) — Node: ${JSON.stringify(v)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(v)}) | _ => false)`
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

describe("a parameter with a default value is `T | undefined` at the call and `x' ?? e` in the body (T-P6-31)", () => {
  it("every declaration of the fixture is extracted and emitted", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) {
      expect({ decl: o.decl, extraction: o.status }).toEqual({ decl: o.decl, extraction: "extracted" })
      expect({ decl: o.decl, translation: translation.declarations.get(o.decl)?.status }).toEqual({ decl: o.decl, translation: "emitted" })
    }
  })

  it("every row agrees with Node in the real Lean compiler: default taken, not taken, omitted, explicit `undefined`", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("an omitted argument is padded `none` from the signature, and an explicit `undefined` is `none`", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const q = (name: string): string => `[\\w.]*\\.${name}`
    expect(bodyOf(emitted, "incOmit")).toMatch(new RegExp(String.raw`${q("inc")} x none\b`))
    expect(bodyOf(emitted, "incUndefined")).toMatch(new RegExp(String.raw`${q("inc")} x none\b`))
    expect(bodyOf(emitted, "pairNone")).toMatch(new RegExp(String.raw`${q("pair")} none none\b`))
    expect(bodyOf(emitted, "localDefault")).toMatch(/\bf none\b/)
  })

  it("control: a guard asserting a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    // `inc 3 none` is 4 (the default 1 taken); asserting 3 (the default dropped) must fail.
    const wrong = "#guard (match (inc (ε := Empty) (TsLean.JsNum.int 3) none).run with | some (.ok v) => decide (v = TsLean.JsNum.int 3) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})
