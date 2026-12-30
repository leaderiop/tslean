import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { FORM_REFUSALS, typeTable, valueCodec } from "@ts-lean/tsir"
import { leanKeyKind, leanDecoder } from "../src/codec.ts"
import { leanNumLiteral } from "../src/print.ts"
import { translate } from "../src/translation.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/* T-VAL-05: the record and union codecs are rendered from value forms into the declaring module's own file
 * (`namespace <Module>.Codec`, after the types and before the functions): plain `def`s outside a recursive group
 * in dependency order, one `mutual` block of `partial def`s per recursive group, a comment line for a declaration
 * with no codec whose reason is the codec's own text. The oracle file only references them. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const id = (name: string): `t:${string}#${string}` => `t:p.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) as never })
const record = (name: string, fields: readonly { readonly name: string; readonly type: TsirType; readonly optional?: boolean }[]): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, exact: true, fields: fields.map((f) => ({ name: f.name, type: f.type, optional: f.optional ?? false, readonly: false })) }) as never

const TYPES: readonly TsirTypeDecl[] = [
  // declared out of dependency order on purpose: Holder uses Leaf and Tree
  record("Holder", [{ name: "leaf", type: ref("Leaf") }, { name: "tree", type: ref("Tree") }]),
  record("Leaf", [{ name: "n", type: NUM }]),
  record("Tree", [{ name: "value", type: NUM }, { name: "kids", type: { k: "array", elem: ref("Tree"), readonly: false } }]),
  { k: "union", id: id("Shape"), name: "Shape", tagField: "_tag", variants: [{ tag: "A", record: id("ShapeA") }, { tag: "B", record: id("ShapeB") }] } as never,
  record("ShapeA", [{ name: "a", type: NUM }]),
  record("ShapeB", [{ name: "b", type: STR, optional: true }]),
]

const mod = (types: readonly TsirTypeDecl[], functions = [] as ReturnType<typeof functionOf>[]) => moduleOf("p.ts", { types, functions })
const fileOf = (types: readonly TsirTypeDecl[], functions = [] as ReturnType<typeof functionOf>[]): { readonly file: string; readonly translation: ReturnType<typeof translate> } => {
  const translation = translate([mod(types, functions)])
  return { file: translation.files[translation.modules.get("p.ts")!.file]!, translation }
}
const codecLines = (file: string): readonly string[] => {
  const lines = file.split("\n")
  const from = lines.findIndex((l) => l.startsWith("namespace ") && l.endsWith(".Codec"))
  return from < 0 ? [] : lines.slice(from, lines.findIndex((l, i) => i > from && l.startsWith("end ")) + 1)
}

describe("the one writer of each Lean literal (T-VAL-05)", () => {
  it("no definition, import or call of the deleted per-file writers survives in the translator source (F3)", () => {
    const src = join(import.meta.dirname, "../src")
    const under = (dir: string): readonly string[] => readdirSync(join(src, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? under(join(dir, e.name)) : [join(dir, e.name)]))
    const text = under("").filter((f) => f.endsWith(".ts")).map((f) => [f, readFileSync(join(src, f), "utf8")] as const)
    expect(text.length).toBeGreaterThan(10)
    for (const pattern of [/\bleanStr\b/, /\btslValueEncoder\b/, /\bresolveAlias\b/, /\bfunction numLiteral\b/, /\bfunction leanStr\b/, /\bfunction codec\(/, /\bfunction tupleCodec\b/, /\bfunction keyKind\b/]) {
      expect(text.filter(([, t]) => pattern.test(t)).map(([f]) => f), String(pattern)).toEqual([])
    }
  })
})

describe("the <Module>.Codec block of a module file (T-VAL-05)", () => {
  it("sits between the types and the functions; plain defs in dependency order, one mutual block of partial defs per recursive group", () => {
    const { file } = fileOf(TYPES, [functionOf("p.ts", "f", { params: { s: ref("Shape") }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span: SPAN } }] as never })])
    const lines = file.split("\n")
    const typesAt = lines.findIndex((l) => /^(structure|abbrev) Record_Leaf/.test(l.trim()))
    const codecAt = lines.findIndex((l) => l.startsWith("namespace ") && l.endsWith(".Codec"))
    const funsAt = lines.findIndex((l) => l.startsWith("def f "))
    expect(typesAt).toBeGreaterThan(-1)
    expect(codecAt).toBeGreaterThan(typesAt)
    expect(funsAt).toBeGreaterThan(codecAt)
    const block = codecLines(file)
    const at = (name: string): number => block.findIndex((l) => l.includes(`def ${name} `) || l.trimEnd().endsWith(`def ${name}`))
    // Leaf, ShapeA, ShapeB precede what mentions them; none of these is recursive, so plain `def`
    for (const name of ["enc_Record_Leaf", "dec_Record_Leaf", "enc_Union_Shape", "dec_Union_Shape", "enc_Record_Holder"]) {
      const line = block.find((l) => l.includes(` ${name} `))
      expect(line, name).toBeDefined()
      expect(line!.trimStart().startsWith("def "), `${name} is a plain def`).toBe(true)
    }
    expect(at("enc_Record_Leaf")).toBeLessThan(at("enc_Record_Holder"))
    expect(at("enc_Record_ShapeA")).toBeLessThan(at("enc_Union_Shape"))
    expect(at("enc_Record_Tree")).toBeLessThan(at("enc_Record_Holder"))
    // Tree is self-recursive (through an array): its pair is a mutual block of partial defs
    const treeAt = block.findIndex((l) => l.includes(" enc_Record_Tree "))
    expect(block[treeAt]!.trimStart().startsWith("partial def ")).toBe(true)
    expect(block.slice(0, treeAt).reverse().find((l) => /^\s*(mutual|end|def|partial def)/.test(l))!.trim()).toBe("mutual")
    expect(block.filter((l) => l.trim() === "mutual").length).toBe(1)
    // Tree's pair is the only partial one (Shape and its records are not recursive)
    expect(block.filter((l) => l.includes("partial def ")).map((l) => l.trim().split(" ")[2])).toEqual(["enc_Record_Tree", "dec_Record_Tree"])
  })

  it("the oracle file references the codecs and defines none", () => {
    const { translation } = fileOf(TYPES, [functionOf("p.ts", "f", { params: { s: ref("Shape"), h: ref("Holder") }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span: SPAN } }] as never })])
    const oracle = translation.files[`${translation.root}/P/Oracle.lean`] ?? translation.files[Object.keys(translation.files).find((k) => k.endsWith("/Oracle.lean") && k !== `${translation.root}/Oracle.lean`)!]!
    expect(oracle).not.toMatch(/def (enc|dec)_/)
    expect(oracle).toContain(".Codec.dec_Union_Shape")
    expect(oracle).toContain(".Codec.dec_Record_Holder")
    expect(oracle).toContain("import TsLeanCorpus.P")
  })

  it("a declaration with no codec is a comment line with the codec's own reason, and so is every declaration that mentions it", () => {
    const types = [
      record("Big", [{ name: "x", type: { k: "bigint" } as never }]),
      record("Holder", [{ name: "b", type: ref("Big") }]),
      record("Ok", [{ name: "n", type: NUM }]),
    ]
    const codec = valueCodec(typeTable(types))
    const bigWhy = (codec.recordForm(id("Big")) as { readonly refused: string }).refused
    const holderWhy = (codec.recordForm(id("Holder")) as { readonly refused: string }).refused
    expect(bigWhy).toBe(`field x: ${FORM_REFUSALS.bigint}`)
    const fn = functionOf("p.ts", "take", { params: { h: ref("Holder") }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span: SPAN } }] as never })
    const { file, translation } = fileOf(types, [fn])
    const block = codecLines(file).join("\n")
    expect(block).toContain(`-- no codec for Big: ${bigWhy}`)
    expect(block).toContain(`-- no codec for Holder: ${holderWhy}`)
    expect(block).toContain("def enc_Record_Ok ")
    expect(block).not.toMatch(/def (enc|dec)_Record_(Big|Holder)/)
    // the oracle entry's reason is the codec's text for the type, byte for byte
    const entry = translation.oracle.find((e) => e.name === "take")!
    const outcome = codec.form(ref("Holder")) as { readonly refused: string }
    expect(entry.refused).toBe(outcome.refused)
    expect(outcome.refused).toBe(FORM_REFUSALS.noCodec("Holder", holderWhy))
  })

  it("a lone surrogate in a field name or a tag has no Lean String: the declaration is refused with a comment, and what mentions it", () => {
    const types = [
      record("Odd", [{ name: "\uD800k", type: NUM }]),
      record("Wraps", [{ name: "odd", type: ref("Odd") }]),
      record("Fine", [{ name: "k", type: NUM }]),
    ]
    const { file } = fileOf(types)
    const block = codecLines(file).join("\n")
    expect(block).toMatch(/-- no codec for Odd: the name .* contains a lone surrogate/)
    expect(block).toMatch(/-- no codec for Wraps: type Odd has no codec: the name .* contains a lone surrogate/)
    expect(block).toContain("def enc_Record_Fine ")
    expect(file.split("\n").every((l) => !l.includes("�"))).toBe(true)
  })

  it("the refusal closes over references whatever the declaration order, through a chain, a list and a union variant (F4: M10)", () => {
    // declared users first, the lone-surrogate record last: a single pass in declaration order would miss every one
    const types = [
      record("Top", [{ name: "mid", type: ref("Mid") }]),
      record("Mid", [{ name: "xs", type: { k: "array", elem: ref("Odd"), readonly: false } as never }]),
      { k: "union", id: id("Sum"), name: "Sum", tagField: "_tag", variants: [{ tag: "G", record: id("SumG") }, { tag: "O", record: id("SumO") }] } as never,
      record("SumG", [{ name: "n", type: NUM }]),
      record("SumO", [{ name: "odd", type: ref("Odd") }]),
      record("Odd", [{ name: "\uD800k", type: NUM }]),
      record("Good", [{ name: "n", type: NUM }]),
    ]
    const fn = functionOf("p.ts", "take", { params: { t: ref("Top"), s: ref("Sum") }, result: NUM, body: [{ k: "return", value: { k: "lit", value: 1, type: NUM, span: SPAN } }] as never })
    const { file, translation } = fileOf(types, [fn])
    const block = codecLines(file).join("\n")
    for (const name of ["Odd", "Mid", "Top", "SumO", "Sum"]) {
      expect(block, name).toMatch(new RegExp(`-- no codec for ${name}: `))
      expect(block, name).not.toMatch(new RegExp(`def (enc|dec|encS)_(Record|Union)_${name} `))
    }
    expect(block).toMatch(/-- no codec for Sum: variant O of Sum has no codec: type Odd has no codec/)
    // the others keep theirs
    for (const name of ["Good", "SumG"]) expect(block, name).toContain(`def enc_Record_${name} `)
    // and the oracle says no for what mentions a refused declaration
    const entry = translation.oracle.find((e) => e.name === "take")!
    expect(entry.refused).toBeDefined()
  })

  it("a module without a record or union has no Codec namespace", () => {
    const { file } = fileOf([{ k: "enum", id: id("E") as never, name: "E", members: ["a", "b"] }])
    expect(codecLines(file)).toEqual([])
  })

  it("`name?: T` and `name?: T | undefined` are both one Option field: the codec of the optional field is the element's", () => {
    const types = [record("Opt", [
      { name: "a", type: NUM, optional: true },
      { name: "b", type: { k: "option", some: NUM, none: "undef" } as never, optional: true },
      { name: "c", type: { k: "option", some: NUM, none: "undef" } as never },
    ])]
    const block = codecLines(fileOf(types).file).join("\n")
    expect(block).toContain('TsLean.Oracle.optField fields "a" TsLean.Oracle.decNum')
    expect(block).toContain('TsLean.Oracle.optField fields "b" TsLean.Oracle.decNum')
    expect(block).toContain('TsLean.Oracle.reqField fields "c" (TsLean.Oracle.decOption TsLean.Oracle.decNum)')
    expect(block).toContain('TsLean.Oracle.optEnc "b" TsLean.Oracle.encNum x.b')
  })

  it("the one number-literal writer: exact integers (a negative one parenthesised), a fraction by the value of its double, the specials", () => {
    expect(leanNumLiteral(3)).toBe("(TsLean.JsNum.int 3)")
    expect(leanNumLiteral(-5)).toBe("(TsLean.JsNum.int (-5))")
    expect(leanNumLiteral(-0)).toBe("TsLean.JsNum.negZero")
    expect(leanNumLiteral(0.5)).toBe("(TsLean.JsNum.frac ⟨false, 0, 0⟩)")
    expect(leanNumLiteral(-2.25)).toBe("(TsLean.JsNum.frac ⟨true, 4, 1⟩)")
    expect(leanNumLiteral(0.1)).toBe("(TsLean.JsNum.frac ⟨false, 1801439850948198, 54⟩)")
    expect(leanNumLiteral(0.1 + 0.2)).not.toBe(leanNumLiteral(0.3))
    expect(leanNumLiteral(Number("0.1000000000000000055"))).toBe(leanNumLiteral(0.1))
    expect(leanNumLiteral(5e-324)).toBe("(TsLean.JsNum.frac ⟨false, 0, 1073⟩)")
    expect(leanNumLiteral(-5e-324)).toBe("(TsLean.JsNum.frac ⟨true, 0, 1073⟩)")
    expect(leanNumLiteral(2 ** 52 - 0.5)).toBe("(TsLean.JsNum.frac ⟨false, 4503599627370495, 0⟩)")
    expect(leanNumLiteral(Number("9007199254740993"))).toBe("(TsLean.JsNum.int 9007199254740992)")
    expect(leanNumLiteral(Number.MAX_VALUE)).toBe(`(TsLean.JsNum.int ${2n ** 1024n - 2n ** 971n})`)
    expect(leanNumLiteral(1e999)).toBe("TsLean.JsNum.posInf")
    expect(leanNumLiteral(Number.NaN)).toBe("TsLean.JsNum.nan")
    expect(leanNumLiteral(Infinity)).toBe("TsLean.JsNum.posInf")
    expect(leanNumLiteral(-Infinity)).toBe("TsLean.JsNum.negInf")
    // the oracle's literal and key renderings are the same writer
    expect(leanKeyKind({ k: "numIn", members: [-1, 2] })).toBe("(TsLean.Oracle.KeyKind.numIn [(TsLean.JsNum.int (-1)), (TsLean.JsNum.int 2)])")
    const view = { refused: new Map(), decls: new Map(), names: {}, structural: new Set() } as never
    expect(leanDecoder({ k: "numLit", value: -7 }, view)).toBe("(TsLean.Oracle.decLitNum (TsLean.JsNum.int (-7)))")
  })
})
