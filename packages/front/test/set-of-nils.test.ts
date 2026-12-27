import { pathToFileURL } from "node:url"
import { join, resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import { extractCached, type Extraction } from "./support/extract-cache.ts"

/** T-P6-168: the model reads the elements of a set out of its `JsKey`s (`num`, `str`, `bool`), so a set of `undefined`,
 * `null`, an option of a primitive or a bigint was read as a set of strings and was silently empty. Its type is refused `TSL-E113`. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/set-of-nils"
const FILE = `${DIR}/input.ts`

const NIL = new Set([undefined])
/** Each refused function: an argument, what Node answers for it (the model answered the empty set's), and the element type
 * the refusal names. */
const REFUSED: Readonly<Record<string, readonly [argument: unknown, node: unknown, element: string]>> = {
  spreadUndefined: [NIL, [undefined], "undefined"],
  spreadLocal: [NIL, 1, "undefined"],
  loopNull: [new Set([null]), 1, "null"],
  loopOption: [new Set([1, undefined]), 2, "number | undefined"],
  spreadNullable: [new Set(["a", null]), 2, "string | null"],
  spreadBothNils: [new Set([undefined, null]), 2, "number | null | undefined"],
  spreadEnumOption: [new Set(["low", undefined]), 2, "Level | undefined"],
  spreadLiteralOption: [new Set(["a", undefined]), 2, "\"a\" | undefined"],
  spreadLiteralsOption: [new Set(["a", undefined]), 2, "\"a\" | \"b\" | undefined"],
  spreadBigintOption: [new Set([1n, undefined]), 2, "bigint | undefined"],
  spreadBigint: [new Set([1n]), 1, "bigint"],
  throughAlias: [NIL, 1, "undefined"],
  throughOptionAlias: [new Set([undefined]), 1, "number | undefined"],
  throughField: [{ s: NIL }, 1, "undefined"],
  throughGeneric: [NIL, 1, "undefined"],
}

describe("a set whose elements no JsKey holds (T-P6-168)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached(`${DIR}/tsconfig.json`, REPO))
  })
  const outcome = (decl: string) => outcomes.find((o) => o.decl === decl)
  const messages = (decl: string): string[] => {
    const span = outcome(decl)!.span!
    return program.diagnostics.filter((d) => d.span.file === FILE && d.span.start >= span.start && d.span.end <= span.end).map((d) => d.message)
  }

  for (const [name, [argument, node, element]] of Object.entries(REFUSED)) {
    it(`${name} is refused TSL-E113, and in Node the set is not empty`, async () => {
      const exports = (await import(pathToFileURL(join(REPO, FILE)).href)) as Record<string, (argument: unknown) => unknown>
      expect(exports[name]!(argument)).toStrictEqual(node)
      expect(outcome(`v:${FILE}#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E113"] })
      expect(program.modules.find((m) => m.path === FILE)!.functions.map((f) => f.name)).not.toContain(name)
      if (!name.startsWith("through")) expect(messages(`v:${FILE}#${name}`).join("\n")).toContain(`set element type ${element}`)
    })
  }

  it("the alias and the record that name such a set are refused where they are declared", () => {
    for (const [name, element] of [["Nils", "undefined"], ["Options", "number | undefined"], ["Box", "undefined"]]) {
      expect(outcome(`t:${FILE}#${name}`)).toMatchObject({ status: "refused", codes: ["TSL-E113"] })
      expect(messages(`t:${FILE}#${name}`).join("\n")).toContain(`set element type ${element}`)
    }
  })

  it("a constructed set of nils is refused by the constructor", () => {
    expect(outcome(`v:${FILE}#built`)).toMatchObject({ status: "refused", codes: ["TSL-E205"] })
  })

  it("a set of strings, numbers, booleans, string literals or an enum is extracted, and a set of objects keeps TSL-E304", () => {
    const kept = outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#kept`))
    expect(kept).toHaveLength(9)
    expect(kept.filter((o) => o.status !== "extracted")).toEqual([])
    expect(outcome(`v:${FILE}#objects`)).toMatchObject({ status: "refused", codes: ["TSL-E304"] })
  })

  it("a set of an option of an object is left to R-Identity: refused TSL-E304 where it is used, and its type is mapped", () => {
    expect(outcome(`v:${FILE}#optionalObjects`)).toMatchObject({ status: "refused", codes: ["TSL-E304"] })
    expect(outcome(`t:${FILE}#Holder`)).toMatchObject({ status: "typeOnly", codes: [] })
    expect(outcome(`v:${FILE}#unreadField`)).toMatchObject({ status: "extracted", codes: [] })
  })

  it("the visited set of a walk is dropped at an option of its node too", () => {
    expect(outcome(`v:${FILE}#walk`)).toMatchObject({ status: "extracted", codes: [] })
    const walk = program.modules.find((m) => m.path === FILE)!.functions.find((f) => f.name === "walk")!
    expect(walk.body.map((s) => (s.k === "let" ? s.name : s.k))).toEqual(["out", "stack", "loop", "return"])
  })

  it("an element type that is refused itself keeps its own code", () => {
    for (const decl of [`t:${FILE}#Symbols`, `v:${FILE}#symbols`]) expect(outcome(decl)).toMatchObject({ status: "refused", codes: ["TSL-E102"] })
  })
})
