import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-71: a nominal brand on a string (`string & Brand.Brand<"Tag">`, the type `Schema.brand` gives, or
 * `string & { readonly [brand]: "Tag" }` keyed by a `unique symbol`) maps to its base `str` at every position, instead of
 * TSL-E108. A brand is TypeScript-only nominal typing: no object member of the intersection exists at run time, so every
 * value is the string itself; equality and string operations stay those of `JsString`. Every other intersection with a
 * non-object member (a string-keyed, computed-string-keyed, mapped or extra property, a call, construct
 * or index signature, a number base, an interface named and spelled like Effect's `Brand` but not declared by it, another
 * declaration of Effect's Brand module) stays TSL-E108; `string & {}` is `str` (T-P6-109, `literal-or-record-union.test.ts`). */

const DIR = "packages/front/test/fixtures/branded-string-intersection"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const status = new Map<string, string>()
  const codes = new Map<string, readonly string[]>()
  for (const o of outcomes) {
    for (const file of [INPUT, REFUSED]) {
      for (const prefix of ["v", "t"]) {
        const key = `${prefix}:${file}#`
        if (!o.decl.startsWith(key)) continue
        const name = `${prefix}:${o.decl.slice(key.length)}`
        status.set(name, o.status)
        codes.set(name, o.status === "refused" ? (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]) : [])
      }
    }
  }
  const messages = (code: string): string[] => program.diagnostics.filter((d) => d.code === code && d.span.file === REFUSED).map((d) => d.message)
  return { status, codes, messages, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

const STR: TsirType = { k: "str" }
const fn = (mod: TsirModule, name: string) => {
  const f = mod.functions.find((g) => g.name === name)
  if (f === undefined) throw new Error(`no function ${name}`)
  return f
}

describe("a nominal brand on a string maps to its base `str` (T-P6-71)", () => {
  it("every brand alias and every function over one extracts", async () => {
    const { status, codes } = await extracted()
    for (const name of ["t:SubjectId", "t:Tagged", "t:OwnId", "t:Segment", "t:Holder"]) {
      expect(codes.get(name), name).toEqual([])
      expect(status.get(name), name).not.toBe("refused")
    }
    for (const name of ["v:greet", "v:tagLength", "v:ownText", "v:sameSubject", "v:holderId"]) {
      expect(status.get(name), name).toBe("extracted")
    }
  })

  it("an Effect `Brand.Brand`, two brands, a `Schema.brand` output and a unique-symbol brand are each `str`", async () => {
    const { input } = await extracted()
    expect(fn(input, "greet").params.map((p) => p.type)).toEqual([STR, STR])
    expect(fn(input, "tagLength").params[0]?.type).toEqual(STR)
    expect(fn(input, "ownText").params[0]?.type).toEqual(STR)
    expect(fn(input, "sameSubject").params.map((p) => p.type)).toEqual([STR, STR])
    expect(fn(input, "sameSubject").result).toEqual({ k: "bool" })
  })

  it("a record field of a brand type is `str`, never a distinct type", async () => {
    const { input } = await extracted()
    const holder = input.types.find((t) => t.name === "Holder")
    expect(holder?.k).toBe("record")
    const fields = holder?.k === "record" ? holder.fields : []
    expect(fields.find((f) => f.name === "id")?.type).toEqual(STR)
    expect(fields.find((f) => f.name === "own")?.type).toEqual(STR)
    expect(input.types.some((t) => t.name === "SubjectId" && t.k === "record")).toBe(false)
  })

  it("a non-brand intersection with a non-object member stays TSL-E108", async () => {
    const { codes, messages } = await extracted()
    const names = [
      "withField", "withStringKey", "withComputedStringKey", "numberBrand", "mixedMembers", "symbolAndField", "callableBrand",
      "constructibleBrand", "indexedBrand", "localBrand", "mappedField", "brandConstructor",
    ]
    for (const name of names) expect(codes.get(`v:${name}`), name).toEqual(["TSL-E108"])
    expect(messages("TSL-E108").length).toBe(names.length)
    expect(messages("TSL-E108").every((m) => m.includes("intersection with a non-object member"))).toBe(true)
  })
})
