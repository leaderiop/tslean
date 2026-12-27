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

/** T-OUT-14 (C10.11, D-05): a record literal whose lambda field (a multi-line `do` block) is followed by another
 * field. Lean reads the fields of `{ f := …, g := … }` with `sepByIndent`: every field after the first must start at a
 * column at least the first field's, so a field written after the last line of a lambda's block parsed only when the
 * literal's prefix happened to be short (a local initialiser under a short name, a `return`). Such a literal is now
 * the constructor applied to named arguments, `(.mk (f := …) (g := …) : T)`, whose arguments carry no column rule;
 * a spread update applies one field per `with` layer. Every row is extracted, translated, and run in the real Lean
 * compiler against a fresh Node run. */

const DIR = "packages/translate/test/fixtures/constant-record-lambda-field"
const REL = `${DIR}/input.ts`
const NS = `${prefixUnder(REL, DEFAULT_LEAN_ROOT)}.`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => (Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")
function term(v: unknown): string {
  if (typeof v === "number") return num(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** One entry point per position of the task's Why table, then the controls. */
const FAILED_BEFORE = [
  "constFirst", "constMiddle", "callArg", "nestedCallArg", "returnedCall", "concatArg", "mapArg", "arrayArg", "arrayLocal",
  "nestedArg", "nestedLocal", "condLocal", "condArg", "assignRhs", "twoArg", "spreadUpdate", "localInitLongName",
] as const
const CONTROLS = ["constLast", "localInit", "returnLiteral", "spreadSource", "tupleElement", "lambdaLast", "returnLambdaLast", "plainRecord"] as const
const ARGS = [3, 0, -2]

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
}

/** The text of `def <name> ` up to the next top-level line, with the module's namespace dropped. */
function defText(emitted: string, name: string): string {
  const lines = emitted.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`def ${name} `))
  expect(start, `def ${name}`).toBeGreaterThanOrEqual(0)
  const end = lines.findIndex((l, i) => i > start && /^(def|end|namespace|theorem) /.test(l))
  return lines.slice(start, end).join("\n").replaceAll(NS, "")
}

describe("a record literal with a lambda field followed by another field parses in every position (T-OUT-14)", () => {
  it("every declaration of the fixture is extracted and emitted", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const o of outcomes.filter((x) => x.decl.startsWith(`v:${REL}#`))) {
      expect({ decl: o.decl, extraction: o.status }).toEqual({ decl: o.decl, extraction: "extracted" })
      expect({ decl: o.decl, translation: translation.declarations.get(o.decl)?.status }).toEqual({ decl: o.decl, translation: "emitted" })
    }
  })

  it("a literal with a multi-line field before another field is the constructor applied to named arguments", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    // No line of the module holds a record field after the closing line of a lambda's block (the layout Lean rejected).
    expect(emitted).not.toMatch(/^\s+pure [^\n]*\), \w+ := /m)
    expect(defText(emitted, "FIRST")).toMatch(/^def FIRST : Record_Holder := \(\.mk \(g := \(fun \(x : TsLean\.JsNum\) => do\n/)
    expect(defText(emitted, "FIRST")).toMatch(/\) \(k := \(TsLean\.JsNum\.int 10\)\) : Record_Holder\)$/)
    expect(defText(emitted, "MIDDLE")).toMatch(/^def MIDDLE : Record_Triple := \(\.mk \(a := \(TsLean\.JsNum\.int 1\)\) \(g := /)
    // The nested record: both the inner and the outer literal (its `h` field is multi-line too).
    expect(defText(emitted, "nestedArg")).toContain("useOuter (.mk (h := (.mk (g := (fun")
    // The spread update: one field per `with` layer.
    expect(defText(emitted, "spreadUpdate")).toContain("let u := ({ ({ t with g := (fun (x : TsLean.JsNum) => do")
    expect(defText(emitted, "spreadUpdate")).toContain(") } : Record_Triple) with z := (TsLean.JsNum.int 4) } : Record_Triple)")
  })

  it("control: a literal whose multi-line field is last, or that has none, keeps its exact text", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    expect(defText(emitted, "LAST")).toBe(
      [
        "def LAST : Record_Last := ({ a := (TsLean.JsNum.int 4), z := (fun (x : TsLean.JsNum) => do",
        "    let sub_3 ← TsLean.JsNum.sub x (TsLean.JsNum.int 1)",
        "    pure sub_3) } : Record_Last)",
      ].join("\n"),
    )
    expect(defText(emitted, "makeLambdaLast")).toBe(
      [
        "def makeLambdaLast {ε : Type} (n : TsLean.JsNum) : TsLean.JsResult ε Record_Last :=",
        "  do",
        "    return ({ a := n, z := (fun (x : TsLean.JsNum) => do",
        "        let add_40 ← TsLean.JsNum.add x n",
        "        pure add_40) } : Record_Last)",
      ].join("\n"),
    )
    expect(defText(emitted, "plainRecord")).toBe(
      [
        "def plainRecord (n : TsLean.JsNum) : TsLean.JsResult TsLean.TslValue TsLean.JsNum :=",
        "  do",
        "    let o := ({ h := FIRST, z := n } : Record_Outer)",
        "    let useOuter_56 ← useOuter o n",
        "    return useOuter_56",
      ].join("\n"),
    )
  })

  it("every position elaborates in the real Lean compiler and agrees with Node", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const translation = translate([mod])
    const generic = new Set(mod.functions.filter((f) => (translation.declarations.get(`v:${REL}#${f.name}`) as { errorType?: string } | undefined)?.errorType === "generic").map((f) => f.name))
    const guards = [...FAILED_BEFORE, ...CONTROLS].flatMap((fn) =>
      ARGS.map((n) => {
        const value = (exports[fn] as Fn)(n)
        const call = `(${fn}${generic.has(fn) ? " (ε := Empty)" : ""} ${num(n)})`
        return `-- ${fn}(${n}) — Node: ${JSON.stringify(value)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(value)}) | _ => false)`
      }),
    )
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that asserts a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (callArg (TsLean.JsNum.int 3)).run with | some (.ok v) => decide (v = TsLean.JsNum.int 8) | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})
