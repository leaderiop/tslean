import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)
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

/** `refused`: the declarations of the fixture the front end refuses, with the code each carries; every other one is extracted. */
async function fixture(dir: string, refused: Readonly<Record<string, string>> = {}): Promise<{ readonly mod: TsirModule; readonly rel: string }> {
  const rel = `packages/translate/test/fixtures/index-semantics/${dir}input.ts`
  const { program, outcomes } = await recorded(`packages/translate/test/fixtures/index-semantics/${dir}tsconfig.json`)
  const ours = outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`))
  expect(ours.filter((o) => o.status !== "extracted").map((o) => o.decl.slice(`v:${rel}#`.length)).sort()).toEqual(Object.keys(refused).sort())
  for (const [name, code] of Object.entries(refused)) expect(JSON.stringify(ours.find((o) => o.decl === `v:${rel}#${name}`)), name).toContain(code)
  return { mod: program.modules.find((m) => m.path === rel) as TsirModule, rel }
}

async function probe(dir: string, rows: readonly Row[], refused: Readonly<Record<string, string>> = {}): Promise<{ readonly emitted: string; readonly result: { readonly output: string; readonly status: number | null } }> {
  const { mod, rel } = await fixture(dir, refused)
  const exports = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, Fn>
  const guards = rows.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg, row.x)))
  const emitted = moduleText(mod).join("\n")
  return { emitted, result: await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(rel)}\n${guards.join("\n")}\n`) }
}

/** Without `noUncheckedIndexedAccess` (`unchecked/`): the checker types the read as the element `T`, which ADR-EL-006
 * clause (e) does not take as evidence (T-P6-27). A read whose use needs the element (`return xs[i]`, the initializer
 * `const x = xs[i]`, which the checker narrows to `T`) is refused TSL-E246 at the read; `xs[i]!` is the non-null
 * assertion as with the flag on (an assumption, the option unwrapped). */
const UNCHECKED_REFUSED: Readonly<Record<string, string>> = {
  plainAt: "TSL-E246",
  plainStr: "TSL-E246",
}
const UNCHECKED_ROWS: Row[] = [
  // `xs[i]!` over an in-range index: the element; out of range Node's `undefined` is not a `number`, so the model fails.
  { fn: "bang", arg: [10, 20, 30], x: 0 },
  { fn: "bang", arg: [10, 20, 30], x: 2 },
  { fn: "bang", arg: [10, 20, 30], x: -1, lean: "error" },
  { fn: "bang", arg: [10, 20, 30], x: 3, lean: "error" },
  { fn: "bang", arg: [10, 20, 30], x: 1.5, lean: "error" },
  { fn: "bang", arg: [], x: 0, lean: "error" },
  // A name bound to the read holds the option, tested before its use (T-P6-90).
  ...[0, 2, -1, 3, 1.5, Number.NaN].flatMap((x): Row[] => [{ fn: "plainNarrowed", arg: [10, 20, 30], x }, { fn: "plainStrNarrowed", arg: "abc", x }]),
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

  it("without `noUncheckedIndexedAccess`: a read whose use needs the element is refused TSL-E246 (T-P6-27), `xs[i]!` unwraps the option", { timeout: 600000 }, async () => {
    const { emitted, result } = await probe("unchecked/", UNCHECKED_ROWS, UNCHECKED_REFUSED)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toContain("(TsLean.Array.getIndex xs i).getDM")
    expect(emitted).not.toContain("plainAt")
    expect(emitted).not.toContain("atIndex")
    expect(emitted).not.toContain("atIdx")
  })

  it("control: a guard that asserts the last element for `xs[-1]` is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, rel } = await fixture("")
    const wrong = "#guard (match (last (ε := Empty) [TsLean.JsNum.int 1, TsLean.JsNum.int 2, TsLean.JsNum.int 3]).run with | some (.ok v) => decide (v = some (TsLean.JsNum.int 3)) | _ => false)"
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(rel)}\n${wrong}\n`)
    expectRejected(result, FALSE_GUARD)
  })
})
