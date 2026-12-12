import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/overloaded-function-types"
const SOURCE = readFileSync(`${repositoryRoot()}/${DIR}/input.ts`, "utf8").split("\n")

/** The 1-based line of the first source line that contains `text`. */
function lineOf(text: string): number {
  const index = SOURCE.findIndex((line) => line.includes(text))
  if (index < 0) throw new Error(`fixture has no line containing ${text}`)
  return index + 1
}

/** A type with more than one call signature (an overload set) is refused by kind, located, naming the overload count
 * (T-CHK-30, C09.30): TSIR has one signature per function type, so mapping `callSignatures[0]` (the pre-T-CHK-29 `main`)
 * hid every later overload, a rest one included. Only the call-visible overload list is counted: the implementation signature
 * of an overloaded declaration is not a call signature of its type. */
describe("overload sets are refused by kind, never the first signature alone (T-CHK-30, C09.30)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let fns!: Extraction["program"]["modules"][number]["functions"][number][]
  let fnNames!: string[]
  let recordNames!: string[]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    fns = program.modules.flatMap((m) => m.functions)
    fnNames = fns.map((f) => f.name)
    recordNames = program.modules.flatMap((m) => m.types.map((t) => t.name))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)
  const typeOutcome = (name: string) => outcomes.find((o) => o.decl === `t:${DIR}/input.ts#${name}`)
  const fn = (name: string) => fns.find((f) => f.name === name)
  const located = (code: string, line: number) =>
    program.diagnostics.filter((d) => d.code === code && d.span.file.endsWith(`${DIR}/input.ts`) && d.span.line === line)
  /** The overload refusal, exactly as `callableObjectRefusal` words it: the label, then the count. */
  const overloadMessage = (label: string, count: number) =>
    `${label} with ${count} call signatures: an overload set is outside v0 (one signature per function type)`

  // [function, the source text of the line the refusal is located at, the label, the overload count]
  const users: ReadonlyArray<readonly [string, string, string, number]> = [
    ["takeFixedThenRest", "export function takeFixedThenRest", "an object type", 2],
    ["takeRestThenFixed", "export function takeRestThenFixed", "an object type", 2],
    ["takeFixedThenFixed", "export function takeFixedThenFixed", "an object type", 2],
    ["takeThreeOverloads", "export function takeThreeOverloads", "an object type", 3],
    ["takeFourOverloads", "export function takeFourOverloads", "an object type", 4],
    ["takeInlineOverloads", "export function takeInlineOverloads", "an object type", 2],
    ["takeTypeofOv", "export function takeTypeofOv", "an object type", 2],
    ["returnsOv", "export function returnsOv", "an object type", 2],
    ["takeFieldTypeofOv", "export function takeFieldTypeofOv", "an object type", 2],
    ["takeGenericOverloads", "export function takeGenericOverloads", "an object type", 2],
    // `xs.map(ov)`: the overloaded function flows as a callback value; its type is refused where it is mapped, at the call.
    ["mapsOv", "return xs.map(ov)", "an object type", 2],
  ]
  for (const [name, anchor, label, count] of users) {
    it(`${name} is refused TSL-E230 at its line, naming ${count} call signatures, never extracted`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual(["TSL-E230"])
      expect(fnNames).not.toContain(name)
      const at = located("TSL-E230", lineOf(anchor))
      expect(at.map((d) => d.message)).toContainEqual(expect.stringContaining(overloadMessage(label, count)))
    })
  }

  it("an interface holding an overload set is refused TSL-E230 at its declaration, naming the interface and the count", () => {
    expect(typeOutcome("OverloadIface")?.status).toBe("refused")
    expect(typeOutcome("OverloadIface")?.codes).toEqual(["TSL-E230"])
    expect(recordNames).not.toContain("OverloadIface")
    const at = located("TSL-E230", lineOf("export interface OverloadIface"))
    expect(at.map((d) => d.message)).toContainEqual(expect.stringContaining(overloadMessage("interface OverloadIface", 2)))
  })

  for (const name of ["takeOverloadIface", "takeAliasOfOverloadIface"]) {
    it(`${name}: a use of the overloaded interface (directly or through an alias) is refused TSL-E230`, () => {
      expect(outcome(name)?.status).toBe("refused")
      expect(outcome(name)?.codes).toEqual(["TSL-E230"])
      expect(fnNames).not.toContain(name)
    })
  }

  it("a record whose field is an overload set is refused as a whole, naming the field and the count", () => {
    expect(typeOutcome("HoldsOverloads")?.status).toBe("refused")
    expect(typeOutcome("HoldsOverloads")?.codes).toEqual(["TSL-E230"])
    expect(recordNames).not.toContain("HoldsOverloads")
    const at = located("TSL-E230", lineOf("export interface HoldsOverloads"))
    expect(at.map((d) => d.message)).toContainEqual(
      expect.stringMatching(new RegExp(`^interface HoldsOverloads is refused, field f: .*${overloadMessage("an object type", 2).replace(/[()]/g, "\\$&")}`)),
    )
    expect(outcome("takeHoldsOverloads")?.status).toBe("refused")
    expect(outcome("takeHoldsOverloads")?.codes).toEqual(["TSL-E230"])
  })

  it("an overload alias declaration stays type-only (a type alias is mapped at its uses), never a fn of its first signature", () => {
    for (const name of ["FixedThenRest", "RestThenFixed", "FixedThenFixed", "ThreeOverloads"]) {
      expect(typeOutcome(name)?.status).toBe("typeOnly")
    }
    expect(program.modules.flatMap((m) => m.types).filter((t) => /Overload|Then/.test(t.name))).toEqual([])
  })

  // Pinned as on `main`: an overloaded function that is only CALLED (each call resolves to one overload). Its overload
  // signatures have no body (TSL-E230, T-CHK-46 owns the one-row question), so the caller depends on a refused declaration.
  it("an overloaded function only called (never used as a value) keeps its result on main: the caller is refused TSL-E217", () => {
    expect(outcome("callsOv")?.status).toBe("refused")
    expect(outcome("callsOv")?.codes).toEqual(["TSL-E217"])
    expect(program.diagnostics.filter((d) => d.span.line === lineOf("export function callsOv")).map((d) => d.code)).toEqual(["TSL-E217"])
  })

  it("the overload refusal is never reported at a call that is not a use of the overload set as a value", () => {
    expect(located("TSL-E230", lineOf("return ov(1)"))).toEqual([])
  })

  // The implementation signature of an overloaded declaration is not call-visible: `typeof oneVisible` has ONE call signature
  // (`(a: number) => number`), so it is a plain function type and maps to `fn` through it, never refused as an overload set.
  it("typeof an overloaded declaration with one visible overload maps to fn of that overload (the implementation is not counted)", () => {
    expect(outcome("takeTypeofOneVisible")?.status).toBe("extracted")
    expect(fn("takeTypeofOneVisible")?.params[0]?.type).toEqual({ k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null })
    expect(program.diagnostics.some((d) => d.message.includes("1 call signatures"))).toBe(false)
  })

  it("controls with one call signature still extract: fixed, optional, rest", () => {
    expect(fn("takeFixed")?.params[0]?.type).toEqual({ k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null })
    expect(fn("takeFixedObject")?.params[0]?.type).toEqual({ k: "fn", params: [{ k: "num" }], result: { k: "num" }, throws: null })
    expect(fn("takeOptional")?.params[0]?.type).toEqual({
      k: "fn",
      params: [{ k: "option", some: { k: "num" }, none: "undef" }],
      result: { k: "num" },
      throws: null,
    })
    expect(fn("takeSingleRest")?.params[0]?.type).toEqual({
      k: "fn",
      params: [{ k: "array", elem: { k: "num" }, readonly: false }],
      result: { k: "num" },
      throws: null,
      rest: true,
    })
    for (const name of ["takeFixed", "takeFixedObject", "takeOptional", "takeSingleRest", "takeTypeofOneVisible"]) {
      expect(outcome(name)?.status).toBe("extracted")
    }
  })

  it("control: a single generic signature keeps its refusal from before (TSL-E111), never the overload refusal", () => {
    expect(outcome("takeGeneric")?.status).toBe("refused")
    expect(outcome("takeGeneric")?.codes).toEqual(["TSL-E111"])
    expect(located("TSL-E230", lineOf("export function takeGeneric("))).toEqual([])
  })

  it("every overload refusal of the fixture names a count of at least two", () => {
    const counts = program.diagnostics
      .map((d) => /with (\d+) call signatures: an overload set/.exec(d.message)?.[1])
      .filter((c): c is string => c !== undefined)
      .map(Number)
    expect(counts.length).toBeGreaterThanOrEqual(users.length + 2)
    expect(counts.every((c) => c >= 2)).toBe(true)
  })
})
