import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-BLT-13: the bracket read `xs[i]` / `s[i]` is a property lookup, not `.at()`:
 * a negative, fractional, NaN, infinite or out-of-range index is `undefined`
 * (`none`), never the last element. Each row runs the fixture function in Node
 * (this process imports the fixture) and becomes a `#guard` on the emitted Lean,
 * through the real compiler. The `-1` rows failed before the fix (Lean returned
 * the last element through `TsLean.Array.atIndex` / `TsLean.JsString.atIdx`). */

const REL = "packages/translate/test/fixtures/index-semantics/input.ts"

type Fn = (a: unknown, b?: unknown) => unknown

interface Row {
  readonly fn: string
  readonly arg: unknown
  /** The second argument (a number). */
  readonly x?: number
  /** `"error"`: Lean must NOT produce `.ok` (the Node value, `undefined` at a type that excludes it, is not compared). */
  readonly lean?: "error"
}

const INDEXES = [0, 1, 2, 3, -1, -3, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
const ARRAYS: readonly (readonly number[])[] = [[10, 20, 30], []]
const STRINGS = ["abc", "", "a\u{1F600}b"]

const ROWS: Row[] = [
  ...ARRAYS.flatMap((xs) => INDEXES.map((x) => ({ fn: "at1", arg: xs, x }))),
  ...STRINGS.flatMap((s) => INDEXES.map((x) => ({ fn: "strAt", arg: s, x }))),
  ...ARRAYS.flatMap((xs) => INDEXES.map((x) => ({ fn: "orZero", arg: xs, x }))),
  ...ARRAYS.flatMap((xs) => INDEXES.map((x) => ({ fn: "narrowed", arg: xs, x }))),
  ...ARRAYS.flatMap((xs) => INDEXES.map((x) => ({ fn: "optArrAt", arg: xs, x }))),
  { fn: "optArrAt", arg: undefined, x: -1 },
  { fn: "optArrAt", arg: undefined, x: 0 },
  // The headline regression: a literal negative index.
  { fn: "last", arg: [1, 2, 3] },
  { fn: "last", arg: [] },
  { fn: "strLast", arg: "abc" },
  { fn: "strLast", arg: "" },
  // A literal NaN index (T-P2-60): `undefined`, where `.at(NaN)` reads index 0.
  { fn: "nanLit", arg: [1, 2, 3] },
  { fn: "nanLit", arg: [] },
  { fn: "strNanLit", arg: "abc" },
  { fn: "strNanLit", arg: "" },
  // Optional chain.
  { fn: "chainNeg", arg: { a: [1, 2, 3] } },
  { fn: "chainNeg", arg: { a: [] } },
  { fn: "chainNeg", arg: undefined },
  { fn: "chainZero", arg: { a: [1, 2, 3] } },
  { fn: "chainZero", arg: { a: [] } },
  { fn: "chainZero", arg: undefined },
  { fn: "chainStr", arg: { s: "abc" } },
  { fn: "chainStr", arg: undefined },
  { fn: "optArr", arg: [1, 2, 3] },
  { fn: "optArr", arg: [] },
  { fn: "optArr", arg: undefined },
  // A computed negative: `xs[xs.length - 1 - k]` with `k` larger than the length.
  { fn: "computed", arg: [10, 20, 30], x: 0 },
  { fn: "computed", arg: [10, 20, 30], x: 2 },
  { fn: "computed", arg: [10, 20, 30], x: 3 },
  { fn: "computed", arg: [10, 20, 30], x: 7 },
  { fn: "computed", arg: [], x: 0 },
]

/** Parameter 1 is `T | undefined` (an `Option` in Lean). */
const OPTIONAL_ARG = new Set(["chainNeg", "chainZero", "chainStr", "optArr", "optArrAt"])
/** The result is `T | undefined` (an `Option` in Lean). */
const OPTIONAL_RESULT = new Set(["at1", "last", "strAt", "strLast", "nanLit", "strNanLit", "chainNeg", "chainZero", "chainStr", "optArr", "optArrAt", "computed"])

function num(v: number): string {
  if (Number.isNaN(v)) return "TsLean.JsNum.nan"
  if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
  if (v === Number.NEGATIVE_INFINITY) return "TsLean.JsNum.negInf"
  if (!Number.isInteger(v)) return "TsLean.JsNum.frac"
  return `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
}

function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "number") return num(v)
  // Code units, so a lone surrogate half (an astral character indexed by unit) is exact.
  if (typeof v === "string") return `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (typeof v === "object" && v !== null) return `{ ${Object.entries(v).map(([k, f]) => `${k} := ${term(f)}`).join(", ")} }`
  throw new Error(`no Lean term for ${String(v)}`)
}

function guardFor(row: Row, node: unknown): string {
  const first = OPTIONAL_ARG.has(row.fn) ? (row.arg === undefined ? "none" : `(some ${term(row.arg)})`) : term(row.arg)
  const call = `(${row.fn} (ε := Empty) ${first}${row.x === undefined ? "" : ` ${num(row.x)}`})`
  const shown = (v: unknown): string => (typeof v === "number" && !Number.isFinite(v) ? String(v) : (JSON.stringify(v) ?? "undefined"))
  const head = `-- ${row.fn}(${shown(row.arg)}${row.x === undefined ? "" : `, ${shown(row.x)}`}) — Node: ${shown(node)}`
  if (row.lean === "error") return `${head} (Lean must not be .ok)\n#guard (match ${call}.run with | some (.ok _) => false | _ => true)`
  const expected = OPTIONAL_RESULT.has(row.fn) ? (node === undefined ? "none" : `(some ${term(node)})`) : term(node)
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)`
}

async function fixture(dir: string): Promise<{ readonly mod: TsirModule; readonly rel: string }> {
  const rel = `packages/translate/test/fixtures/index-semantics/${dir}input.ts`
  const { program, outcomes } = await extractTypeValid(`packages/translate/test/fixtures/index-semantics/${dir}tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
  return { mod: program.modules.find((m) => m.path === rel) as TsirModule, rel }
}

async function probe(dir: string, rows: readonly Row[]): Promise<{ readonly emitted: string; readonly result: { readonly output: string; readonly status: number | null } }> {
  const { mod, rel } = await fixture(dir)
  const exports = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, Fn>
  const guards = rows.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg, row.x)))
  const emitted = moduleText(mod).join("\n")
  return { emitted, result: await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(rel)}\n${guards.join("\n")}\n`) }
}

/** Without `noUncheckedIndexedAccess` (`unchecked/`): the element type is `T`, so the read is narrowed. */
const UNCHECKED_ROWS: Row[] = [
  // In range: the element. Out of range: Node `undefined` is not a `number`, so the model fails (never a value).
  ...[0, 1, 2].map((x) => ({ fn: "plainAt", arg: [10, 20, 30], x })),
  ...INDEXES.filter((x) => ![0, 1, 2].includes(x)).map((x) => ({ fn: "plainAt", arg: [10, 20, 30], x, lean: "error" as const })),
  ...[0, 1, 2].map((x) => ({ fn: "plainStr", arg: "abc", x })),
  ...INDEXES.filter((x) => ![0, 1, 2].includes(x)).map((x) => ({ fn: "plainStr", arg: "abc", x, lean: "error" as const })),
  // The `keepsOption` path: the option itself is compared with `undefined`, so every index agrees with Node.
  ...ARRAYS.flatMap((xs) => INDEXES.map((x) => ({ fn: "plainNarrowed", arg: xs, x }))),
  ...STRINGS.flatMap((s) => INDEXES.map((x) => ({ fn: "plainStrNarrowed", arg: s, x }))),
  // `xs[i]!` over an in-range index (the non-null unwrap is a no-op at type `number`).
  { fn: "bang", arg: [10, 20, 30], x: 0 },
  { fn: "bang", arg: [10, 20, 30], x: 2 },
  { fn: "bang", arg: [10, 20, 30], x: -1, lean: "error" },
]

describe("bracket indexing is not `.at()`, in the real Lean compiler against fresh Node runs (T-BLT-13)", () => {
  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    // The headline rows are real: Node gives `undefined` for `xs[-1]`.
    expect((exports.last as Fn)([1, 2, 3])).toBeUndefined()
    expect((exports.strLast as Fn)("abc")).toBeUndefined()
    expect((exports.nanLit as Fn)([1, 2, 3])).toBeUndefined()
    expect((exports.strNanLit as Fn)("abc")).toBeUndefined()
    const { emitted, result } = await probe("", ROWS)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // The bracket functions, never the `.at()` models.
    expect(emitted).toContain("TsLean.Array.getIndex")
    expect(emitted).toContain("TsLean.JsString.get ")
    expect(emitted).not.toContain("atIndex")
    expect(emitted).not.toContain("atIdx")
    // T-P2-60: the literal NaN reads go through the bracket functions too.
    expect(emitted).toMatch(/def nanLit [^\n]*\n\s+do\n\s+return TsLean\.Array\.getIndex xs TsLean\.JsNum\.nan\n/)
    expect(emitted).toMatch(/def strNanLit [^\n]*\n\s+do\n\s+return TsLean\.JsString\.get s TsLean\.JsNum\.nan\n/)
  })

  it("the narrowed forms (no `noUncheckedIndexedAccess`): `const x = xs[i]` keeps the option, `xs[i]` narrows, `xs[i]!`", { timeout: 600000 }, async () => {
    const { emitted, result } = await probe("unchecked/", UNCHECKED_ROWS)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toContain("let x := TsLean.Array.getIndex xs i")
    expect(emitted).toContain("let c := TsLean.JsString.get s i")
    expect(emitted).toContain(".getDM")
    expect(emitted).not.toContain("atIndex")
    expect(emitted).not.toContain("atIdx")
  })

  it("control: a guard that asserts the last element for `xs[-1]` is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, rel } = await fixture("")
    const wrong = "#guard (match (last (ε := Empty) [1, 2, 3]).run with | some (.ok v) => decide (v = some (TsLean.JsNum.int 3)) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(rel)}\n${wrong}\n`)
    expect(result.status).not.toBe(0)
  })
})
