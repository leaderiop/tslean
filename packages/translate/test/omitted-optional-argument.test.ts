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

/** T-FLOW-27 (C01.21, D-02 Decision 6): a call that omits a trailing optional parameter (`optParam(n)` for
 * `(n: number, g?: Fn)`, `optNum(n)` for `(n: number, k?: number)`) passes the absent value `none` for it, padded from
 * the callee's declared signature. It used to be emitted as a short application (`optParam n`), a partial application
 * Lean rejects (`Type mismatch: … has type Option (…) → JsResult …`) while `translate()` reported it `emitted`. Every
 * probe is extracted by the front end, translated, and `#guard`-evaluated in the real Lean compiler against a fresh
 * Node run of the same TypeScript. */

const DIR = "packages/translate/test/fixtures/omitted-optional-argument"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "number") return num(v)
  if (typeof v === "string") return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
  throw new Error(`no Lean term for ${String(v)}`)
}

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const ROWS: readonly Row[] = [
  // a function-typed optional: omitted, present, explicit `undefined`
  ...[3, 0, -7].flatMap((n) => ["callOmit", "callPresent", "callUndefined"].map((fn) => ({ fn, args: [n] }))),
  // a plain optional: omitted, present, explicit `undefined`
  ...[3, 0, -7].flatMap((n) => ["numOmit", "numPresent", "numUndefined"].map((fn) => ({ fn, args: [n] }))),
  // two trailing optionals: none given, the first given, both given, the first explicitly `undefined`
  ...[2, -1].flatMap((n) => ["twoNone", "twoFirst", "twoBoth", "twoSkip"].map((fn) => ({ fn, args: [n] }))),
  // a local lambda callee (omitted and present in one body)
  ...[5, 0].map((n) => ({ fn: "localCallee", args: [n] })),
  // a recursive group (the mutual call omits it) and a self-recursive callee (the call of itself omits it)
  ...[0, 1, 2, 5].map((n) => ({ fn: "recStart", args: [n] })),
  // (an entry point called from Lean passes every parameter: `countdown(n, undefined)`)
  ...[0, 1, 4].map((n) => ({ fn: "countdown", args: [n, undefined] })),
  // only an optional parameter, no argument given: a local lambda and a module function
  ...[3, 0].map((n) => ({ fn: "zeroArgs", args: [n] })),
  // an Option-typed callee (a narrowed optional function parameter) whose own trailing optional the call omits
  ...[3, 0, -7].flatMap((n) => ["callOptG", "callOptGOmit"].map((fn) => ({ fn, args: [n] }))),
  // text
  { fn: "greetOmit", args: ["ada"] },
  { fn: "greetPresent", args: ["ada"] },
]

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(term).join(" ")})`
  const v = f(...row.args)
  return `-- ${row.fn}(${JSON.stringify(row.args)}) — Node: ${JSON.stringify(v)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(v)}) | _ => false)`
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

/** `mod` with the arguments of every call in function `fn` cut to their first `keep`: hand-built TSIR that type-checked
 * TypeScript never produces when the parameter cut is not optional. */
function withArgsCut(mod: TsirModule, fn: string, keep: number): TsirModule {
  const copy = structuredClone(mod) as unknown as { functions: { name: string; body: unknown }[] }
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit)
    if (node === null || typeof node !== "object") return
    const record = node as Record<string, unknown>
    if (record["k"] === "call" && Array.isArray(record["args"])) record["args"] = (record["args"] as unknown[]).slice(0, keep)
    Object.values(record).forEach(visit)
  }
  visit(copy.functions.find((f) => f.name === fn)!.body)
  return copy as unknown as TsirModule
}

const id = (name: string): string => `v:${REL}#${name}`

describe("a call that omits a trailing optional parameter passes `none` for it (T-FLOW-27)", () => {
  it("every declaration of the fixture is extracted and emitted", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) {
      expect({ decl: o.decl, extraction: o.status }).toEqual({ decl: o.decl, extraction: "extracted" })
      expect({ decl: o.decl, translation: translation.declarations.get(o.decl)?.status }).toEqual({ decl: o.decl, translation: "emitted" })
    }
  })

  it("every row agrees with Node in the real Lean compiler: omitted, present and explicit `undefined`", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the omitted parameters are `none`, after the given arguments, one per omitted parameter", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    const q = (name: string): string => `[\\w.]*\\.${name}`
    expect(bodyOf(emitted, "callOmit")).toMatch(new RegExp(String.raw`← ${q("optParam")} n none\n`))
    expect(bodyOf(emitted, "numOmit")).toMatch(new RegExp(String.raw`← ${q("optNum")} n none\n`))
    expect(bodyOf(emitted, "twoNone")).toMatch(new RegExp(String.raw`← ${q("two")} n none none\n`))
    expect(bodyOf(emitted, "twoFirst")).toMatch(new RegExp(String.raw`← ${q("two")} n \(some \(TsLean\.JsNum\.int 10\)\) none\n`))
    expect(bodyOf(emitted, "greetOmit")).toMatch(new RegExp(String.raw`← ${q("greet")} name none\n`))
    expect(bodyOf(emitted, "oddSteps")).toMatch(new RegExp(String.raw`← ${q("evenSteps")} sub_\d+ none\n`))
    expect(bodyOf(emitted, "countdown")).toMatch(new RegExp(String.raw`← ${q("countdown")} \(TsLean\.JsNum\.int 0\) none\n`))
    expect(bodyOf(emitted, "localCallee")).toMatch(/← f n none\n/)
    // An Option-typed callee: `g` narrowed from `Option (…)`, padded from the signature under the `Option` layer.
    expect(bodyOf(emitted, "optG")).toMatch(/g_some_\d+ n none\n/)
    // No argument at all: `none`, never the `()` of a local callee of no parameter.
    expect(bodyOf(emitted, "zeroArgs")).toMatch(/← f none\n/)
    expect(bodyOf(emitted, "zeroArgs")).toMatch(new RegExp(String.raw`← ${q("onlyOpt")} none\n`))
    expect(bodyOf(emitted, "zeroArgs")).not.toContain("f ()")
    // A call that passes every parameter is unchanged: no padding.
    expect(bodyOf(emitted, "callUndefined")).toMatch(new RegExp(String.raw`← ${q("optParam")} n none\n`))
    expect(bodyOf(emitted, "twoBoth")).not.toMatch(/ none\n/)
    expect(bodyOf(emitted, "numPresent")).not.toContain("none")
  })

  it("a call that omits a parameter that is not optional is refused with a located code, never a short application", async () => {
    const { mod } = await extracted()
    // `callPresent` calls `optParam(n, …)`: cut to no argument, it omits `n: number` (not optional).
    const cut = translate([withArgsCut(mod, "callPresent", 0)])
    const refused = cut.declarations.get(id("callPresent")) as { status: string; code?: string; detail?: string; message?: string } | undefined
    expect(refused?.status).toBe("refused")
    expect(refused?.code).toBe("TSL-E500")
    expect(JSON.stringify(refused)).toContain("omits its parameter 1 of 2, which is not optional")
    // Cut to one argument it omits only `g?` (optional): emitted with `none`, as `callOmit` is.
    const one = translate([withArgsCut(mod, "callPresent", 1)])
    expect(one.declarations.get(id("callPresent"))?.status).toBe("emitted")
  })

  it("control: a guard asserting a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (numOmit (ε := Empty) (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 8) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})
