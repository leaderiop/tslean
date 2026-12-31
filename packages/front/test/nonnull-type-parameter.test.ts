import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"

/** T-P6-265: `f?: T` and `NonNullable<T>` in an instance of a generic function. The values are compared with Node in
 * `packages/translate/test/nonnull-type-parameter.test.ts`. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REFUSED = "packages/front/test/fixtures/nonnull-type-parameter"
const ACCEPTED = "packages/translate/test/fixtures/nonnull-type-parameter"
const str: TsirType = { k: "str" }

/** A mapped type beside the parameter lists no properties: taken for `{}`, the fields of its argument were lost. */
const MAPPED = Object.fromEntries(["partial", "required", "readonlyOf", "recordOf", "pick", "omit", "ownMapped", "boxed"].map((name) => [name, ["TSL-E108"]]))

describe("a type parameter without its nils (T-P6-265)", () => {
  it("the record of an instance is that of the same type at concrete arguments", async () => {
    const { program, outcomes } = await extractProgram(`${ACCEPTED}/tsconfig.json`, { repoRoot: REPO })
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual([])
    const [module] = program.modules
    const f = (args: string): unknown => module!.types.flatMap((d) => (d.id.endsWith(`#Box__${args}`) && d.k === "record" ? d.fields : []))
    expect(f("str")).toEqual([{ name: "f", type: str, optional: true }])
    expect(f("opt(str,undef)")).toEqual([{ name: "f", type: str, optional: true, admitsUndefined: true }])
    // A `null` is a value of the field, and no missing key.
    expect(f("opt(str,null)")).toEqual([{ name: "f", type: { k: "option", some: str, none: "both" }, optional: true }])
    expect(f("opt(str,both)")).toEqual([{ name: "f", type: { k: "option", some: str, none: "both" }, optional: true, admitsUndefined: true }])
    const same = module!.functions.filter((fn) => fn.name.startsWith("same__opt(str,"))
    expect(same.map((fn) => fn.params[0]!.type)).toEqual([str, str, str])
    // `T | undefined` with `T = string | undefined` has one `undefined`.
    expect(JSON.stringify(module)).not.toContain('"some":{"k":"option"')
  })

  it("an instance that is made before any concrete use has the same record", async () => {
    const { program } = await extractProgram(`${REFUSED}/tsconfig.json`, { repoRoot: REPO })
    const fields = (args: string): unknown => program.modules[0]!.types.flatMap((d) => (d.id.endsWith(`#Own__${args}`) && d.k === "record" ? d.fields : []))
    expect(fields("opt(str,undef)")).toEqual([{ name: "g", type: str, optional: true, admitsUndefined: true }])
    expect(fields("opt(str,null)")).toEqual([{ name: "g", type: { k: "option", some: str, none: "both" }, optional: true }])
  })

  it("a member of an intersection that forbids the `undefined` of the argument forbids it in the record", async () => {
    const { program } = await extractProgram(`${REFUSED}/tsconfig.json`, { repoRoot: REPO })
    const [module] = program.modules
    const type = module!.functions.find((fn) => fn.name.startsWith("narrow__"))?.params[0]?.type
    const record = module!.types.find((d) => type?.k === "ref" && d.id === type.decl)
    expect(record?.k === "record" ? record.fields : type).toEqual([{ name: "g", type: str, optional: true }])
  })

  it("`{}` takes nothing from a type with no nil", async () => {
    const { program } = await extractProgram(`${REFUSED}/tsconfig.json`, { repoRoot: REPO })
    const params = (name: string): unknown => program.modules[0]!.functions.find((fn) => fn.name === name)?.params.map((p) => p.type)
    expect(params("plainNumber")).toEqual([{ k: "num" }, { k: "bool" }])
  })

  it("more than `{}` beside the parameter, and an argument with no value but a nil, stay refused", async () => {
    const { outcomes } = await extractProgram(`${REFUSED}/tsconfig.json`, { repoRoot: REPO })
    const codes = Object.fromEntries(outcomes.flatMap((o) => (o.status === "refused" ? [[o.decl.slice(o.decl.indexOf("#") + 1).split("__")[0]!, o.codes] as const] : [])).filter(([name]) => !name.startsWith("only")))
    expect(codes).toEqual({ putNull: ["TSL-E123"], putUndefined: ["TSL-E108"], beside: ["TSL-E103"], besideLiteral: ["TSL-E103"], either: ["TSL-E103"], taken: ["TSL-E103"], something: ["TSL-E108"], more: ["TSL-E108"], anyObject: ["TSL-E108"], never: ["TSL-E108"], ...MAPPED, indexed: ["TSL-E116"], conditional: ["TSL-E105"], over: ["TSL-E216"], overNoInfer: ["TSL-E216"], overBox: ["TSL-E216"], overAlias: ["TSL-E216"], assigned: ["TSL-E214"] })
    expect(outcomes.find((o) => o.decl.endsWith("#overText"))?.status).toBe("extracted")
  })

  it("a call of itself with `B | undefined` ends where `B` has `undefined`", async () => {
    const { program } = await extractProgram(`${REFUSED}/tsconfig.json`, { repoRoot: REPO })
    const instances = (name: string): readonly string[] => program.modules[0]!.functions.map((fn) => fn.name).filter((fn) => fn.startsWith(`${name}__`)).sort()
    expect(instances("again")).toEqual(["again__opt(num,undef)_str", "again__opt(str,undef)_str", "again__str_opt(num,undef)"])
    expect(instances("chain")).toEqual(["chain__num", "chain__opt(num,undef)"])
  })

  it("a `null` or an `undefined` within a `NoInfer` is a value of the optional field", async () => {
    const { program } = await extractProgram(`${REFUSED}/tsconfig.json`, { repoRoot: REPO })
    const [module] = program.modules
    const field = (name: string): unknown => {
      const type = module!.functions.find((fn) => fn.name.startsWith(name))?.params[0]?.type
      const record = module!.types.find((d) => type?.k === "ref" && d.id === type.decl)
      return record?.k === "record" ? record.fields[0] : type
    }
    const n: TsirType = { k: "ref", decl: `t:${REFUSED}/input.ts#N` }
    expect(field("noInferNull")).toEqual({ name: "g", type: { k: "option", some: n, none: "both" }, optional: true })
    expect(field("noInferUndefined")).toEqual({ name: "g", type: { k: "option", some: n, none: "undef" }, optional: true, admitsUndefined: true })
    expect(field("inner__opt(str,null)")).toEqual({ name: "h", type: { k: "option", some: str, none: "both" }, optional: true })
    expect(field("inner__opt(str,undef)")).toEqual({ name: "h", type: str, optional: true, admitsUndefined: true })
    expect(field("innerNull__str")).toEqual({ name: "i", type: { k: "option", some: str, none: "both" }, optional: true })
  })
})
