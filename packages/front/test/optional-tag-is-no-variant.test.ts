import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { missingOnWidening } from "../src/ownership/exact.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-337: a record is the variant of a union only if its tag is required, as the variant's is. The variant's record holds no tag, so
 * `{ _tag?: "A"; v }` read at it was always tagged. `packages/translate/test/optional-tag-is-no-variant.test.ts` compares the emitted Lean
 * with Node. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/optional-tag-is-no-variant"

const fixture = memoInTests(async () => await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO }))
const moduleOf = async (file: string): Promise<TsirModule> => (await fixture()).program.modules.find((m) => m.path === `${DIR}/${file}`)!

/** The record of the parameter of a function: its fields, `?` after the name of an optional one. */
function parameter(module: TsirModule, name: string): readonly string[] {
  const type = module.functions.find((f) => f.name === name)!.params[0]!.type
  const decl = type.k === "ref" ? module.types.find((t) => t.id === type.decl) : undefined
  if (decl?.k !== "record") throw new Error(`${name} takes no record`)
  return decl.fields.map((f) => `${f.name}${f.optional ? "?" : ""}`)
}

describe("a record whose tag may be absent is no variant (T-P6-337)", () => {
  it("every declaration of the fixture is extracted", async () => {
    const { outcomes } = await fixture()
    expect(outcomes.filter((o) => o.codes.length > 0)).toEqual([])
  })

  it("has its tag as a field: written in place, an instance of a generic, a boolean tag, a required tag that may be undefined", async () => {
    const module = await moduleOf("input.ts")
    for (const name of ["fromInput", "ofGeneric", "ofAlias"]) expect(parameter(module, name), name).toEqual(["_tag?", "v"])
    expect(parameter(module, "fromFlag")).toEqual(["ok?", "v"])
    expect(parameter(module, "orUndefined")).toEqual(["_tag", "v"])
  })

  it("control: with a required tag it is the variant, whose record leaves the tag out", async () => {
    expect(parameter(await moduleOf("input.ts"), "required")).toEqual(["v"])
  })

  it("is decided the same where the records are met before the union", async () => {
    const module = await moduleOf("union-last.ts")
    expect(parameter(module, "optional")).toEqual(["kind?", "n"])
    expect(parameter(module, "required")).toEqual(["n"])
    const holder = module.types.find((t) => t.k === "record" && t.name === "Holder") as Extract<TsirTypeDecl, { readonly k: "record" }>
    const names = holder.fields.map((f) => (f.type.k === "ref" ? f.type.decl.slice(f.type.decl.indexOf("#") + 1).replace(/-.*/, "") : f.type.k))
    expect(names).toEqual(["RecordKindN", "LateL"])
  })
})

describe("the tag of a variant is not missing where the variant is widened (T-P6-337)", () => {
  const num: TsirType = { k: "num" }
  const record = (name: string, fields: Extract<TsirTypeDecl, { readonly k: "record" }>["fields"], constant?: readonly [string, string]): TsirTypeDecl => ({ k: "record", id: `t:x.ts#${name}`, name, fields, exact: true, ...(constant === undefined ? {} : { constants: [{ name: constant[0], value: constant[1] }] }) }) as unknown as TsirTypeDecl
  const field = (name: string, type: TsirType, optional: boolean) => ({ name, type, optional })
  const tag: TsirType = { k: "lit", value: "A" }
  const declarations = [
    record("UA", [field("v", num, false)], ["_tag", "A"]),
    record("UB", [field("v", num, false)], ["_tag", "B"]),
    record("Plain", [field("v", num, false)]),
    record("Tagged", [field("_tag", tag, true), field("v", num, false)]),
    record("Kind", [field("kind", tag, true), field("v", num, false)]),
    { k: "union", id: "t:x.ts#U", name: "U", tagField: "_tag", variants: [{ tag: "A", record: "t:x.ts#UA" }, { tag: "B", record: "t:x.ts#UB" }] } as unknown as TsirTypeDecl,
    // `Wide` has a field only its member `B` may lack: a record of no known tag may land there.
    record("WA", [field("v", num, false)], ["_tag", "A"]),
    record("WB", [field("v", num, false), field("note", num, true)], ["_tag", "B"]),
    { k: "union", id: "t:x.ts#Wide", name: "Wide", tagField: "_tag", variants: [{ tag: "A", record: "t:x.ts#WA" }, { tag: "B", record: "t:x.ts#WB" }] } as unknown as TsirTypeDecl,
    record("Required", [field("_tag", tag, false), field("v", num, false)]),
    record("Text", [field("_tag", { k: "str" }, false), field("v", num, false)]),
    record("Other", [field("v", num, false), field("w", num, false)], ["kind", "A"]),
    { k: "union", id: "t:x.ts#ByKind", name: "ByKind", tagField: "kind", variants: [{ tag: "A", record: "t:x.ts#Other" }, { tag: "C", record: "t:x.ts#Text" }] } as unknown as TsirTypeDecl,
  ]
  const decls = new Map(declarations.map((d) => [d.id as string, d]))
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:x.ts#${name}` }) as unknown as TsirType
  const missing = (from: string, to: string): unknown => missingOnWidening(ref(from), ref(to), decls)

  it("at the field its union is told apart by, and at no other", () => {
    expect(missing("UA", "Tagged")).toBeUndefined()
    expect(missing("UA", "Kind")).toMatchObject({ path: "kind" })
  })

  it("a record lands in the variant of its tag, and in any when it may have none, is any text, or is in another field", () => {
    for (const name of ["Required", "UA"]) expect(missing(name, "Wide"), name).toBeUndefined()
    for (const name of ["Tagged", "Text", "Other"]) expect(missing(name, "Wide"), name).toMatchObject({ path: "note" })
  })

  it("control: a record of no union lacks it", () => {
    expect(missing("Plain", "Tagged")).toMatchObject({ path: "_tag" })
  })
})
