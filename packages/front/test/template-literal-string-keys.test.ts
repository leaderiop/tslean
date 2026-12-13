import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P0-74: a template literal type (`${string}:${string}`, qadi's `PermissionKey`) maps to `str` at every position
 * (parameter, result, record field, set element, map key, option, array element, a `typeof` union's string member),
 * instead of TSL-E110. Every value of a template literal type is a string primitive and the type is erased at runtime,
 * so `str` holds every value the program can hold; the pattern is a dropped refinement, as in T-P6-21. A union of a
 * template literal with another string-kind member stays TSL-E103 (no string belongs to two members), and a
 * string-mapped type (`Uppercase<string>`) stays TSL-E110. */

const DIR = "packages/front/test/fixtures/template-literal-string-keys"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const codes = new Map<string, readonly string[]>()
  for (const o of outcomes) {
    for (const file of [INPUT, REFUSED]) {
      if (o.decl.startsWith(`v:${file}#`)) codes.set(o.decl.slice(`v:${file}#`.length), o.status === "extracted" ? [] : (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]))
    }
  }
  const messages = (code: string): string[] => program.diagnostics.filter((d) => d.code === code && d.span.file === REFUSED).map((d) => d.message)
  return { codes, messages, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

const STR: TsirType = { k: "str" }
const fn = (mod: TsirModule, name: string) => {
  const f = mod.functions.find((g) => g.name === name)
  if (f === undefined) throw new Error(`no function ${name}`)
  return f
}

describe("a template literal type maps to `str` (T-P0-74)", () => {
  it("every declaration of the input module extracts", async () => {
    const { codes } = await extracted()
    for (const name of ["keyOf", "spanLength", "numberedLabel", "grantKey", "keys", "countByKey", "firstKey", "isAdminKey", "widthOf"]) {
      expect(codes.get(name), name).toEqual([])
    }
  })

  it("a result and a parameter of a template literal type are `str`, whatever its holes", async () => {
    const { input } = await extracted()
    expect(fn(input, "keyOf").result).toEqual(STR)
    expect(fn(input, "spanLength").params[0]?.type).toEqual(STR)
    expect(fn(input, "numberedLabel").params[0]?.type).toEqual(STR)
    expect(fn(input, "isAdminKey").params[0]?.type).toEqual(STR)
  })

  it("a record field, a set element, a map key, an array element and an option of one are `str`", async () => {
    const { input } = await extracted()
    const grant = input.types.find((t) => t.name === "Grant")
    expect(grant?.k === "record" && grant.fields.find((f) => f.name === "permission")?.type).toEqual(STR)
    expect(fn(input, "keys").result).toEqual({ k: "set", elem: STR })
    expect(fn(input, "countByKey").params[0]?.type).toEqual({ k: "map", key: STR, value: { k: "num" } })
    expect(fn(input, "firstKey").params[0]?.type).toEqual({ k: "array", elem: STR, readonly: true })
    expect(fn(input, "firstKey").result).toEqual({ k: "option", some: STR, none: "undef" })
  })

  it("a template literal beside a number is the `str` member of a `typeof` union", async () => {
    const { input } = await extracted()
    const param = fn(input, "widthOf").params[0]?.type
    expect(param?.k).toBe("ref")
    const decl = input.types.find((t) => param?.k === "ref" && t.id === param.decl)
    expect(decl?.k === "typeofUnion" && decl.members).toEqual([STR, { k: "num" }])
  })

  it("a union of a template literal with another string-kind member stays TSL-E103", async () => {
    const { codes, messages } = await extracted()
    expect(codes.get("either")).toContain("TSL-E103")
    expect(codes.get("orNone")).toContain("TSL-E103")
    expect(messages("TSL-E103").length).toBeGreaterThan(0)
  })

  it("a string-mapped type stays TSL-E110, and no template literal type is refused TSL-E110", async () => {
    const { codes, messages } = await extracted()
    expect(codes.get("shout")).toEqual(["TSL-E110"])
    expect(messages("TSL-E110").every((m) => m.includes("string-mapped type"))).toBe(true)
    expect(messages("TSL-E110").some((m) => m.toLowerCase().includes("template literal"))).toBe(false)
  })
})
