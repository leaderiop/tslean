import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-218: an object or a list literal at a place typed `unknown`, or a list of them, is an object or a list of `unknown` values,
 * whatever the checker makes of its members. Every constant of the fixtures is judged against real Lean and Node. */

const DIR = "packages/translate/test/fixtures/literal-of-unknown-values"

async function outcomesOf(dir: string, file: string) {
  const { program, outcomes } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
  const mod = program.modules.find((m) => m.path === `${dir}/${file}`) as TsirModule
  const names = new Map([...mod.functions, ...mod.constants].map(({ id, name }) => [id as string, name]))
  const front = outcomes.filter((o) => o.status === "refused" && String(o.decl).startsWith(`v:${dir}/${file}#`)).map((o) => [String(o.decl).split("#").pop()!, ...o.codes])
  const translator = [...translate([mod]).declarations].flatMap(([id, o]) => (o.status === "refused" ? [[names.get(id)!, o.code, o.detail]] : []))
  return { diagnostics: program.diagnostics, mod, front, translator }
}

const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
const num = (n: number): string => `(.int ${n < 0 ? `(${n})` : n})`

/** A JavaScript value as a term of the carrier `TsLean.Unknown`. */
function carried(v: unknown): string {
  if (v === undefined) return ".undef"
  if (v === null) return ".null"
  if (typeof v === "string") return `(.str ${str(v)})`
  if (typeof v === "number") return `(.num ${num(v)})`
  if (typeof v === "boolean") return `(.bool ${v})`
  if (Array.isArray(v)) return `(.arr [${v.map(carried).join(", ")}])`
  return `(.obj [${Object.entries(v as object).map(([k, item]) => `(${str(k)}, ${carried(item)})`).join(", ")}])`
}

const list = (v: unknown): string => `[${(v as readonly unknown[]).map(carried).join(", ")}]`

/** One value of each kind the carrier holds. */
const VALUES: readonly unknown[] = [null, undefined, false, true, 0, -3, "", "b", [], [1, "c", null], [4, 5], {}, { k: 1, u: undefined, l: ["d"] }]

/** The functions over an `unknown` value, and over a list of them: each is run on every value, and on the empty list. */
const OF_VALUE = ["listOf", "listOfTested", "listOfHalfTested", "listOfString", "listBeside", "listBesideTested", "field", "fieldTested", "shorthand", "nested", "nestedTested", "atField", "atMember", "atRest", "atRestTested", "atRestAfter", "arm", "returned", "checked", "merged", "mergedArms", "mergedOver", "mergedTwice", "asserted", "assertedTested", "annotated",
  "nilItem", "nilField", "nilNested", "kindsItem", "kindsField", "kindsList", "numsItem", "numsField", "numsNested", "nilArms", "kindsArm", "nilAsserted", "nilSpread", "nilReturned", "nilDeclared", "kindsOfProperty"]
const OF_LIST = ["element", "elementTested", "elementField", "elementFieldUntested", "elementRest", "elementRestTested", "elementRestAfter", "name", "copied", "copiedAlone", "copiedTwice", "copiedField", "spreadRest", "spreadArms", "bound", "kindsOfElement", "kindsOfConst", "nilOfElement"]

type Call = readonly [fn: string, lean: string, args: readonly unknown[]]

/** The literals whose members have types of their own. */
const OF_KINDS: readonly Call[] = [
  ...["kinds", "mixedList", "numberKeys", "empty", "optional", "asConst", "satisfied", "keyed", "flattened", "besideNil", "heldTwice", "heldByType"].map((fn): Call => [fn, num(2), [2]]),
  ["spreadLiterals", `true ${num(2)}`, [true, 2]],
  ["spreadLiterals", `false ${num(2)}`, [false, 2]],
  ["armsMerged", `true ${num(2)} [.int 5]`, [true, 2, [5]]],
  ["armsMerged", `false ${num(2)} [.int 5]`, [false, 2, [5]]],
  ["defaulted", `none ${num(2)}`, [undefined, 2]],
  ["defaulted", `(some [.int 5, .int 6]) ${num(2)}`, [[5, 6], 2]],
  ["armsOf", "true", [true]],
  ["armsOf", "false", [false]],
  ["typedMembers", "[.int 1, .int 2]", [[1, 2]]],
  ["typedRecord", `(TsLean.JsMap.ofEntries [(.str ${str("a")}, .int 5)])`, [{ a: 5 }]],
]

/** Every declaration of `input.ts` is accepted, and each constant and each call is Node's value in Lean. */
async function judge(dir: string, constants: number, calls: readonly Call[], name: string): Promise<string> {
  const { mod, front, translator } = await outcomesOf(dir, "input.ts")
  expect([...front, ...translator]).toEqual([])
  const node = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
  const run = node as Record<string, (...args: readonly unknown[]) => string>
  expect(mod.constants.length).toBe(constants)
  const guards = [
    ...mod.constants.map((c) => `#guard decide (${c.name} = ${str(node[c.name] as string)})`),
    ...calls.map(([fn, args, js]) => `#guard (match (${fn} ${args} : TsLean.JsResult Empty TsLean.JsString).run with | some (.ok s) => s | _ => ${str("failed")}) == ${str(run[fn]!(...js))}`),
  ]
  const text = moduleText(mod).join("\n")
  const outcome = await lean(`${HEADER([mod])}\n${text}\nopen ${namespacePrefix(`${dir}/input.ts`, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name })
  expect(outcome.output).not.toContain("error")
  expect(outcome.status).toBe(0)
  return text
}

describe("a literal of `unknown` values at an `unknown` place (T-P6-218)", () => {
  it("each call and each constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const calls = [
      ...OF_VALUE.flatMap((fn) => VALUES.map((v): Call => [fn, carried(v), [v]])),
      ...OF_LIST.flatMap((fn) => [[], ...VALUES.map((v) => [v]), ["a", null]].map((xs): Call => [fn, list(xs), [xs]])),
      ...OF_KINDS,
    ]
    await judge(DIR, 2, calls, "LiteralOfUnknownValues")
  })

  it("with `noUncheckedIndexedAccess` off, an element that is not there is `undefined` in the literal", { timeout: 900000 }, async () => {
    const lists: readonly (readonly unknown[])[] = [[], [undefined], [null], ["a", 1]]
    await judge(`${DIR}/unchecked`, 0, [
      ...["elements", "elementsTested"].flatMap((fn) => lists.map((xs): Call => [fn, list(xs), [xs]])),
      ...["texts", "named"].flatMap((fn) => [[], ["a"], ["a", "b"]].map((ss): Call => [fn, `[${ss.map(str).join(", ")}]`, [ss]])),
    ], "LiteralOfUnknownValuesUnchecked")
  })

  it("with the flag off, an element that may be absent lands at no place but the one of its literal", async () => {
    const { front } = await outcomesOf(`${DIR}/unchecked`, "refused.ts")
    expect(front.sort()).toEqual(["arm", "armOfTexts", "condition", "conditionOfList", "held", "spreadValue"].map((name) => [name, "TSL-E246"]))
  })

  it("the literal is one the program writes: its members land one by one, each at the carrier", async () => {
    const { mod } = await outcomesOf(DIR, "input.ts")
    const text = moduleText(mod).join("\n")
    const emitted = (fn: string): string => text.slice(text.indexOf(`def ${fn} `)).split("\n\n")[0]!.split("\ndef ")[0]!
    expect(emitted("listOf")).toContain("text (TsLean.Unknown.arr (TsLean.List.ofArray [x]))")
    expect(emitted("listBeside")).toContain("list (TsLean.List.ofArray [x, (TsLean.Unknown.num (TsLean.JsNum.int 1))])")
    expect(emitted("copied")).toContain("list (xs ++ (TsLean.List.ofArray [(TsLean.Unknown.num (TsLean.JsNum.int 1))]))")
    // The members of `{ v: x }` are the entries of the carrier's object.
    expect(emitted("field")).toMatch(/TsLean\.Unknown\.obj \(TsLean\.JsMap\.ownEntries \(.*\(\(TsLean\.JsString\.ofUtf16 "v"\), x\)/)
  })

  it("any other object, and a member that is no kind of the carrier, stays refused", async () => {
    const { front, translator } = await outcomesOf(DIR, "refused.ts")
    expect(front.sort()).toEqual([
      ["accessor", "TSL-E214"],
      ["cast", "TSL-E101"],
      ["prototype", "TSL-E214"],
      ["pushed", "TSL-E101"],
      ["readAtAny", "TSL-E101"],
      ["readByOperator", "TSL-E101"],
      ["searched", "TSL-E101"],
      ["typedMember", "TSL-E101"],
      ["writtenInList", "TSL-E313"],
      ["writtenLater", "TSL-E313"],
    ])
    expect(translator.map(([name, code]) => [name, code]).sort()).toEqual(
      ["conditionalSpread", "functionMember", "keptKinds", "keptNumbers", "literalByName", "otherType", "recordItem", "recordMember", "recordSpread", "setMember"].map((name) => [name, "TSL-E512"]),
    )
  })
})
