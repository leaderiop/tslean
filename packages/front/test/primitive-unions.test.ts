import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-08: a union of members of distinct primitive kinds (`string | number`, `string | boolean`, `number | bigint`,
 * literals of one kind among them) maps to a `typeofUnion` declaration, one member per kind in `typeof`-tag order,
 * instead of TSL-E103 (a union with no tag property). A union holding both `null` and `undefined` keeps TSL-E123, a union
 * of string literals stays an enum, and every use that needs the kind the static type does not fix (`+`, a template,
 * unary `-`) stays refused with its existing code (`<` on two such unions extracts since T-P6-20: IsLessThan). The Lean side and the Node agreement are
 * `packages/translate/test/primitive-unions.test.ts`. */

const DIR = "packages/front/test/fixtures/primitive-unions"
const INPUT = `${DIR}/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const codes = new Map<string, readonly string[]>()
  for (const o of outcomes) {
    for (const file of [INPUT, `${DIR}/enums.ts`]) {
      if (o.decl.startsWith(`v:${file}#`)) codes.set(o.decl.slice(`v:${file}#`.length), o.status === "extracted" ? [] : (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]))
    }
  }
  return { codes, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

const id = (name: string): string => `t:${INPUT}#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as TsirType

function declOf(mod: TsirModule, type: TsirType | undefined): TsirTypeDecl {
  if (type?.k !== "ref") throw new Error(`not a ref: ${JSON.stringify(type)}`)
  const decl = mod.types.find((t) => t.id === type.decl)
  if (decl === undefined) throw new Error(`no declaration ${type.decl}`)
  return decl
}

const param = (mod: TsirModule, fn: string, k = 0): TsirType | undefined => mod.functions.find((f) => f.name === fn)?.params[k]?.type

/** Every expression node of a function body, depth first. */
function nodes(value: unknown, out: TsirExpr[] = []): TsirExpr[] {
  if (Array.isArray(value)) for (const v of value) nodes(v, out)
  else if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>
    if (typeof o.k === "string" && "type" in o && "span" in o) out.push(o as unknown as TsirExpr)
    for (const v of Object.values(o)) nodes(v, out)
  }
  return out
}

describe("a union of primitive members maps to a typeofUnion declaration (T-P6-08)", () => {
  it("`string | number` is one declaration, its members in typeof-tag order, shared by every spelling", async () => {
    const { input } = await extracted()
    const sn = declOf(input, param(input, "describe"))
    expect(sn).toEqual({ k: "typeofUnion", id: id("StringOrNumber"), name: "StringOrNumber", members: [{ k: "str" }, { k: "num" }], span: expect.objectContaining({ file: INPUT }) })
    // `number | string` in another position, a type alias, an array element and a record field name the same declaration.
    expect(param(input, "orderByKind", 1)).toEqual(ref("StringOrNumber"))
    expect(param(input, "firstId")).toEqual({ k: "array", elem: ref("StringOrNumber"), readonly: false })
    const issue = declOf(input, param(input, "issuePathLength"))
    expect(issue.k === "record" && issue.fields.find((f) => f.name === "path")?.type).toEqual({ k: "array", elem: ref("StringOrNumber"), readonly: false })
  })

  it("`string | boolean`, three kinds, `number | bigint`, and an optional field of a union", async () => {
    const { input } = await extracted()
    expect(declOf(input, param(input, "kindOf"))).toMatchObject({ k: "typeofUnion", members: [{ k: "str" }, { k: "bool" }] })
    expect(declOf(input, param(input, "lengthOrValue"))).toMatchObject({ k: "typeofUnion", members: [{ k: "str" }, { k: "num" }, { k: "bool" }] })
    expect(declOf(input, param(input, "isBig"))).toMatchObject({ k: "typeofUnion", name: "NumberOrBigint", members: [{ k: "num" }, { k: "bigint" }] })
    const labelled = declOf(input, param(input, "labelText"))
    expect(labelled.k === "record" && labelled.fields.find((f) => f.name === "note")).toEqual({
      name: "note",
      type: { k: "option", some: ref("StringOrBoolean"), none: "undef" },
      optional: true,
    })
  })

  it("string literals stay an enum, alone or as the string member of a union with another kind", async () => {
    const { input } = await extracted()
    expect(declOf(input, param(input, "onlyLiterals"))).toMatchObject({ k: "enum", members: ["a", "b"] })
    const mixed = declOf(input, param(input, "literalMembers"))
    expect(mixed.k).toBe("typeofUnion")
    const [first, second] = mixed.k === "typeofUnion" ? mixed.members : []
    expect(declOf(input, first)).toMatchObject({ k: "enum", members: ["a", "b"] })
    expect(second).toEqual({ k: "num" })
  })

  it("`typeof x` on such a union lowers to a typeof test (compared with a tag) and to a typeof value (`switch`, a return)", async () => {
    const { input } = await extracted()
    const body = (fn: string) => nodes(input.functions.find((f) => f.name === fn)?.body)
    expect(body("describe").some((e) => e.k === "typeTest" && e.op === "typeof" && e.value === "string")).toBe(true)
    expect(body("kindOf").some((e) => e.k === "typeTest" && e.op === "typeof" && e.value === null)).toBe(true)
    expect(body("orderByKind").filter((e) => e.k === "typeTest" && e.op === "typeof" && e.value === null)).toHaveLength(2)
  })

  it("the census shapes and every kind-preserving use extract; the uses that need the kind refuse with their existing codes", async () => {
    const { codes } = await extracted()
    for (const fn of ["issuePathLength", "joinPath", "describe", "kindOf", "widen", "lengthOrValue", "orderByKind", "truthy", "castToString", "labelText", "noteFlag", "pick", "optionalKind", "optionalNumber", "optionalIsOne", "optionalIsNotOne", "bothOptional", "nullOrOptional", "nullBoth", "literalMembers", "isA", "sameValue", "code", "firstId", "isBig", "onlyLiterals"]) {
      expect(codes.get(fn), fn).toEqual([])
    }
    // `forceType` itself: the union maps, and the ES global `String` has its row (T-P6-18); what remains is `String(a)` of
    // the union, whose conversion depends on the kind it holds, refused like the implicit ToString of one (TSL-E219).
    expect(codes.get("forceType")).toEqual(["TSL-E219"])
    expect(codes.get("prefixed")).toEqual(["TSL-E219"])
    expect(codes.get("templated")).toEqual(["TSL-E219"])
    // `x < y` on two `string | number` values is ECMA-262 IsLessThan since T-P6-20 (`rel`, tsir/0.13): it extracts.
    expect(codes.get("less")).toEqual([])
    // `number | bigint` is two numeric kinds: its arithmetic stays refused.
    expect(codes.get("negated")).toEqual(["TSL-E212"])
    // `null` and `undefined` together are the option of both nils since T-P6-56 (TSL-E123 before), over the union.
    expect(codes.get("nullable")).toEqual([])
    // A TypeScript `enum`'s members follow the enum's rules: `Dir | number` is not a union of primitive members.
    expect(codes.get("enumOrNumber")).toEqual(["TSL-E103"])
  })
})
