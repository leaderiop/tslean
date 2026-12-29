import { describe, expect, it } from "vitest"
import type { ObjectSource, TsirExpr, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-283: an object literal gives a field once, the last value in the place of the first (ECMA-262 §7.3.7), whichever of the
 * literals it spreads write it. A value that is replaced and may fail stays, in a group before the one that replaces it, and
 * the literal is a merge. The fixture is the translator's, whose test runs every function of `input.ts` in Node and in Lean. */

const REPO = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")
const DIR = "packages/translate/test/fixtures/field-given-twice"

/** The names a source list gives, each list of fields in brackets; `!` marks a value that is a call, which may fail. */
const names = (fields: readonly { readonly name: string; readonly value: TsirExpr }[]): string => `[${fields.map((f) => (f.value.k === "call" ? `${f.name}!` : f.name)).join(" ")}]`
const source = (each: ObjectSource): string => (each.k === "props" ? names(each.fields) : each.k === "spread" ? "..." : `(${each.then.map(source).join("")}|${each.else.map(source).join("")})`)
const shape = (value: TsirExpr): string => {
  switch (value.k) {
    case "object":
    case "spreadUpdate":
      return `${value.k} ${names(value.fields)}`
    case "spreadMerge":
      return `spreadMerge ${value.sources.map(source).join("")}`
    case "libCall":
      return value.args.map(shape).join()
    default:
      return value.k
  }
}

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const functions = program.modules.flatMap((m: TsirModule) => m.functions)
  const returned = (name: string): TsirExpr => (functions.find((f) => f.name === name)!.body.find((s) => s.k === "return") as Extract<TsirStmt, { readonly k: "return" }>).value!
  const types = program.modules.flatMap((m: TsirModule) => m.types)
  return { returned, types, refused: outcomes.filter((each) => each.status === "refused").map((each) => [each.decl.split("#")[1], each.codes.join()]) }
})

describe("a field that nested object literals give twice (T-P6-283)", () => {
  it.each([
    // Nobody can tell that the value was evaluated: it is dropped.
    ["nested", "spreadUpdate [b]"],
    ["beside", "spreadUpdate [b]"],
    ["thrice", "spreadUpdate [b]"],
    ["deep", "spreadUpdate [b]"],
    ["computed", "spreadUpdate [b]"],
    ["otherType", "spreadUpdate [b]"],
    ["undef", "spreadUpdate [b]"],
    // Before the value spread and after it.
    ["around", "spreadUpdate [b]"],
    ["mergedAround", "spreadUpdate [a b]"],
    // With no other spread it is the plain literal, whose fields are in the order of the keys.
    ["noSpread", "object [a b]"],
    ["computedPlain", "object [a b]"],
    ["otherTypePlain", "object [a b]"],
    ["json", "object [b a]"],
    ["jsonBeside", "object [b c a]"],
    // Several spreads, and the branches of a conditional one.
    ["merged", "spreadMerge ......[b]"],
    ["branch", "spreadMerge ...(|)[b]"],
    ["inBranch", "spreadMerge ...([b]|)"],
    ["joinedInBranch", "spreadMerge ...([a b]|)"],
    ["joinedInElse", "spreadMerge ...(|[a b])"],
    ["otherTypeInElse", "spreadMerge ...([a]|)[b]"],
    ["otherTypeInBranches", "spreadMerge ...([b]|[b])"],
    // One branch gives it, or a value spread may have it: it is not replaced in every run.
    ["oneBranch", "spreadMerge ...[b]([b]|[a])"],
    ["spreadBetween", "spreadMerge [b]...[a]"],
    // The value may fail: both are evaluated, in order.
    ["fails", "spreadMerge ...[a!][a]"],
    ["failsDemanded", "spreadMerge ...[kids a!][a]"],
    ["failsUndef", "spreadMerge ...[a!][a]"],
    ["failsInOrder", "spreadMerge ...[a! s!][a!]"],
    ["failsPlain", "spreadMerge [a! b][a!]"],
    ["failsInBranch", "spreadMerge ...([a!][a]|)"],
    ["failsAfterBranch", "spreadMerge ...([a!]|)[a]"],
    // The value that replaces it may fail, or one between: it takes the place where the order of the evaluation is the same.
    ["replacedByCall", "object [a! b]"],
    ["replacedBeforeCall", "object [a s!]"],
    // The value that replaces it may fail, after another one that may: it stays after it.
    ["orderKept", "spreadUpdate [s! a!]"],
    ["swapped", "spreadMerge [s!][a!]"],
  ])("%s is %s", { timeout: 120000 }, async (name, expected) => {
    expect(shape((await extracted()).returned(name))).toBe(expected)
  })

  it("keeps the checker's type of what holds a merge whose own type is the checker's", { timeout: 120000 }, async () => {
    const { returned, types } = await extracted()
    const holder = returned("failsHeldWider") as Extract<TsirExpr, { readonly k: "object" }>
    const record = types.find((each) => each.id === holder.decl) as Extract<TsirModule["types"][number], { readonly k: "record" }>
    expect(record.fields.map((field) => field.type)).toEqual([holder.fields[0]!.value.type])
  })

  it("reads the key order only of a literal that is one list of fields, and refuses a merge with a value that is no record", { timeout: 120000 }, async () => {
    const x = await extracted()
    expect(x.returned("keyOrderKept").k).toBe("libCall")
    expect(x.refused).toEqual([["keyOrder", "TSL-E214"], ["noRecord", "TSL-E216"]])
  })
})
