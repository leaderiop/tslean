import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirType } from "@ts-lean/tsir"
import { UNKNOWN_TYPE } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-215: an element of an `unknown` value that `Array.isArray` narrowed is typed by the list it is read of, the carrier, not by the
 * checker's `any`, and so is each name and each callback parameter that holds one. The value of each read, against Node:
 * `packages/translate/test/element-of-narrowed-unknown.test.ts`. */

const DIR = "packages/front/test/fixtures/element-of-narrowed-unknown"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
type Extraction = Awaited<ReturnType<typeof extracted>>

const outcomes = (e: Extraction, file: string): Record<string, string> =>
  Object.fromEntries(e.outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${file}#`)).map((o) => [o.decl.split("#")[1]!, [o.status, ...o.codes].join(" ")]))

function fn(e: Extraction, name: string): TsirFunction {
  const found = e.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

interface Node {
  readonly k?: unknown
  readonly name?: unknown
  readonly type?: TsirType
  readonly l?: Node
  readonly params?: readonly { readonly type: TsirType }[]
}

/** What `pick` gives for the nodes of the body of `f`, in source order. */
function collect<A>(f: TsirFunction, pick: (node: Node) => A | undefined): readonly A[] {
  const found: A[] = []
  JSON.stringify(f.body, (_, v: unknown) => {
    const picked = v !== null && typeof v === "object" ? pick(v as Node) : undefined
    if (picked !== undefined) found.push(picked)
    return v
  })
  return found
}

const LIST: TsirType = { k: "array", elem: UNKNOWN_TYPE, readonly: false }
const NAMES = (names: readonly string[]): readonly string[] => names

describe("an element of an `unknown` value narrowed by `Array.isArray` (T-P6-215)", () => {
  it("every declaration of the fixture is admitted", async () => {
    expect(Object.entries(outcomes(await extracted(), "input.ts")).filter(([, status]) => status !== "extracted" && status !== "typeOnly")).toEqual([])
  })

  it.each(NAMES(["ofParameter", "ofField", "ofKey", "ofElement", "ofMember", "ofChain", "ofCallback", "ofLoop", "ofName", "ofListName", "ofKept"]))("%s: the nil test reads the carrier", async (name) => {
    expect(collect(fn(await extracted(), name), (n) => (n.k === "eq" && n.l?.k === "index" ? n.l.type : undefined))).toEqual([UNKNOWN_TYPE])
  })

  it.each([
    ...NAMES(["overElement", "overInner", "overListName", "overChain", "overValues", "overValuesOfInner"]).map((name) => [name, 1] as const),
    ["overKept", 2] as const,
    ["overKeptTwice", 3] as const,
  ])("%s: the parameter of each callback is the carrier", async (name, callbacks) => {
    expect(collect(fn(await extracted(), name), (n) => (n.k === "lambda" ? n.params!.map((p) => p.type) : undefined))).toEqual(Array.from({ length: callbacks }, () => [UNKNOWN_TYPE]))
  })

  it.each([
    ["bound", UNKNOWN_TYPE],
    ["boundLet", UNKNOWN_TYPE],
    ["boundPattern", UNKNOWN_TYPE],
    ["boundAfterNil", UNKNOWN_TYPE],
    ["boundUnion", UNKNOWN_TYPE],
    ["boundStated", UNKNOWN_TYPE],
    ["boundNoType", UNKNOWN_TYPE],
    ["boundKind", { k: "str" }],
    ["boundItems", LIST],
  ] as const)("%s: the name is bound at what it holds", async (name, type) => {
    expect(collect(fn(await extracted(), name), (n) => (n.k === "let" && n.name === "x" ? n.type : undefined))).toEqual([type])
  })
})

describe("what stays refused (T-P6-215)", () => {
  it.each([
    ...NAMES(["anyValue", "anyList", "anyKept", "anyBound", "anyStated", "anyLetStated", "anyOfElement", "anyLetOfElement", "ofEmptyType", "mapped", "sliced", "slicedMapped", "keptNumbers", "keptNumbersMapped", "statedString", "statedObject", "statedLet", "statedList", "statedPattern", "statedName"]).map((name) => [name, "TSL-E100"]),
    ...NAMES(["itemsWhole", "itemsLength", "itemsMapped", "itemsLet", "itemsAlias", "itemsName", "itemsPattern", "itemsLoop", "itemsCallback", "itemsArm", "itemsAfterNil", "itemsOfInner", "itemsOfKept", "itemsOfItems"]).map((name) => [name, "TSL-E100"]),
    ...NAMES(["typedElements", "typedName", "union", "unionLet", "untested", "concatenated", "keptByPredicate"]).map((name) => [name, "TSL-E101"]),
    ["record", "TSL-E305"],
  ])("%s: %s", async (name, code) => {
    expect(outcomes(await extracted(), "refused.ts")[name]).toBe(`refused ${code}`)
  })
})
