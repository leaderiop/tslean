import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { LibModelId, TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { externalOperands, jsonParseShape, jsonStringifyShape } from "@ts-lean/tsir/builtins"
import type { ExternalCall, OperandCheck, TypeResolver } from "@ts-lean/tsir/builtins"
import { decoderOf, encoderOf } from "../src/adapters/json.ts"
import { externalSignature } from "../src/externals.ts"
import type { FacadeLean } from "../src/facade.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { PRODUCT_LIMIT, isStructure, products, structureNames, tupleForms } from "../src/tuple-forms.ts"
import { leanType } from "../src/types.ts"
import * as values from "./fixtures/tuple-structures/values.ts"
import { HEADER, lean } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { expectRejected } from "./support/rejected.ts"
import { STRUCTURE_FROM, withSmallStructures } from "./support/small-structures.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

const recorded = recordings(import.meta.url)

/** T-P6-450: a tuple that is too large for a product in Lean is a structure. Here the bound is low, so that a few members are enough. The last block
 * reads the text at the bound that users have; what Lean takes to build that text is in the document (EL-COMP-008). */
const LOW = 20
beforeEach(() => {
  products.limit = LOW
})
afterEach(() => {
  products.limit = PRODUCT_LIMIT
})

const DIR = "packages/translate/test/fixtures/tuple-structures"
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
const pairs = (levels: number, leaf: TsirType = NUM): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => tuple(t, t), leaf)
const NONE: ReadonlyMap<string, TsirTypeDecl> = new Map()

describe("which tuples are structures", () => {
  it("one over the bound: 4 levels of pairs have 31 parts, 3 have 15", () => {
    expect([3, 4].map((levels) => tupleForms(NONE).size(pairs(levels)))).toEqual([15, 31])
    expect([3, 4, 5].map((levels) => isStructure(pairs(levels), NONE))).toEqual([false, true, true])
    products.limit = 31
    expect([4, 5].map((levels) => isStructure(pairs(levels), NONE))).toEqual([false, true])
    expect(tupleForms(NONE, 30).isStructure(pairs(4))).toBe(true)
  })

  it("only where two members have parts: an entry of a map stays the product that the library gives", () => {
    for (const value of [pairs(4), pairs(9), list(pairs(4))]) expect(isStructure(tuple(STR, value), NONE)).toBe(false)
    expect(isStructure(tuple(STR, pairs(3), list(pairs(3))), NONE)).toBe(true)
    // A tuple of one member is that member, and no other type is a structure of its own.
    expect(isStructure(tuple(pairs(4)), NONE)).toBe(false)
    expect(isStructure(tuple(tuple(tuple(STR)), pairs(5)), NONE)).toBe(false)
    expect(isStructure(list(pairs(4)), NONE)).toBe(false)
  })

  it("through the names of aliases, and a record is one part", () => {
    const decls = new Map<string, TsirTypeDecl>([
      ["t:a.ts#Four", { k: "alias", id: "t:a.ts#Four", name: "Four", target: pairs(4) }],
      ["t:a.ts#R", { k: "record", id: "t:a.ts#R", name: "R", exact: true, fields: [{ name: "a", type: pairs(4), optional: false }] }],
    ])
    expect(isStructure({ k: "ref", decl: "t:a.ts#Four" }, decls)).toBe(true)
    expect(isStructure(pairs(3, { k: "ref", decl: "t:a.ts#R" }), decls)).toBe(false)
  })

  it("none that leads back to the declaration which holds it: a type without a declaration has no name in a `mutual` block", () => {
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:a.ts#${name}` })
    const record = (name: string, type: TsirType): readonly [string, TsirTypeDecl] => [`t:a.ts#${name}`, { k: "record", id: `t:a.ts#${name}`, name, exact: true, fields: [{ name: "held", type, optional: false }] }]
    const decls = new Map<string, TsirTypeDecl>([
      record("Tree", pairs(4, { k: "option", some: ref("Branch"), none: "null" })), record("Branch", list(ref("Tree"))), ["t:a.ts#Alias", { k: "alias", id: "t:a.ts#Alias", name: "Alias", target: ref("Branch") }],
      // A cycle without a large tuple, and a declaration outside that leads to one with.
      record("Small", list(ref("Small"))), record("Above", ref("Tree")), record("Lost", ref("Nowhere")),
    ])
    const asked = ["Tree", "Branch", "Alias", "Small", "Above", "Lost"].map((name) => [name, isStructure(pairs(4, ref(name)), decls)])
    expect(Object.fromEntries(asked)).toEqual({ Tree: false, Branch: false, Alias: false, Small: true, Above: true, Lost: false })
    // One of other parts in the same program is a structure as before.
    expect(isStructure(pairs(4), decls)).toBe(true)
  })

  it("the text of one is its name: whoever has no names is stopped at once, at any depth", () => {
    const names = {} as LeanNames
    expect(() => leanType(pairs(1000), { names })).toThrow("this tuple is a structure of `Shapes.lean`")
    expect(() => leanType(list(pairs(4)), { names, decls: NONE })).toThrow("this tuple is a structure")
    expect(leanType(pairs(4), { names, shared: () => "Named" })).toBe("Named")
    expect(leanType(pairs(3), { names })).toMatch(/^\(\(/)
  })

  it("types that are one Lean type have one size: what the text does not have is not counted", () => {
    const fn = (params: TsirType[], result: TsirType = NUM, throws: TsirType | null = null): TsirType => ({ k: "fn", params, result, throws })
    const lib = (model: LibModelId, ...args: TsirType[]): TsirType => ({ k: "lib", model, args })
    const map = (value: TsirType): TsirType => ({ k: "map", key: STR, value })
    const option = (some: TsirType, none: "null" | "undef"): TsirType => ({ k: "option", some, none })
    const UNDEF: TsirType = { k: "undef" }
    const context = { names: {} as LeanNames }
    const same: readonly (readonly [TsirType, TsirType])[] = [
      [fn([]), fn([UNDEF])], [fn([NUM]), fn([NUM], NUM, pairs(3))], [lib("pkg:x/y#Z"), lib("pkg:x/y#Z", pairs(3))],
      [lib("pkg:effect/Option#Option", NUM), option(NUM, "null")], [option(NUM, "null"), option(NUM, "undef")],
    ]
    // The tuple of the review: 16 levels, then twice 15, 14 and 13.
    const around = (leaf: TsirType): TsirType => { const at = (levels: number) => pairs(levels, leaf); return tuple(at(4), at(3), at(3), at(2), at(2), at(1), at(1)) }
    for (const [a, b] of same) {
      expect(leanType(a, context)).toBe(leanType(b, context))
      for (const [one, other] of [[a, b], [around(a), around(b)]] as const) {
        const [size, its] = [one, other].map((type) => tupleForms(NONE).size(type))
        expect(its).toBe(size)
        for (const limit of [size! - 1, size!]) expect(tupleForms(NONE, limit).isStructure(other)).toBe(tupleForms(NONE, limit).isStructure(one))
      }
    }
    expect([fn([]), map(NUM), { k: "set", elem: STR, readonly: true } as TsirType].map((type) => tupleForms(NONE).size(type))).toEqual([3, 2, 1])
  })

  it("the rest of a structure is asked by itself", () => {
    const eight = pairs(3)
    const names = (type: TsirType): readonly string[] => structureNames(type, NONE, (part) => String(tupleForms(NONE).size(part)))
    expect(names(tuple(eight, eight, eight))).toEqual(["47", "31"])
    expect(names(tuple(eight, NUM, NUM, eight))).toEqual(["35"])
    expect(names(tuple(eight, NUM, NUM))).toEqual([])
    const t = tuple(eight, NUM, eight)
    expect(tupleForms(NONE).rest(t as never)).toBe(tupleForms(NONE).rest(t as never))
  })
})

const textOf = async (): Promise<{ readonly modules: readonly TsirModule[]; readonly shapes: string; readonly input: string; readonly oracle: string }> => {
  const modules = (await recorded(`${DIR}/tsconfig.json`)).program.modules.filter((m) => m.path === `${DIR}/input.ts`)
  const { files, root } = translate(modules)
  const file = (end: string): string => files[Object.keys(files).find((path) => path.endsWith(end))!]!
  return { modules, shapes: files[`${root}/Shapes.lean`]!, input: file("/Input.lean"), oracle: file("/Input/Oracle.lean") }
}
const RAISED = /^ *set_option maxHeartbeats 1000000 in$/

describe("the text of a program with structures", () => {
  it("each is declared once, with the first member and the rest, and the error type of its functions as a parameter", async () => {
    const { shapes } = await textOf()
    const declared = [...shapes.matchAll(/^structure (Tuple_\w+)(.*) where\n  fst : (.*)\n  snd : (.*)\n/gm)]
    expect(declared.length).toBeGreaterThan(10)
    expect(new Set(declared.map(([, name]) => name)).size).toBe(declared.length)
    expect(declared.filter(([, , parameter]) => parameter === " (ε : Type)")).toHaveLength(1)
    // Three members of 15 parts: the rest of two is a structure as well. With a `boolean` after one of them it is a product with a name.
    const rests = declared.filter(([, name]) => name!.startsWith("Tuple_3_")).map(([, , , , snd]) => /^TsLeanCorpus\.Shapes\.(\w+)$/.exec(snd!)?.[1])
    const forms = rests.map((name) => (name === undefined ? "written out" : shapes.match(new RegExp(`^(structure|abbrev) ${name} `, "m"))![1]))
    expect(new Set(forms)).toEqual(new Set(["structure", "abbrev", "written out"]))
  })

  it("no text writes a pair where a structure is meant, or the other way round", async () => {
    const { input } = await textOf()
    const body = (name: string): string => input.split(/^(?=def )/m).find((part) => part.startsWith(`def ${name} `))!
    expect(body("sixteen")).toMatch(/\(⟨.*⟩ : TsLeanCorpus\.Shapes\.Tuple_2_\w+\)/)
    expect(body("eight")).not.toMatch(/⟨/)
    expect(body("widened")).toMatch(/with \| ⟨e_\d+, e_\d+⟩ => .*with \| \(e_\d+, e_\d+\) => /)
    expect(body("narrowedList")).toMatch(/let ⟨member_\d+, member_\d+⟩ := /)
    expect(body("narrowedList")).toMatch(/let \(member_\d+, member_\d+\) := /)
    expect(body("json")).toMatch(/\(fun \(tuple : TsLeanCorpus\.Shapes\.Tuple_2_\w+\) => do let first ← .*TsLean\.Json\.tupleCons .* tuple\.fst; let rest ← .* tuple\.snd; /)
    expect(body("jsonOfParts")).toMatch(/\(let enc_\d+ : TsLeanCorpus\.Shapes\.Tuple_2_\w+ → TsLean\.JsResult _ TsLean\.JsString := /)
    expect(body("parsed")).toMatch(/\(let dec_\d+ : TsLean\.Json\.Decoder \S+\.Record_\w+ := /)
  })

  it("only our own definitions that take a structure apart may take more of Lean's work", async () => {
    const { input, oracle } = await textOf()
    for (const text of [input, oracle]) {
      const lines = text.split("\n")
      const raised = lines.flatMap((line, i) => (RAISED.test(line) ? [lines.slice(i + 1, i + 4).find((next) => /^ *(?:partial )?def /.test(next))!.trim()] : []))
      expect(raised.length).toBeGreaterThan(0)
      for (const line of raised) expect(line).toMatch(text === input ? /^def (?:enc|dec|encS)_(?:Record|Union)_\S+ / : /^def entry_\d+ /)
    }
    products.limit = PRODUCT_LIMIT
    const small = await textOf()
    expect(`${small.input}${small.oracle}${small.shapes}`).not.toMatch(/maxHeartbeats|fun \(tuple : |^structure Tuple_/m)
  })

  it("the line that allows more work is Lean's own, also where declarations of the source have its words as names", { timeout: 300_000 }, async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === `${DIR}/values.ts`)!
    const named = JSON.parse(JSON.stringify(mod).replaceAll(/\bturned\b/g, "maxHeartbeats").replaceAll(/\brolled\b/g, "set_option")) as TsirModule
    const { files, modules, declarations } = translate([named])
    const { file, lean: namespace } = modules.get(mod.path)!
    expect([...declarations.values()].map((d) => (d.status === "emitted" ? d.lean.slice(namespace.length + 1) : d.status))).toEqual(expect.arrayContaining(["maxHeartbeats", "«set_option»"]))
    const body = (text: string): string => text.split("\n").filter((line) => !line.startsWith("import ")).join("\n")
    const codec = /^ *set_option maxHeartbeats 1000000 in\n *\/--.*\n *def (?:enc|dec)_(?:.*\n)+?(?=\n| *(?:set_option|\/--|end) )/m.exec(files[file]!)![0]
    // The same codec once more, where all those names are in reach. With the least work it is stopped, so the line is read as the option.
    const inReach = (work: number): string => `import TsLean.Oracle\n${HEADER([named])}\n${body(files[file]!)}\nopen ${namespace}\nnamespace ${namespace}.Again\nopen ${namespace}.Codec\n${codec.replace("1000000", String(work))}end ${namespace}.Again\n`
    const outcome = await lean(inReach(1_000_000), { name: "TupleStructuresNames" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
    expectRejected(await lean(inReach(1), { name: "TupleStructuresNamesStopped", limit: true }), /maximum number of heartbeats/)
  })

  it("each function answers as Node does", { timeout: 600_000 }, async () => {
    const { modules } = await textOf()
    const functions = modules[0]!.functions.filter((f) => f.exported).map((f) => f.name)
    expect(functions).toHaveLength(22)
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["input"], { input: functions })
    expect(ran).toHaveLength(22)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })
})

describe("a structure in the oracle", () => {
  /** A tree of pairs of points, counted from `from`. */
  const cells = (levels: number, from: number): unknown => (levels === 0 ? { x: from, y: -from } : [cells(levels - 1, 2 * from), cells(levels - 1, 2 * from + 1)])
  const sixteen = (from: number): values.Sixteen => cells(4, from) as values.Sixteen
  const eights = [1, 2, 3].map((from) => cells(3, from))
  const leaf = { cells: sixteen(3), under: [] }
  const CALLS: readonly (readonly [name: "turned" | "rolled" | "counted" | "moved" | "grown" | "first", value: unknown])[] = [
    ["turned", sixteen(1)], ["rolled", eights], ["counted", [eights[0], eights[1], 7]],
    ["moved", { name: "b", cells: sixteen(1) }], ["moved", { name: "b", cells: sixteen(1), before: sixteen(2) }],
    ["grown", leaf], ["grown", { cells: sixteen(5), under: [leaf, { cells: sixteen(6), under: [leaf] }] }],
    ["first", [sixteen(1), sixteen(2)]], ["first", []],
  ]

  it("reads what drt sends and answers what Node answers; a value with a member too few is refused", { timeout: 600_000 }, async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === `${DIR}/values.ts`)!
    const { files, modules, declarations } = translate([mod])
    expect([...declarations].filter(([, d]) => d.status === "refused")).toEqual([])
    const file = modules.get(mod.path)!.file
    const texts = [files[file]!, files[file.replace(/\.lean$/, "/Oracle.lean")]!]
    expect(texts[0]).toMatch(/^ *set_option maxHeartbeats 1000000 in\n *mutual\n/m)
    const table = `${/^namespace (TsLeanCorpus\.Oracle\S+)/m.exec(texts[1]!)![1]}.table`
    const codec = valueCodec(typeTable(mod.types))
    const ask = (name: string, args: readonly unknown[]): string => `(TsLean.Oracle.Outcome.toJson (TsLean.Oracle.handle (fun fn => List.lookup fn ${table}) ${JSON.stringify(JSON.stringify({ fn: `v:${mod.path}#${name}`, args }))})).compress`
    const functionOf = (name: string) => mod.functions.find((f) => f.name === name)!
    const sorted = (json: unknown): string => JSON.stringify(json, (_, v: unknown) => (typeof v === "object" && v !== null && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v))
    const prints = CALLS.map(([name, value]) => ask(name, [toJson(codec.encode(value, functionOf(name).params[0]!.type))]))
    const short = toJson(codec.encode(sixteen(1), functionOf("turned").params[0]!.type)) as { readonly arr: readonly unknown[] }
    prints.push(ask("turned", [Object.fromEntries(Object.entries(short).map(([key, items]) => [key, (items as readonly unknown[]).slice(1)]))]))
    const oracle = texts.map((text) => text.split("\n").filter((line) => !line.startsWith("import ")).join("\n")).join("\n")
    const { status, output } = await lean(`import TsLean.Oracle\n${HEADER([mod])}\n${oracle}\n`, { name: "TupleStructuresOracle", prints })
    expect(output).not.toContain("error:")
    expect(status).toBe(0)
    const answers = output.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line) as unknown)
    const node = CALLS.map(([name, value]) => ({ ok: toJson(codec.encode((values[name] as (value: unknown) => unknown)(value), functionOf(name).result)) }))
    expect(answers.slice(0, -1).map(sorted)).toEqual(node.map(sorted))
    expect(answers.at(-1)).toEqual({ error: expect.stringContaining("malformed argument") as unknown })
  })
})

describe("a structure in an external call", () => {
  it("is a type variable, and Lean takes the calls also where the structure repeats no part", { timeout: 600_000 }, async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === `${DIR}/externals.ts`)!
    const { files, root, modules } = translate([mod])
    const texts = [files[`${root}/Shapes.lean`]!, files[`${root}/External.lean`]!, files[modules.get(mod.path)!.file]!]
    expect(texts[1]!.match(/^opaque /gm)).toHaveLength(4)
    const text = texts.map((file) => file.split("\n").filter((line) => !line.startsWith("import ")).join("\n")).join("\n")
    const { status, output } = await lean(`import TsLean\nimport TsLean.Value\n${text}\n`, { name: "TupleStructuresExternals" })
    expect(output).not.toContain("error")
    expect(status).toBe(0)
  })

  it("keeps in its name what the variable hides: a `null` is no `undefined`, and a number no text", () => {
    const sig = (last: TsirType) => externalSignature("x:t/f", [list(tuple(pairs(4), pairs(4, STR), last))], NUM, undefined, undefined, NONE)
    const names = [NUM, STR, { k: "null" } as const, { k: "undef" } as const].map((last) => sig(last).name)
    expect(new Set(names).size).toBe(4)
    expect(sig(NUM).decl.replaceAll(/ \/-.*?-\//g, "")).toMatch(/^opaque \S+ \{ε : Type\} \{α0 : Type\} \(p0 : \(List α0\)\) : TsLean\.JsResult ε TsLean\.JsNum$/)
    // Below the bound the signature is the one that it was.
    products.limit = PRODUCT_LIMIT
    expect(sig(NUM)).toEqual(externalSignature("x:t/f", [list(tuple(pairs(4), pairs(4, STR), NUM))], NUM))
  })
})

describe("at the bound that users have", () => {
  /** A record that holds `levels` of pairs, and a function that swaps the outermost one. */
  const program = (levels: number): string => {
    const type = pairs(levels)
    const mod = {
      path: "deep.ts", functions: [], constants: [], externals: [], assumptions: [],
      types: [{ k: "record", id: "t:deep.ts#Holder", name: "Holder", exact: true, fields: [{ name: "held", type, optional: false }] }],
    } as unknown as TsirModule
    return Object.values(translate([mod]).files).join("\n")
  }

  it("18 levels of pairs are a product, and from 19 levels on each level above them is a structure", () => {
    products.limit = PRODUCT_LIMIT
    expect(PRODUCT_LIMIT).toBe(589_823)
    const structures = (levels: number): number => program(levels).match(/^structure Tuple_/gm)?.length ?? 0
    expect([17, 18, 19, 20, 30].map(structures)).toEqual([0, 0, 1, 2, 12])
    expect(program(18)).not.toContain("maxHeartbeats")
    // The bound parts say their types where a structure is, and only there.
    const bound = (levels: number): readonly string[] => program(levels).match(/let (?:enc|dec)_\d+ .{12}/g) ?? []
    expect(bound(20).length).toBeGreaterThan(0)
    for (const text of bound(20)) expect(text).toMatch(/_\d+ : Ts/)
    expect(bound(18).length).toBeGreaterThan(0)
    for (const text of bound(18)) expect(text).toMatch(/_\d+ := /)
    expect(program(19)).toContain("set_option maxHeartbeats 1000000 in\n")
    // The text grows by a constant for each level.
    expect(program(30).length).toBeLessThan(2 * program(20).length)
  })

  it("whoever gives Lean every recorded program does so with a low bound for a program that has one, and only for that", async () => {
    products.limit = PRODUCT_LIMIT
    const holds = (levels: number): readonly TsirModule[] => [{ path: "deep.ts", functions: [], constants: [], externals: [], assumptions: [], types: [{ k: "alias", id: "t:deep.ts#A", name: "A", target: pairs(levels) }] } as unknown as TsirModule]
    const limit = (levels: number): Promise<number> => withSmallStructures(holds(levels), () => products.limit)
    expect([await limit(18), await limit(19)]).toEqual([PRODUCT_LIMIT, STRUCTURE_FROM])
    await expect(withSmallStructures(holds(19), () => Promise.reject(new Error("stopped")))).rejects.toThrow("stopped")
    expect(products.limit).toBe(PRODUCT_LIMIT)
  })

  it("a record that holds 30 levels of pairs of itself is refused with advice, as a product of that size is", () => {
    products.limit = PRODUCT_LIMIT
    const id = "t:deep.ts#Tree"
    const mod = {
      path: "deep.ts", functions: [], constants: [], externals: [], assumptions: [],
      types: [{ k: "record", id, name: "Tree", exact: true, fields: [{ name: "held", type: pairs(30, { k: "option", some: { k: "ref", decl: id }, none: "null" }), optional: false }] }],
    } as unknown as TsirModule
    expect(translate([mod]).declarations.get(id)).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("declare one level of it as an interface with two fields") as unknown })
  })
})

describe("the terms of a type that holds each part twice", () => {
  const SPAN = { file: "deep.ts", start: 0, end: 0, line: 1, column: 1 }
  const variable = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:v", type, span: SPAN }) as unknown as TsirExpr
  const chain = (levels: number): TypeResolver => ({
    resolve: (type) => type,
    tags: () => new Map(),
    fields: (type) => {
      const level = type.k === "ref" ? Number(type.decl.split("#R")[1]) : NaN
      return ["a", "b"].map((name) => ({ name, type: level === levels ? NUM : { k: "ref", decl: `t:deep.ts#R${level + 1}` }, optional: false }))
    },
  })
  const names = (): FacadeLean => { let next = 0; return { type: (type) => (type.k === "ref" ? type.decl.split("#")[1]! : String(tupleForms(NONE).size(type))), field: (name) => name, fresh: (base) => `${base}_${(next += 1)}` } }
  const shapeOf = <T>(shape: T | string): T => { if (typeof shape === "string") throw new Error(shape); return shape }
  const R0: TsirType = { k: "ref", decl: "t:deep.ts#R0" }
  const absent = (type: TsirType): TsirExpr => ({ k: "array", items: [], type: list(type), span: SPAN }) as unknown as TsirExpr

  it.each<[string, (levels: number) => string]>([
    ["the encoder of `JSON.stringify` over pairs", (levels) => encoderOf(shapeOf(jsonStringifyShape(list(pairs(levels)), false, "unknown", chain(0))), names())],
    ["and over records, which an empty list does not build", (levels) => encoderOf(shapeOf(jsonStringifyShape(list(R0), false, absent(R0), chain(levels))), names())],
    ["the decoder of `JSON.parse` over records", (levels) => decoderOf(shapeOf(jsonParseShape(R0, chain(levels))), names())],
  ])("%s grows by a constant for each level, and a small one has no name", (_, text) => {
    expect(text(2)).not.toContain("let ")
    const [twenty, forty] = [text(20), text(40)]
    expect(twenty).toMatch(/^\((?:TsLean\.Json\.array \()?(?:let|TsLean)|let /)
    expect(forty.length).toBeLessThan(2.3 * twenty.length)
  })

  it("the lists of one literal have one shape each, also where the same shape is found twice", () => {
    const deep = pairs(40)
    const item = (type: TsirType) => ({ k: "item", value: { k: "array", items: [], type, span: SPAN } })
    const literal = { k: "array", items: [item(list(deep)), { k: "item", value: variable(list(deep)) }], type: list(list(deep)), span: SPAN } as unknown as TsirExpr
    expect(typeof jsonStringifyShape(list(list(deep)), false, literal, { resolve: (type) => type })).toBe("object")
  })

  it("the operands of an external call are judged once for each type", () => {
    const deep = pairs(40)
    const call = { k: "extCall", ext: "x:es/JSON#stringify", args: [variable(deep)], type: STR, span: SPAN } as unknown as ExternalCall
    const [judged] = externalOperands(call, typeTable([]), () => undefined).args
    const { k, type, items } = (judged as { readonly check: Extract<OperandCheck, { readonly k: "tuple" }> }).check
    // Compared by what they are: a walk through both would take each path.
    expect([k, type === deep, items[0] === items[1]]).toEqual(["tuple", true, true])
  })
})
