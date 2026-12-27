import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-21: a union of number literal types (`1 | -1 | 0`, a comparator's inferred result) is the number model, so the
 * functions that take, hold or return one translate as on a `number` (`TsLean.JsNum`): `switch (x) { case 0: … }`, `===`,
 * `!==`, unary minus and arithmetic on such a value agree with Node. Each row runs the fixture function in Node (this
 * process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. The front side
 * (positions, refusals) is `packages/front/test/number-literal-unions.test.ts`. */

const REL = "packages/front/test/fixtures/number-literal-unions/input.ts"
const TSCONFIG = "packages/front/test/fixtures/number-literal-unions/tsconfig.json"

type Kind = "num" | "bool" | "str" | "nums" | "optNum" | "Ranked"

interface Signature {
  readonly params: readonly Kind[]
  readonly result: Kind
}

const SIGNATURES: Readonly<Record<string, Signature>> = {
  compareNumbers: { params: ["num", "num"], result: "num" },
  compareSegments: { params: ["nums", "nums"], result: "num" },
  descending: { params: ["num", "num"], result: "num" },
  isLess: { params: ["num", "num"], result: "bool" },
  signName: { params: ["num"], result: "str" },
  isOne: { params: ["num"], result: "bool" },
  rankOf: { params: ["Ranked"], result: "num" },
  total: { params: ["nums"], result: "num" },
  rankOrZero: { params: ["optNum"], result: "num" },
  pick: { params: ["bool"], result: "num" },
  zeroes: { params: ["num"], result: "bool" },
}

const PAIRS: readonly (readonly [number, number])[] = [[1, 2], [2, 1], [3, 3], [-4, 0]]
const SEGMENTS: readonly (readonly [readonly number[], readonly number[]])[] = [
  [[1, 2, 3], [1, 2, 3]],
  [[1, 2, 3], [1, 3]],
  [[2], [1, 9]],
  [[1, 2], [1, 2, 0]],
  [[], []],
]

const ROWS: { readonly fn: string; readonly args: readonly unknown[] }[] = [
  ...PAIRS.flatMap((pair) => ["compareNumbers", "descending", "isLess"].map((fn) => ({ fn, args: [...pair] }))),
  ...SEGMENTS.map((pair) => ({ fn: "compareSegments", args: [...pair] })),
  ...[-1, 0, 1].map((x) => ({ fn: "signName", args: [x] })),
  ...[1, 2, 3].map((x) => ({ fn: "isOne", args: [x] })),
  ...[1, 2, 3].map((rank) => ({ fn: "rankOf", args: [{ rank, label: "r" }] })),
  ...[[], [0, 1, 1], [1, 1, 1, 0]].map((xs) => ({ fn: "total", args: [xs] })),
  ...[undefined, 1, 2].map((x) => ({ fn: "rankOrZero", args: [x] })),
  ...[true, false].map((flag) => ({ fn: "pick", args: [flag] })),
  { fn: "zeroes", args: [0] },
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** The model has no negative zero: `-0` is `int 0`, as the codec decodes it. */
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : Object.is(v, -0) ? 0 : v})`
/** Code units, so the value is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function term(kind: Kind, v: unknown): string {
  switch (kind) {
    case "num":
      return num(v as number)
    case "bool":
      return String(v as boolean)
    case "str":
      return str(v as string)
    case "nums":
      return `([${(v as number[]).map(num).join(", ")}] : List TsLean.JsNum)`
    case "optNum":
      return v === undefined ? "(none : Option TsLean.JsNum)" : `(some ${num(v as number)})`
    case "Ranked": {
      const o = v as { readonly rank: number; readonly label: string }
      return `({ rank := ${num(o.rank)}, label := ${str(o.label)} } : Record_Ranked)`
    }
  }
}

function guardFor(row: { readonly fn: string; readonly args: readonly unknown[] }, node: unknown): string {
  const signature = SIGNATURES[row.fn] as Signature
  const call = `(${row.fn} (ε := Empty) ${row.args.map((arg, k) => term(signature.params[k] as Kind, arg)).join(" ")})`
  return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(signature.result, node)} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

describe("a union of number literal types translates as a number and agrees with Node in the real Lean compiler (T-P6-21)", () => {
  it("every extracted function translates, its union positions typed `TsLean.JsNum`", async () => {
    const mod = await extracted()
    const translation = translate([mod])
    const refused = [...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [`${d.id} ${d.code}`] : []))
    expect(refused).toEqual([])
    expect(Object.keys(SIGNATURES).every((fn) => mod.functions.some((f) => f.name === fn))).toBe(true)
    const emitted = moduleText(mod).join("\n")
    expect(emitted).toContain("def compareNumbers {ε : Type} (a : TsLean.JsNum) (b : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsNum :=")
    expect(emitted).toContain("def signName {ε : Type} (x : TsLean.JsNum) : TsLean.JsResult ε TsLean.JsString :=")
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(...row.args)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "NumberLiteralUnionsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting another comparator result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `compareNumbers(1, 2)` is -1 in Node; claiming 1 must fail.
    const wrong = `#guard (match (compareNumbers (ε := Empty) ${num(1)} ${num(2)}).run with | some (.ok v) => v == ${num(1)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "NumberLiteralUnionsControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
