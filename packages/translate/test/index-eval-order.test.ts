import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-BLT-16: `a[b]` evaluates the container `a`, then the index `b`, then the lookup
 * (ECMAScript left to right). Both operands of every read in the fixture throw a
 * distinct string, so WHICH error a call reports is the evaluation order. Each row
 * runs the fixture function in Node (this process imports the fixture) and becomes a
 * `#guard` on the emitted Lean, through the real compiler: a thrown value is compared
 * with the JSON the DRT's own encoder gives Node's thrown value (not "is an error"),
 * a returned one with Node's value. The state variant (a shared `log.push`) is not
 * expressible: a built-in that mutates a non-fresh receiver is refused (TSL-E313), so
 * the thrown value is the observable (PROTOCOL-listed fallback of the task). */

const DIR = "packages/translate/test/fixtures/index-eval-order"
const REL = `${DIR}/input.ts`
const codec = valueCodec(typeTable([]))

type Fn = (...xs: unknown[]) => unknown

interface Row {
  readonly fn: string
  /** The container operand's input (`undefined` is an absent receiver). */
  readonly container: unknown
  /** The index operand's inputs: one per read in the function. */
  readonly idx: readonly number[]
  /** Which operands throw, in evaluation order: `[A, B]` / `[A, B, C]`. */
  readonly fail: readonly boolean[]
}

const CONTAINERS: Record<string, readonly unknown[]> = {
  bothThrow: [[10, 20, 30]],
  bothThrowStr: ["abc"],
  chainArr: [undefined, [10, 20, 30]],
  chainObj: [undefined, { xs: [10, 20, 30] }],
  chainStr: [undefined, { s: "abc" }],
}
const OPTIONAL_ARG = new Set(["chainArr", "chainObj", "chainStr", "nestedChain", "pureIdxChain", "pureContainerChain"])
/** The result is `T | undefined` in Lean. */
const OPTIONAL_RESULT = new Set(["chainArr", "chainObj", "chainStr", "nestedChain", "pureIdxChain", "pureContainerChain"])

const combos = (n: number): boolean[][] =>
  Array.from({ length: 2 ** n }, (_, m) => Array.from({ length: n }, (_, k) => ((m >> (n - 1 - k)) & 1) === 1))

const ROWS: Row[] = [
  ...Object.entries(CONTAINERS).flatMap(([fn, cs]) => cs.flatMap((container) => combos(2).map((fail) => ({ fn, container, idx: [1], fail })))),
  // One operand observable: the other one's bindings must not be lost.
  ...combos(1).map((fail) => ({ fn: "pureIdx", container: [10, 20, 30], idx: [], fail })),
  ...[undefined, [10, 20, 30]].flatMap((container) => combos(1).map((fail) => ({ fn: "pureIdxChain", container, idx: [], fail }))),
  ...combos(1).map((fail) => ({ fn: "pureContainer", container: [10, 20, 30], idx: [1], fail })),
  ...[undefined, [10, 20, 30]].flatMap((container) => combos(1).map((fail) => ({ fn: "pureContainerChain", container, idx: [1], fail }))),
  // `f(a)[g(b)][h(c)]`: all eight failure subsets, in range.
  ...combos(3).map((fail) => ({ fn: "nested3", container: [[1, 2], [3, 4]], idx: [1, 0], fail })),
  // `f(a)?.[g(b)]?.[h(c)]`: absent receiver, present with both links, present with an absent middle link (index 5).
  ...[undefined, [[1, 2], [3, 4]]].flatMap((container) => combos(3).map((fail) => ({ fn: "nestedChain", container, idx: [1, 0], fail }))),
  ...combos(3).map((fail) => ({ fn: "nestedChain", container: [[1, 2], [3, 4]], idx: [5, 0], fail })),
]

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

function term(v: unknown): string {
  if (v === undefined) return "none"
  if (typeof v === "number") return num(v)
  if (typeof v === "boolean") return String(v)
  if (typeof v === "string") return `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`
  if (Array.isArray(v)) return `[${v.map(term).join(", ")}]`
  if (typeof v === "object" && v !== null) return `{ ${Object.entries(v).map(([k, f]) => `${k} := ${term(f)}`).join(", ")} }`
  throw new Error(`no Lean term for ${String(v)}`)
}

/** The operand whose error a LEFT-TO-RIGHT read reports (`undefined`: none throws). A chain stops at an absent link, so
 * the operands after it do not run. This is the independent statement of the expected order; Node is checked against it. */
function reported(row: Row): string | undefined {
  const first = (...fs: readonly (boolean | undefined)[]): string | undefined => {
    const k = fs.indexOf(true)
    return k < 0 ? undefined : "ABC"[k]
  }
  const [a, b, c] = row.fail as [boolean, boolean, boolean | undefined]
  if (row.fn === "pureIdx") return first(a)
  if (row.fn === "pureIdxChain") return first(a)
  if (row.fn === "pureContainer") return a ? "B" : undefined
  if (row.fn === "pureContainerChain") return a && row.container !== undefined ? "B" : undefined
  if (row.fn === "chainArr" || row.fn === "chainObj" || row.fn === "chainStr") return first(a, row.container === undefined ? undefined : b)
  if (row.fn === "nestedChain") {
    const rows = row.container as number[][] | undefined
    return first(a, rows === undefined ? undefined : b, rows === undefined || rows[row.idx[0]!] === undefined ? undefined : c)
  }
  return first(a, b, c)
}

async function fixture(): Promise<{ readonly mod: TsirModule; readonly generic: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  const translation = translate([mod])
  const generic = new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
  return { mod, generic }
}

function argsOf(row: Row): unknown[] {
  const [first, second] = row.idx
  const flags = row.fail
  if (row.fn === "pureIdx" || row.fn === "pureIdxChain") return [row.container, ...flags]
  return row.fn === "nested3" || row.fn === "nestedChain" ? [row.container, first, second, ...flags] : [row.container, first, ...flags]
}

function guardFor(row: Row, args: readonly unknown[], generic: ReadonlySet<string>, run: () => unknown): { readonly guard: string; readonly thrown: unknown; readonly value: unknown } {
  const lean0 = args.map((a, k) => (k === 0 && OPTIONAL_ARG.has(row.fn) ? (a === undefined ? "none" : `(some ${term(a)})`) : term(a)))
  const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${lean0.join(" ")})`
  const label = `${row.fn}(${args.map((a) => JSON.stringify(a) ?? "undefined").join(", ")})`
  let value: unknown
  try {
    value = run()
  } catch (error) {
    // The DRT captures a thrown value with `encodeUntyped` (`packages/drt/src/tsrunner.ts`).
    const json = JSON.stringify(toJson(codec.encodeUntyped(error)))
    return { thrown: error, value: undefined, guard: `-- ${label} — Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)` }
  }
  const expected = OPTIONAL_RESULT.has(row.fn) ? (value === undefined ? "none" : `(some ${term(value)})`) : term(value)
  return { thrown: undefined, value, guard: `-- ${label} — Node returns ${JSON.stringify(value) ?? "undefined"}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${expected}) | _ => false)` }
}

describe("an index read evaluates its container, then its index, in the real Lean compiler against fresh Node runs (T-BLT-16)", () => {
  it("every row reports the same operand's error (or returns the same value) as Node", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards: string[] = []
    let thrown = 0
    let returned = 0
    const reportedBy = new Map<string, number>()
    for (const row of ROWS) {
      const args = argsOf(row)
      const g = guardFor(row, args, generic, () => exports[row.fn]!(...args))
      guards.push(g.guard)
      if (g.thrown === undefined) {
        returned++
        continue
      }
      thrown++
      // Node itself is left to right: the first failing operand wins (the oracle's own sanity check).
      expect(g.thrown, `${row.fn} ${JSON.stringify(args)}`).toBe(reported(row))
      reportedBy.set(String(g.thrown), (reportedBy.get(String(g.thrown)) ?? 0) + 1)
    }
    // The rows exercise every ordering: A over B, A over C, B over C, and an absent link that skips the later operands.
    expect([...reportedBy.keys()].sort()).toEqual(["A", "B", "C"])
    expect(thrown).toBeGreaterThan(20)
    expect(returned).toBeGreaterThan(5)
    // Absent receiver: the index operand does not run, so it cannot report `B`.
    expect(exports.chainArr!(undefined, 1, false, true)).toBeUndefined()
    expect(exports.chainObj!(undefined, 1, false, true)).toBeUndefined()
    expect(exports.chainStr!(undefined, 1, false, true)).toBeUndefined()
    expect(exports.nestedChain!(undefined, 1, 0, false, true, true)).toBeUndefined()
    // A present receiver whose middle link is absent skips only the last operand.
    expect(exports.nestedChain!([[1, 2]], 5, 0, false, false, true)).toBeUndefined()
    expect(() => exports.nestedChain!([[1, 2]], 5, 0, false, true, true)).toThrow()
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${translate([mod]).modules.get(mod.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(emitted).toContain("TsLean.Array.getIndex")
    expect(emitted).toContain("TsLean.JsString.get ")
  })

  it("control: a guard that expects the INDEX operand's error when both throw is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod, generic } = await fixture()
    const eps = generic.has("bothThrow") ? " (ε := Empty)" : ""
    const wrong = `#guard (match (bothThrow${eps} [TsLean.JsNum.int 10] (TsLean.JsNum.int 0) true true).run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == "\\"B\\"" | _ => false)`
    const right = wrong.replace('\\"B\\"', '\\"A\\"')
    const rel = translate([mod]).modules.get(mod.path)!.lean
    const header = `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${rel}\n`
    expectRejected(await lean(`${header}${wrong}\n`), FALSE_GUARD)
    expect((await lean(`${header}${right}\n`)).status).toBe(0)
  })
})
