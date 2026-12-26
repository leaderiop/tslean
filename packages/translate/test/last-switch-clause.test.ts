import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-324: a `switch` whose last clause has no `break`, and one whose `default` shares its body with labels. Every row runs
 * the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the
 * real compiler: each label, and a value with no label. Which layouts are refused is in
 * packages/front/test/last-switch-clause.test.ts. */

const DIR = "packages/translate/test/fixtures/last-switch-clause"
const REL = `${DIR}/input.ts`

type Arg = number | string | boolean | undefined
interface Row {
  readonly fn: string
  readonly args: readonly Arg[]
}
const XS = [-1, 0, 1, 2, 3, 4, Number.NaN, Number.POSITIVE_INFINITY]
const over = (fns: readonly string[], values: readonly Arg[]): Row[] => fns.flatMap((fn) => values.map((v) => ({ fn, args: [v] })))
const pairs = (fn: string, left: readonly Arg[], right: readonly Arg[]): Row[] => left.flatMap((l) => right.map((r) => ({ fn, args: [l, r] })))

const ROWS: readonly Row[] = [
  ...over(["lastCase", "onlyCase", "lastCaseUnderDefault", "lastAfterReturns", "emptyClausesBelow", "defaultThenEmptyCase", "emptyBlock", "lastLabelAlone", "noBodyAtAll"], XS),
  ...over(["caseThenDefault", "defaultThenCase", "defaultBetweenLabels", "labelAgainBelow", "labelAgainAbove", "onlyDefaultGroup", "throwingScrutinee", "defaultThrows"], XS),
  ...pairs("lastMayBreak", [0, 1, 2], [true, false]),
  ...over(["ofText"], ["", "a", "b", "c"]),
  ...over(["ofBoolean"], [true, false]),
  ...over(["ofOptional"], [undefined, 0, 1, 2]),
  ...over(["ofUnion", "narrowedInGroup", "narrowedAfter"], [0, 1, 2]),
  ...over(["inLoop"], [0, 1, 2, 3, 4, 6]),
  ...pairs("nested", [0, 1, 2], [0, 1, 2]),
  ...over(["lastHoldsTry"], [0, 1, 5, 6]),
  ...over(["manyCases"], Array.from({ length: 21 }, (_, i) => i)),
  ...over(["constant"], [0, 1, 2, 3]),
]
/** Functions that only serve another. */
const HELPERS = ["checked", "gradeOf", "shapeOf", "scale"]

function term(v: unknown, type: TsirType): string {
  switch (type.k) {
    case "num":
      if (Number.isNaN(v)) return "TsLean.JsNum.nan"
      if (v === Number.POSITIVE_INFINITY) return "TsLean.JsNum.posInf"
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUnits #[${(v as string).split("").map((c) => c.charCodeAt(0)).join(", ")}])`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some)})`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

function nodeRun(exports: Record<string, unknown>, row: Row): { readonly value: unknown } | "throws" {
  try {
    return { value: (exports[row.fn] as (...args: readonly unknown[]) => unknown)(...row.args) }
  } catch {
    return "throws"
  }
}

describe("the last clause of a switch, and labels grouped with default (T-P6-324)", () => {
  it("every function extracts, has a row, and gives Node's value or throws where Node does in the real Lean compiler", { timeout: 900000 }, async () => {
    const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect(new Set([...ROWS.map((row) => row.fn), ...HELPERS])).toEqual(new Set(mod.functions.map((f) => f.name)))
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const text = moduleText(mod).join("\n")
    expect(text).not.toMatch(/-- TSL-E/)
    const seen = new Set<string>()
    const guards = ROWS.map((row) => {
      const node = nodeRun(exports, row)
      seen.add(node === "throws" ? node : "value")
      const fn = mod.functions.find((f) => f.name === row.fn)!
      const err = new RegExp(`^def ${row.fn} \\{ε : Type\\}`, "m").test(text) ? "(ε := Empty) " : ""
      const expected = node === "throws" ? "| some (.error (.thrown _)) => true" : `| some (.ok v) => v == ${term(node.value, fn.result)}`
      return `-- ${row.fn}(${row.args.map(String).join(", ")}) Node: ${node === "throws" ? node : String(node.value)}\n#guard (match (${row.fn} ${err}${fn.params.map((p, i) => term(row.args[i], p.type)).join(" ")}).run with ${expected} | _ => false)`
    })
    expect(seen).toEqual(new Set(["value", "throws"]))
    const outcome = await lean([HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name: "LastSwitchClauseProbe" })
    expect(outcome.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(outcome.status).toBe(0)
  })
})
