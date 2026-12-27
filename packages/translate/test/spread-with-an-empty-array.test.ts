import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { leanTerm } from "./support/value-printer.ts"

/** T-P6-263: an object literal that holds an empty list is the record its place demands, with a spread as without one. Every row
 * runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, in the real
 * compiler. What stays refused is in `packages/front/test/spread-with-an-empty-array.test.ts`. */

const DIR = "packages/translate/test/fixtures/spread-with-an-empty-array"
const REL = `${DIR}/input.ts`

type Args = readonly unknown[]
const f = { kids: [3, 4], n: 7 }
const t = { kids: [5], t: "x" }
const q = { r: [t], o: t, n: 2 }
const each = (names: string, ...rows: readonly Args[]): readonly (readonly [string, readonly Args[]])[] => names.split(" ").map((name) => [name, rows])

/** The arguments of every function of the fixture. */
const CASES = new Map<string, readonly Args[]>([
  ...each("own alias toWide toOptional annotated assigned argument optional optionalPlain nullable nils nilsPlain listed cast checked kinds emptyBeside", [f]),
  ...each("nestedRecord nestedArray noSpread", [q]),
  ["inTuple", [[{ p: [[1, 2], "y"], n: 2 }]]],
  ["nestedSpread", [[{ q, n: 1 }]]],
  ...each("added wideAdded tagWritten tagConstant tagUnderNil tagBoolean", [{ n: 7 }], [{ n: 0 }]),
  ["optionalKept", [[f], [{ kids: [1] }]]],
  ["optionalList", [[f], [{ n: 7 }]]],
  ...each("undefinedKept undefinedWider", [{ ...f, m: 1 }], [{ kids: [1], n: undefined, m: 1 }]),
  ["undefinedAdded", [[{ n: 7, m: 1 }], [{ n: undefined, m: 1 }], [{ m: 1 }]]],
  ["extraKey", [[{ ...f, t: "x" }]]],
  ["several", [[7, "x"]]],
  ...each("before tagPlain", [7]),
  ["replaced", [[[3, 4]], [[]]]],
  ...each("oneSide branch", [f, true], [f, false]),
  ["bothSides", [[7, true], [7, false]]],
  ["inOrder", [[[3, 4]]]],
  ["listOrNil", [[true], [false]]],
  ["viaFunction", [[f]]],
  ...each("viaPlain viaList", [7], [0]),
  ...each("viaEmpty viaNothing", []),
  ["keptMerge", [[7, "x"]]],
  ["viaBlock", [[f, true], [f, false]]],
  ["viaMerge", [[7, 4]]],
  ...each("fallback orElse", [f, undefined], [f, { kids: [1], n: 1 }]),
  ["mapped", [[[]], [[f, { kids: [], n: 1 }]]]],
  ["tagSpread", [[{ tag: "a", n: 7 }]]],
  ...each("tagOfVariant tagReplaced", [{ tag: "a", ...f }]),
  ...each("tagNarrowed tagIntoField", [{ tag: "a", ...f }], [{ tag: "b", kids: [1] }]),
  ...each("tagOfOtherUnion tagOfOtherIntoField", [{ tag: "a", ...f }], [{ tag: "c", c: "x" }]),
  ["undefinedToOptional", [[{ n: 7 }], [{ n: undefined }]]],
  ...each("nothing nothingUnderNil", []),
  ["tagOnBothSides", [[{ n: 7 }, true], [{ n: 7 }, false]]],
  ...each("table wideTable tableInRecord", [{ n: 7 }, 4]),
  ...each("tableExtraKey tableMerged tableBothSides tableMergedInRecord", [7, 4], [7, 0]),
])

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

const probe = (e: Emitted, guards: readonly string[]): string => {
  // A record that holds a map, and a tagged union, is compared by a `BEq` derived here.
  const compared = ["Record_Table", "Record_WideTable", "Record_Box", ...e.mod.types.filter((each) => each.k === "union").map((each) => e.names.ref(each.id, each.k))]
  return [HEADER([e.mod]), e.text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, "deriving instance BEq for TsLean.JsMap", derivingInstance("BEq", compared, e.text), ...guards].join("\n")
}

function guardFor(name: string, args: Args, node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((each) => each.name === name)!
  const error = e.text.includes(`def ${name} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${name}${error} ${fn.params.map((p, i) => leanTerm(args[i], p.type, e.mod)).join(" ")})`
  return `-- ${name}(${JSON.stringify(args)}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == (${leanTerm(node, fn.result, e.mod)} : type_of% v) | _ => false)`
}

describe("an object literal that holds an empty list, with a spread (T-P6-263)", () => {
  it("every row agrees with Node in the real Lean compiler, and every exported function of the fixture has a row", { timeout: 900000 }, async () => {
    const e = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: Args) => unknown>
    expect(new Set(CASES.keys())).toEqual(new Set(Object.keys(node)))
    const guards = [...CASES].flatMap(([name, rows]) => rows.map((args) => guardFor(name, args, node[name]!(...args), e)))
    const outcome = await lean(probe(e, guards), { name: "SpreadWithAnEmptyArray", runTimeoutMs: 600000 })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the list of the value spread, another variant and another copied field are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    const wrong = [
      guardFor("own", [f], f, e),
      guardFor("toWide", [f], { kids: [], n: undefined }, e),
      guardFor("tagReplaced", [{ tag: "a", ...f }], { tag: "a", kids: [], n: 7 }, e),
      guardFor("table", [{ n: 7 }, 4], { n: 7, m: {} }, e),
    ]
    const outcome = await lean(probe(e, wrong), { name: "SpreadWithAnEmptyArrayControl", runTimeoutMs: 600000 })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(wrong.length)
  })
})
