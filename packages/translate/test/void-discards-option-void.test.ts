import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const codec = valueCodec(typeTable([]))

/** T-FLOW-28 (C01.22, D-02 Decision 6): a function whose declared result is `void` may return the value of an optional
 * void call (`(cb?: () => void): void => cb?.()`, `{ return cb?.() }`). TypeScript accepts it, and no caller can read
 * the value of a `void` result, so the catalogue converts `void | undefined` to `void` by discarding it. The rule is for
 * a `void` TARGET only: `void | undefined` into a number (or an option of one) stays refused, `TSL-E512`.
 *
 * Every entry point is extracted, translated and run in the real Lean compiler against a fresh Node run of the same
 * TypeScript, with the callee present (it runs: its throw is compared) and absent (nothing runs). */

const DIR = "packages/translate/test/fixtures/void-discards-option-void"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")

interface Row {
  readonly fn: string
  readonly args: readonly number[]
}

const ROWS: readonly Row[] = [
  // the two shapes of the finding, and the union spelling; present (0 runs and returns, 5 runs and throws) and absent
  ...["expr", "block", "union", "declaredCallback", "inferredCallback"].flatMap((stem) => [
    { fn: `${stem}Present`, args: [0] },
    { fn: `${stem}Present`, args: [5] },
    { fn: `${stem}Absent`, args: [5] },
  ]),
  // a loop: the void function called once per iteration (the present callee runs; its throw stops the loop), the callee
  // present at one iteration only, and `return cb?.()` from inside a loop
  { fn: "loopPresent", args: [0] },
  { fn: "loopPresent", args: [3] },
  { fn: "loopThrows", args: [0] },
  { fn: "loopThrows", args: [2] },
  { fn: "loopAbsent", args: [3] },
  { fn: "loopAt", args: [2] },
  { fn: "loopAt", args: [5] },
  { fn: "returnInLoopPresent", args: [1] },
  { fn: "returnInLoopPresent", args: [4] },
  { fn: "returnInLoopAbsent", args: [4] },
  // a `try` around the call (the present callee's throw is caught), and `return cb?.()` inside a `try … finally`
  { fn: "tryPresent", args: [0] },
  { fn: "tryPresent", args: [4] },
  { fn: "tryAbsent", args: [4] },
  { fn: "returnInTryPresent", args: [0] },
  { fn: "returnInTryPresent", args: [6] },
  { fn: "returnInTryAbsent", args: [6] },
]

function run(f: Fn, args: readonly unknown[]): { readonly threw: true; readonly value: unknown } | { readonly value: unknown } {
  try {
    return { value: f(...args) }
  } catch (error) {
    return { threw: true, value: error }
  }
}

function guardFor(row: Row, f: Fn, generic: ReadonlySet<string>): string {
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => num(a)).join(" ")})`
  const outcome = run(f, row.args)
  const shown = JSON.stringify(row.args)
  if ("threw" in outcome) {
    const json = JSON.stringify(toJson(codec.encodeUntyped(outcome.value)))
    return `-- ${row.fn}(${shown}) — Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`
  }
  const v = outcome.value as number
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(v)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(v)}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

/** The Lean text of the module: the header (the fixture reads no external), the emitted module, the guards. */
function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

const id = (name: string): string => `v:${REL}#${name}`

/** The body of `def <name> ` in the emitted module (to the next `def`). */
function bodyOf(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  expect(start, `def ${name}`).toBeGreaterThanOrEqual(0)
  const next = emitted.indexOf("\ndef ", start + 1)
  return emitted.slice(start, next === -1 ? undefined : next)
}

/** The module with the declared result of `name` replaced by `result` (a TSIR the checker would not produce, to reach
 * the conversion at a non-`void` target with the same body). */
function withResult(mod: TsirModule, name: string, result: TsirType): TsirModule {
  return { ...mod, functions: mod.functions.map((f): TsirFunction => (f.name === name ? { ...f, result } : f)) }
}

describe("a function declared void discards the value of an optional void call (T-FLOW-28)", () => {
  it("every declaration of the fixture is extracted and emitted, the two shapes of the finding with the result JsVoid", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) {
      const name = o.decl.split("#")[1]!
      expect({ name, extraction: o.status }).toEqual({ name, extraction: "extracted" })
      const t = translation.declarations.get(o.decl) as { status: string; code?: string; detail?: string } | undefined
      expect({ name, translation: t?.status, code: t?.code }).toEqual({ name, translation: "emitted", code: undefined })
    }
    const emitted = moduleText(mod).join("\n")
    for (const name of ["exprBody", "blockBody", "unionParam", "returnInLoop", "returnInTry"]) {
      // What the callback gives may be any value (T-P6-262).
      expect(bodyOf(emitted, name), name).toMatch(/\) : TsLean\.JsResult \S+ TsLean\.JsVoid :=/)
      // The value of the optional call is dropped, the callee absent or not (T-P6-155); the call itself is a binding, and stays.
      expect(bodyOf(emitted, name), name).toMatch(/if \(cb\)\.isNone then do\s+pure TsLean\.JsVoid\.dropped\s+else do\s+let cb_some_\d+ ← [^\n]*\s+let cb_\d+ ← cb_some_\d+ \(\)/)
    }
  })

  it("every entry point agrees with Node in the real Lean compiler, the callee present (it runs, its throw agrees) and absent", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(f.id as string) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn, generic))
    // Every entry point (a `…Present`, `…Absent` or `…Throws` export) has a row.
    const entries = Object.keys(exports).filter((n) => /(Present|Absent|Throws|At)$/.test(n))
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(entries))
    // The rows include a throw of the present callee and a run where it returns, for each shape.
    expect(guards.filter((g) => g.includes("Node throws")).length).toBeGreaterThanOrEqual(9)
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that asserts a wrong value (the callee not run when present, run when absent) is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    // exprPresent 5 throws 5 in Node (the callee ran); asserting it returns 15 is the callee skipped.
    const skipped = `#guard (match (exprPresent ${num(5)}).run with | some (.ok v) => decide (v = ${num(15)}) | _ => false)`
    // loopAbsent 3 returns 4 in Node; asserting a throw is a callee run where there is none.
    const ranAbsent = `#guard (match (loopAbsent (ε := Empty) ${num(3)}).run with | some (.error _) => true | _ => false)`
    for (const wrong of [skipped, ranAbsent]) {
      const result = await lean(program(mod, [wrong]))
      expectRejected(result, FALSE_GUARD, { about: wrong })
    }
  })

  it("the rule is for a void target only: the same body at a number or a string result is refused TSL-E512", async () => {
    const { mod } = await extracted()
    for (const result of [{ k: "num" }, { k: "str" }] as const) {
      for (const name of ["exprBody", "blockBody"]) {
        const t = translate([withResult(mod, name, result as TsirType)]).declarations.get(id(name)) as { status: string; code?: string; detail?: string }
        expect({ name, status: t.status, code: t.code }).toEqual({ name, status: "refused", code: "TSL-E512" })
        expect(t.detail, name).toMatch(/ at body\[0\]\.value(\.else)?: void → (num|str) has no conversion: a `void` may be any value$/)
      }
    }
    // ... and at `void` it is emitted (the same module, unchanged).
    expect(translate([mod]).declarations.get(id("exprBody"))).toMatchObject({ status: "emitted" })
  })
})
