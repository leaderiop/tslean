import { resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import type { Node, TypeAliasDeclaration, VariableStatement } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, declarations, mapType } from "../src/types.ts"
import { closeKeptChecker, onKeptCheckerSync } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

/** T-P6-212: the type of an Effect Schema constant is the one the checker gives it. A second mapper read it from the text of the
 * constant's initializer: it refused the alias of a union whose values map (`TSL-E103`), and it gave a member of a union the tag
 * and the fields of a constant that shared the member's name. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/schema-union-text-mapper"

const bareName = (name: string): string => name.replace(/-[0-9a-f]{12}$/, "~")
const text = (type: TsirType, decls: ReadonlyMap<string, TsirModule["types"][number]>, depth = 0): string => {
  switch (type.k) {
    case "ref": {
      const name = bareName(type.decl.slice(type.decl.lastIndexOf("#") + 1))
      const decl = decls.get(type.decl)
      if (decl === undefined || depth > 1) return name
      if (decl.k === "record") return `${name} { ${decl.fields.map((f) => `${f.name}${f.optional ? "?" : ""}: ${text(f.type, decls, depth + 1)}`).join("; ")} }`
      if (decl.k === "union") return `${name} by ${decl.tagField} [${decl.variants.map((v) => `${String(v.tag)}: ${text({ k: "ref", decl: v.record }, decls, depth + 1)}`).join(", ")}]`
      return name
    }
    case "option": return `Opt<${text(type.some, decls, depth)}, ${type.none}>`
    case "array": return `${type.readonly ? "readonly " : ""}${text(type.elem, decls, depth)}[]`
    case "lit": return JSON.stringify(type.value)
    case "opaque": return type.origin.k === "lib" ? type.origin.name : type.origin.k
    default: return type.k
  }
}

/** Each alias `X` of a file with a function `atX`: the type of the alias, and the type of the value `atX` takes. A refusal is its code. */
function aliasAndValue(file: string): Record<string, readonly [string, string]> {
  return onKeptCheckerSync(() => withProject({ repoRoot: REPO, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }) => {
    const sourceFile = sourceFiles.find((f) => f.fileName.endsWith(`${DIR}/${file}`))!
    const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: REPO })
    collectTypeDecls(ctx, [sourceFile])
    const typeOf = (node: Node): string => {
      const mapped = mapType(ctx, adapter.typeAt(node)!, node)
      return "code" in mapped ? mapped.code : text(mapped, declarations(ctx))
    }
    const parameters = new Map<string, Node>()
    for (const statement of sourceFile.statements) {
      for (const declaration of (statement as unknown as Partial<VariableStatement>).declarationList?.declarations ?? []) {
        const [parameter] = (declaration.initializer as unknown as { readonly parameters?: readonly { readonly type: Node }[] }).parameters ?? []
        if (parameter !== undefined) parameters.set(adapter.nodeText(declaration.name), parameter.type)
      }
    }
    return Object.fromEntries(sourceFile.statements.flatMap((statement) => {
      const name = (statement as unknown as TypeAliasDeclaration).name as Node | undefined
      const value = name === undefined ? undefined : parameters.get(`at${adapter.nodeText(name)}`)
      return value === undefined ? [] : [[adapter.nodeText(name!), [typeOf(name!), typeOf(value)] as const]]
    }))
  }))
}

const twice = (expected: Record<string, string>) => Object.fromEntries(Object.entries(expected).map(([name, type]) => [name, [type, type]]))

async function extracted(file: string) {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const module = program.modules.find((m) => m.path === `${DIR}/${file}`) as TsirModule
  const decls = new Map(module.types.map((t) => [t.id, t] as const))
  const parameter = (name: string): string => text(module.functions.find((f) => f.name === name)!.params[0]!.type, decls)
  const refused = outcomes.filter((o) => o.decl.startsWith(`t:${DIR}/${file}#`) && o.codes.length > 0).map((o) => [o.decl.split("#")[1], ...o.codes])
  return { module, parameter, refused }
}

/** The messages of the unions of `tags.ts` refused `TSL-E103`, each once. */
async function tagDetails(): Promise<readonly string[]> {
  const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return [...new Set(program.diagnostics.filter((d) => d.code === "TSL-E103" && d.span.file === `${DIR}/tags.ts`).map((d) => d.message))]
}

describe("the type of a Schema constant is the checker's, at its alias as at a value (T-P6-212)", () => {
  it("a union of one member, of primitives, of literals, of nested unions, with nils and with transformations", () => {
    expect(aliasAndValue("unions.ts")).toEqual(twice({
      One: 'Record_tagA~ { _tag: "one"; a: num }',
      OneId: "ABPa { a: num }",
      OnePrim: "str",
      Empty: "TSL-E116",
      Prim: "StringOrNumber",
      Lits: "EnumXY",
      LitsNum: "num",
      LitsOf: "EnumPQR",
      Bools: "bool",
      NilPrim: "Opt<str, undef>",
      NilOne: "Opt<ABPa { a: num }, null>",
      NilUnion: "Opt<AB by _tag [pa: ABPa { a: num }, pb: ABPb { b: str }], undef>",
      Nest: "Nest by _tag [pa: NestPa { a: num }, pb: NestPb { b: str }, pc: NestPc { c: bool }]",
      NestIn: "NestIn by _tag [pa: NestInPa { a: num }, pc: NestInPc { c: bool }, pd: NestInPd { d: num }]",
      NestOnly: "AB by _tag [pa: ABPa { a: num }, pb: ABPb { b: str }]",
      NestPrim: "StringOrNumberOrBoolean",
      TransPrim: "NumberOrBoolean",
      TransField: "TransField by _tag [pb: TransFieldPb { b: str }, tr: TransFieldTr { n: num }]",
      Annotated: "Annotated by _tag [an: AnnotatedAn { n: num }, bn: AnnotatedBn { s: str }]",
      Branded: "TSL-E103",
      NoTag: "TSL-E103",
      Keys: "UntaggedKaKb~ { ka?: num; kb?: str }",
      KindTag: "KindTag by kind [k1: KindTagK1 { a: num }, k2: KindTagK2 {  }]",
      Mixed: "StringOrRecordM~",
      Members: "Members by _tag [me: MembersMe { e: num }, mf: MembersMf { f: num }]",
      Unknowns: "unknown",
      Dates: "StringOrDate",
    }))
  })

  it("a struct, a scalar and an array", () => {
    expect(aliasAndValue("structs.ts")).toEqual(twice({
      Struct: "RecordAB~ { a: num; b: str }",
      Tagged: 'Record_tagA~ { _tag: "tagged"; a: num }',
      NoFields: "TSL-E106",
      List: "RecordList~ { list: readonly num[] }",
      Inner: "RecordCInner~ { inner: RecordAB~ { a: num; b: str }; c: bool }",
      Optional: "RecordO~ { o?: num }",
      UnknownField: "RecordU~ { u: unknown }",
      Inherited: "TSL-E310",
      Str: "str",
      Lit: '"alone"',
      Numbers: "readonly num[]",
      Structs: "readonly RecordAB~ { a: num; b: str }[]",
      Renamed: "RecordAB~ { a: num; b: str }",
    }))
  })

  it("constants of the program's own `Schema`", () => {
    expect(aliasAndValue("own-schema.ts")).toEqual(twice({ Rec: "RecordA~ { a: str }", Arr: "str", Uni: "num" }))
  })

  it("an alias is refused only when its values are", async () => {
    expect((await extracted("unions.ts")).refused).toEqual([["Empty", "TSL-E116"], ["Branded", "TSL-E103"], ["NoTag", "TSL-E103"]])
    expect((await extracted("structs.ts")).refused).toEqual([["NoFields", "TSL-E106"], ["Inherited", "TSL-E310"]])
  })
})

describe("a constant says nothing about the type that shares its name (T-P6-212)", () => {
  it("a member of a union has its own fields and no tag of the constant", async () => {
    const { parameter, refused } = await extracted("same-name.ts")
    expect(refused).toEqual([])
    expect(parameter("either")).toBe('Untagged_tagNS~ { _tag?: "b"; n?: num; s?: str }')
    expect(parameter("both")).toBe("UntaggedPQ~ { p?: num; q?: num }")
    expect(parameter("kinds")).toBe('W by kind [e: WE { x: num }, f: WF { _tag: "F" }]')
  })
})

describe("one scan gives the tag of a union and of each member (T-P6-212)", () => {
  it("`_tag`, `kind` and `type` before the other names, each in its order", async () => {
    const { module } = await extracted("tags.ts")
    expect(module.types.flatMap((t) => (t.k === "union" ? [[t.name, t.tagField]] : []))).toEqual([["First", "_tag"], ["Second", "kind"], ["Third", "b"]])
  })

  it("a literal the checker cannot give exactly is refused as the tag under a conventional name, as a field under another", async () => {
    expect((await extracted("tags.ts")).refused).toEqual([["Inexact", "TSL-E100"], ["InexactTag", "TSL-E103"], ["InexactCode", "TSL-E100"], ["InexactName", "TSL-E100"]])
    const details = await tagDetails()
    expect(details).toEqual([expect.stringContaining("a tag property's string literal holds U+FFFD")])
  })

  it("a field whose name the checker cannot give exactly refuses the union, and is never left out of the variant", async () => {
    const { program } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
    const details = program.diagnostics.filter((d) => d.code === "TSL-E100" && d.message.includes("union InexactName: ")).map((d) => d.message)
    expect([...new Set(details)]).toEqual([expect.stringContaining("a property name holds U+FFFD")])
  })
})

describe("a union declared later claims its variants, however its alias names it (T-P2-77, T-P6-212)", () => {
  it.each([
    ["OfInstance", "NumResOk"],
    ["OfExclude", "SubS"],
    ["OfQuery", "ScTypeSc"],
    ["OfIndex", "SxTypeSx"],
    ["OfHeld", "SeTypeSe"],
    ["OfNilable", "NilableNa"],
  ])("a field of %s is %s", async (union, variant) => {
    const { module } = await extracted("order.ts")
    const holder = module.types.find((t) => t.k === "record" && t.name.startsWith(union) && t.fields.some((f) => f.name === "inner"))
    const inner = holder?.k === "record" ? holder.fields.find((f) => f.name === "inner")!.type : undefined
    expect(inner).toEqual({ k: "ref", decl: `t:${DIR}/order.ts#${variant}` })
  })

  it.each([
    ["one", "ByExcludeOne"],
    ["two", "ByInstanceTwo"],
    ["three", "ByQueryThree"],
  ])("the member `%s` is %s, not the variant of an earlier union with the same fields", async (field, variant) => {
    const { module } = await extracted("same-shape.ts")
    const holder = module.types.find((t) => t.k === "record" && t.fields.some((f) => f.name === field))
    expect(holder?.k === "record" ? holder.fields.map((f) => f.type) : undefined).toEqual([{ k: "ref", decl: `t:${DIR}/same-shape.ts#${variant}` }])
  })
})
