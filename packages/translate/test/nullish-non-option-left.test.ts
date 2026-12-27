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

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-FLOW-25 (C01.19, D-02): `a ?? b` whose left operand is not an `Option` (its TSIR type `expr.l.type` is never
 * nullish: a `number`, a `string`, `a!`, `a as number`) lowers to the left operand itself. The right operand is dead
 * (ECMA-262 §13.13.2), so it is never emitted: a fallible right operand (an index read under `!` or `as`) cannot fail.
 * Before the change the form with a fallible right emitted `match a with | some v => …` on a non-option (ill-typed
 * Lean), and the form without bindings emitted `TsLean.Logic.nullish a (fun () => b)`, which has no `Nullish` instance
 * for a `JsNum`/`JsString` (ill-typed too). An option left operand keeps its `match` (the control row `optL`).
 *
 * Every probe is extracted by the front-end, translated, and run in the real Lean compiler against a fresh Node run of
 * the same TypeScript. The rows that say `lean: "error"` are the ASSUMED assertion violated (`a!` or `a as number` over
 * `undefined`, or `xs[i]!` out of range): Node continues and its value is recorded; Lean must not be `.ok`. */

const DIR = "packages/translate/test/fixtures/nullish-non-option-left"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}
function str(s: string): string {
  return `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`
}
function term(v: unknown): string {
  if (typeof v === "number") return num(v)
  if (typeof v === "string") return str(v)
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** Which parameters are `T | undefined` (an `Option` in Lean). */
const OPTIONAL_PARAMS: Readonly<Record<string, readonly number[]>> = { bangL: [0], castL: [0], optL: [0] }

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
  /** `"error"`: Lean must NOT produce `.ok` (an ASSUMED assertion is violated, a model failure). `node` is the value
   * Node returns there (it continues past the false assertion). */
  readonly lean?: "error"
  readonly node?: unknown
}

const ROWS: readonly Row[] = [
  // plainN: `n ?? xs[i]!`, the right operand is dead: an out-of-range `i` never fails.
  { fn: "plainN", args: [5, [1, 2], 1] },
  { fn: "plainN", args: [5, [], 0] },
  { fn: "plainN", args: [0, [7], 9] },
  { fn: "plainN", args: [-3, [], -1] },
  // bangL: `(a!) ?? xs[i]!`, the value is `a` where it is defined; `a!` over `undefined` is the assertion violated.
  { fn: "bangL", args: [3, [], 0] },
  { fn: "bangL", args: [0, [9], 0] },
  { fn: "bangL", args: [undefined, [7], 0], lean: "error", node: 7 },
  // castL: `(a as number) ?? (xs[i] as number)`, the same with the cast spelling on both operands.
  { fn: "castL", args: [4, [], 9] },
  { fn: "castL", args: [undefined, [8], 0], lean: "error", node: 8 },
  // strL: `""` is not nullish, `??` keeps it.
  { fn: "strL", args: ["", [], 0] },
  { fn: "strL", args: ["ab", ["x"], 0] },
  // pureR: `n ?? d`, the form without bindings.
  { fn: "pureR", args: [2, 9] },
  { fn: "pureR", args: [0, 9] },
  // optL (the control): an option left keeps the `match`, the right runs only in the `none` arm.
  { fn: "optL", args: [3, [], 0] },
  { fn: "optL", args: [undefined, [1, 2], 1] },
  { fn: "optL", args: [undefined, [], 0], lean: "error", node: undefined },
]

function run(f: Fn, args: readonly unknown[]): { readonly threw: true } | { readonly value: unknown } {
  try {
    return { value: f(...args) }
  } catch {
    return { threw: true }
  }
}

function guardFor(row: Row, f: Fn): string {
  const optionals = OPTIONAL_PARAMS[row.fn] ?? []
  const args = row.args.map((a, i) => (optionals.includes(i) ? (a === undefined ? "none" : `(some ${term(a)})`) : `(${term(a)})`)).join(" ")
  const call = `(${row.fn} (ε := Empty) ${args})`
  const outcome = run(f, row.args)
  const shown = JSON.stringify(row.args, (_k, v) => (v === undefined ? "undefined" : v))
  if (row.lean === "error") {
    expect(outcome, `${row.fn}(${shown})`).toEqual({ value: row.node })
    return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(row.node) ?? "undefined"} (the ASSUMED assertion is violated)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  }
  if ("threw" in outcome) throw new Error(`${row.fn}(${shown}) throws in Node but the row expects a value`)
  return `-- ${row.fn}(${shown}) — Node: ${JSON.stringify(outcome.value)}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(outcome.value)}) | _ => false)`
}

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes: outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)) }
}

function program(mod: TsirModule, guards: readonly string[]): string {
  return [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(REL)}`, ...guards].join("\n")
}

/** The body of `def <name>` in the emitted text, with the fresh-name and assumption-id numbers normalised. */
function body(emitted: string, name: string): string {
  const start = emitted.indexOf(`def ${name} `)
  const next = emitted.indexOf("\ndef ", start + 1)
  const end = emitted.indexOf("\nend ", start + 1)
  const stop = next === -1 ? end : end === -1 ? next : Math.min(next, end)
  return emitted.slice(start, stop === -1 ? undefined : stop).replace(/_\d+\b/g, "_N").replace(/a:(cast|nonNull)\.\d+/g, "a:$1.N")
}

const NON_OPTION_LEFT = ["plainN", "bangL", "castL", "strL", "pureR"]
const id = (name: string): string => `v:${REL}#${name}`

describe("`a ?? b` over a non-option `a` is `a`: the right operand is dead (T-FLOW-25)", () => {
  it("every probe is extracted and emitted (none refused)", async () => {
    const { mod, outcomes } = await extracted()
    const translation = translate([mod])
    for (const name of [...NON_OPTION_LEFT, "optL"]) {
      expect({ name, extraction: outcomes.find((o) => o.decl === id(name))?.status, translation: translation.declarations.get(id(name))?.status }).toEqual({ name, extraction: "extracted", translation: "emitted" })
    }
  })

  it("a non-option left emits the left operand alone: no `match`, no `Logic.nullish`, and the right operand is not emitted", async () => {
    const { mod } = await extracted()
    const emitted = moduleText(mod).join("\n")
    for (const name of NON_OPTION_LEFT) {
      const text = body(emitted, name)
      expect(text, name).not.toMatch(/\bmatch\b/)
      expect(text, name).not.toContain("Logic.nullish")
      expect(text, name).not.toContain("getIndex")
    }
    expect(body(emitted, "plainN")).toBe("def plainN {ε : Type} (n : TsLean.JsNum) (xs : (List TsLean.JsNum)) (i : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=\n  do\n    return n")
    expect(body(emitted, "pureR")).toBe("def pureR {ε : Type} (n : TsLean.JsNum) (d : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=\n  do\n    return n")
    // The left operand's own assertion stays: `a!` binds its payload through `getDM` under its assumption id.
    expect(body(emitted, "bangL")).toBe("def bangL {ε : Type} (a : (Option TsLean.JsNum)) (xs : (List TsLean.JsNum)) (i : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=\n  do\n    let nonNull_N ← a.getDM (TsLean.failModel TsLean.ModelError.unsupported)\n    -- assumeCast a:nonNull.N\n    return nonNull_N")
  })

  it("control: an option left operand keeps its `match` text unchanged (the right operand runs in the `none` arm)", async () => {
    const { mod } = await extracted()
    expect(body(moduleText(mod).join("\n"), "optL")).toBe([
      "def optL {ε : Type} (o : (Option TsLean.JsNum)) (xs : (List TsLean.JsNum)) (i : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=",
      "  do",
      "    let nullish_N ← match o with",
      "      | some present_N => pure present_N",
      "      | none => do",
      "        let nonNull_N ← (TsLean.Array.getIndex xs i).getDM (TsLean.failModel TsLean.ModelError.unsupported)",
      "        -- assumeCast a:nonNull.N",
      "        pure nonNull_N",
      "    return nullish_N",
    ].join("\n"))
  })

  it("every probe elaborates and agrees with Node in the real Lean compiler; a violated assertion is a model failure", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn] as Fn))
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that asserts a value for the violated `bangL(undefined, [7], 0)` is rejected by the same probe", { timeout: 900000 }, async () => {
    const { mod } = await extracted()
    const wrong = "#guard (match (bangL (ε := Empty) none [(TsLean.JsNum.int 7)] (TsLean.JsNum.int 0)).run with | some (.ok _) => true | _ => false)"
    const result = await lean(program(mod, [wrong]))
    expectRejected(result, FALSE_GUARD)
  })
})
