import { expect, it } from "vitest"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import { forEachNode } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-356: a match array is a new array of the program, which it may write; and what a member gives of its elements may hold `undefined`. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/match-array-as-strings"
const REL = `${DIR}/input.ts`

/** The writes of a match array that has a second name, or is not the program's own, and the folds that start from an element. */
const REFUSED: Readonly<Record<string, string>> = {
  alias: "TSL-E313", aliasOr: "TSL-E313", aliasNullish: "TSL-E313", aliasAnd: "TSL-E313", aliasChosen: "TSL-E313", aliasHeld: "TSL-E313", later: "TSL-E313", given: "TSL-E313",
  other: "TSL-E102", andTested: "TSL-E313",
  unseeded: "TSL-E214", unseededTail: "TSL-E214", unseededByName: "TSL-E214", unseededRight: "TSL-E214", unseededFirst: "TSL-E214", unseededMaybe: "TSL-E214",
}

it("a match array is written where it has no second name, and a test for its absence is none", async () => {
  const { outcomes } = await extractCached(`${DIR}/tsconfig.json`, ROOT)
  const refused = outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split("#")[1], o.codes[0]])
  expect(Object.fromEntries(refused)).toEqual(REFUSED)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status === "extracted").length).toBe(29)
})

const TEXT: TsirType = { k: "str" }
const MAYBE: TsirType = { k: "option", some: TEXT, none: "undef" }

it.each<[string, { readonly gives?: TsirType; readonly takes?: TsirType }]>([
  ["sliced", { gives: MAYBE }],
  ["declared", { gives: MAYBE }],
  ["filtered", { gives: MAYBE, takes: MAYBE }],
  ["concatenated", { gives: MAYBE }],
  ["copied", { gives: MAYBE }],
  ["joined", { gives: MAYBE }],
  ["named", { gives: MAYBE, takes: MAYBE }],
  ["declaredMapped", { gives: MAYBE, takes: TEXT }],
  ["sorted", { gives: MAYBE, takes: MAYBE }],
  ["mapped", { takes: MAYBE }],
  ["ownTexts", { gives: TEXT, takes: TEXT }],
  ["ownMapped", { takes: TEXT }],
  ["claimed", { gives: TEXT, takes: MAYBE }],
])("%s: the elements are those of the list it is called on", async (name, said) => {
  const { program } = await extractCached(`${DIR}/tsconfig.json`, ROOT)
  const fn = program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === name)!
  const gives: TsirType[] = []
  const takes: TsirType[] = []
  forEachNode(fn.body, (node) => {
    const call = node as unknown as TsirExpr
    if (call.k === "lambda" && call.type.k === "fn") takes.push(call.params[0]!.type, call.type.params[0]!)
    if ((call.k === "libCall" || call.k === "extCall") && call.type.k === "array" && call.type.elem.k !== "num") gives.push(call.type.elem)
  })
  expect([...new Set(gives.map((t) => JSON.stringify(t)))]).toEqual(said.gives === undefined ? [] : [JSON.stringify(said.gives)])
  expect([...new Set(takes.map((t) => JSON.stringify(t)))]).toEqual(said.takes === undefined ? [] : [JSON.stringify(said.takes)])
})

it("a list of the program's own that says `undefined` gives, after its own test, strings", async () => {
  const { program } = await extractCached(`${DIR}/tsconfig.json`, ROOT)
  const fn = program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === "claimedMapped")!
  const takes: TsirType[] = []
  forEachNode(fn.body, (node) => {
    const lambda = node as unknown as TsirExpr
    if (lambda.k === "lambda") takes.push(lambda.params[0]!.type)
  })
  expect(takes.toSorted((a, b) => a.k.localeCompare(b.k))).toEqual([MAYBE, TEXT])
})

it.each<[string, readonly TsirType[]]>([
  ["readInCallback", [MAYBE, TEXT]],
  ["readInLoop", [MAYBE, TEXT]],
  ["namedRead", [{ k: "array", elem: MAYBE, readonly: false }]],
  ["declaredMapped", [{ k: "array", elem: TEXT, readonly: true }]],
])("%s: what a name of an element, or of a list of them, is read as", async (name, reads) => {
  const { program } = await extractCached(`${DIR}/tsconfig.json`, ROOT)
  const fn = program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === name)!
  const found: TsirType[] = []
  forEachNode(fn.body, (node) => {
    const read = node as unknown as TsirExpr
    if (read.k === "var" && read.ref.startsWith("l:x")) found.push(read.type)
  })
  expect(found).toEqual(reads)
})

it.each<[string, readonly TsirType[]]>([
  ["folded", [TEXT, MAYBE]],
  ["sorted", [MAYBE, MAYBE]],
  ["flattened", [MAYBE]],
])("%s: the parameters that take an element", async (name, takes) => {
  const { program } = await extractCached(`${DIR}/tsconfig.json`, ROOT)
  const fn = program.modules.find((m) => m.path === REL)!.functions.find((f) => f.name === name)!
  const found: (readonly TsirType[])[] = []
  forEachNode(fn.body, (node) => {
    const lambda = node as unknown as TsirExpr
    if (lambda.k === "lambda") found.push(lambda.params.map((p) => p.type), (lambda.type as Extract<TsirType, { k: "fn" }>).params)
  })
  expect(found).toEqual([takes, takes])
})
