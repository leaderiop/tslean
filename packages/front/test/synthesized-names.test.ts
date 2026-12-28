import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P2-51: a synthesized declaration name is a concatenation (`Enum` + members, `<alias>` + tag), so two different shapes,
 * or a shape and a user declaration, can spell one name. Before, the later registration silently replaced the earlier one
 * (or a ref landed on the wrong declaration). Now every colliding shape is its own declaration: the readable name is kept
 * when it is free, a collision takes `base-<digest of the shape>`, and a user declaration always keeps its name. */

const DIR = "packages/front/test/fixtures/synthesized-names"
const INPUT = `${DIR}/input.ts`
const SCHEMA = `${DIR}/schema.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** The structural name of the mapper, recomputed: the base, `-`, the first 12 hex digits of the key's SHA-256. */
const structural = (base: string, key: string): string => `${base}-${createHash("sha256").update(key).digest("hex").slice(0, 12)}`

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const moduleOf = (path: string) => program.modules.find((m) => m.path === path) as TsirModule
  return { program, outcomes, input: moduleOf(INPUT), schema: moduleOf(SCHEMA) }
})

/** The declaration a function's parameter (index `param`, or its result for `"result"`) refers to. */
function paramDecl(mod: TsirModule, fn: string, param: number | "result" = 0): TsirTypeDecl {
  const f = mod.functions.find((x) => x.name === fn)
  const type = (param === "result" ? f?.result : f?.params[param]?.type) as TsirType | undefined
  if (type?.k !== "ref") throw new Error(`${fn}: parameter ${param} is not a ref (${JSON.stringify(type)})`)
  const decl = mod.types.find((t) => t.id === type.decl)
  if (decl === undefined) throw new Error(`${fn}: no declaration ${type.decl}`)
  return decl
}

const nameOf = (decl: TsirTypeDecl): string => decl.id.slice(decl.id.indexOf("#") + 1)
const fieldsOf = (decl: TsirTypeDecl | undefined) => (decl?.k === "record" ? decl.fields.map((f) => [f.name, f.type]) : undefined)
const declById = (mod: TsirModule, id: string) => mod.types.find((t) => t.id === id)

/** The variant records of the union a function's parameter refers to, by tag: `[tag, record name, fields]`. */
function variantsOf(mod: TsirModule, fn: string, param: number | "result" = 0) {
  const union = paramDecl(mod, fn, param)
  if (union.k !== "union") throw new Error(`${fn}: not a union`)
  return union.variants.map((v) => {
    const record = declById(mod, v.record)
    return [v.tag, record === undefined ? undefined : nameOf(record), fieldsOf(record)] as const
  })
}

const NUM = { k: "num" }
const STR = { k: "str" }

describe("synthesized declaration names never merge two shapes (T-P2-51)", () => {
  it("every function of both modules extracts, and no declaration id appears twice", async () => {
    const { outcomes, input, schema } = await extracted()
    const refused = outcomes.filter((o) => o.status === "refused" && o.decl.includes(DIR)).map((o) => [o.decl, o.codes])
    // Only the Schema.Union alias outside the schema subset (schema.ts) and the union `Rf2` with a WeakMap field (input.ts),
    // both kept to show a refused union releases its reserved name.
    expect(refused).toEqual([
      [`t:${INPUT}#Rf2`, ["TSL-E118"]],
      [`v:${INPUT}#rf2`, ["TSL-E118"]],
      [`t:${SCHEMA}#BadU`, ["TSL-E102"]],
    ])
    for (const mod of [input, schema]) {
      const ids = mod.types.map((t) => t.id)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it("two enums whose members concatenate to one name are two enums; the first met keeps the readable name", async () => {
    const { input } = await extracted()
    // `"a" | "bC"` and `"aB" | "c"` both spell EnumABC.
    const e1 = paramDecl(input, "e1")
    const e2 = paramDecl(input, "e2")
    expect([nameOf(e1), e1.k === "enum" ? e1.members : undefined]).toEqual(["EnumABC", ["a", "bC"]])
    expect([nameOf(e2), e2.k === "enum" ? e2.members : undefined]).toEqual([structural("EnumABC", JSON.stringify(["aB", "c"])), ["aB", "c"]])
    // The same shape is the same declaration wherever it is met (`e1Of` returns E1, `e1Is` takes it).
    expect(paramDecl(input, "e1Is").id).toBe(e1.id)
    expect(paramDecl(input, "e2Is").id).toBe(e2.id)
    // Lone surrogates: `"B" | "\uD800" | "\uDC00"` and `"B" | "𐀀"` are one text put together. A lone surrogate is no part of a name, so the
    // first has a digest, and the second the readable name.
    const l1 = paramDecl(input, "l1Len")
    const l2 = paramDecl(input, "l2Len")
    expect([nameOf(l1), l1.k === "enum" ? l1.members : undefined]).toEqual([structural("EnumB", JSON.stringify(["B", "\uD800", "\uDC00"])), ["B", "\uD800", "\uDC00"]])
    expect([nameOf(l2), l2.k === "enum" ? l2.members : undefined]).toEqual(["EnumB\u{10000}", ["B", "\u{10000}"]])
  })

  it("a user declaration keeps its name: a synthesized enum or variant record that spells it takes the structural name", async () => {
    const { input, schema } = await extracted()
    // interface EnumXY and the enum of `"x" | "y"` (the interface is declared first).
    expect([nameOf(paramDecl(input, "xyW")), fieldsOf(paramDecl(input, "xyW"))]).toEqual(["EnumXY", [["w", NUM]]])
    const xy = paramDecl(input, "xy")
    expect([nameOf(xy), xy.k === "enum" ? xy.members : undefined]).toEqual([structural("EnumXY", JSON.stringify(["x", "y"])), ["x", "y"]])
    // interface TgM, declared AFTER the union Tg whose variant `m` spells TgM: the order the two are met in does not matter.
    expect([nameOf(paramDecl(input, "tgZ")), fieldsOf(paramDecl(input, "tgZ"))]).toEqual(["TgM", [["z", { k: "bool" }]]])
    expect(variantsOf(input, "tg")).toEqual([
      ["m", structural("TgM", JSON.stringify({ tag: "m", union: "Tg" })), [["m", NUM]]],
      ["o", "TgO", [["o", STR]]],
    ])
    // class EnumKL (a tagged data class, schema.ts) and the enum of `"k" | "l"`.
    expect([nameOf(paramDecl(schema, "klErr")), fieldsOf(paramDecl(schema, "klErr"))]).toEqual(["EnumKL", [["k", NUM], ["_tag", { k: "lit", value: "EnumKL" }]]])
    const kl = paramDecl(schema, "kl")
    expect([nameOf(kl), kl.k === "enum" ? kl.members : undefined]).toEqual([structural("EnumKL", JSON.stringify(["k", "l"])), ["k", "l"]])
    expect(fieldsOf(paramDecl(schema, "usesKL"))).toEqual([["v", { k: "ref", decl: kl.id }]])
    // type WvC (a union alias, declared AFTER Wv) and Wv's variant `c`.
    expect(variantsOf(input, "wv")).toEqual([
      ["c", structural("WvC", JSON.stringify({ tag: "c", union: "Wv" })), [["n", NUM]]],
      ["d", "WvD", [["m", NUM]]],
    ])
    expect(nameOf(paramDecl(input, "wvc"))).toBe("WvC")
    // enum EnumRS { r = "s", s = "r" } and the literal union `"r" | "s"`: same member names, other values, never one enum.
    const rsUser = paramDecl(input, "rsEnum")
    const rs = paramDecl(input, "rs")
    expect(nameOf(rsUser)).toBe("EnumRS")
    expect([nameOf(rs), rs.k === "enum" ? rs.members : undefined]).toEqual([structural("EnumRS", JSON.stringify(["r", "s"])), ["r", "s"]])
    // interface RecordQ and the anonymous `{ q: number }` (anonymous records are structural since T-CHK-11).
    expect([nameOf(paramDecl(input, "r1")), fieldsOf(paramDecl(input, "r1"))]).toEqual(["RecordQ", [["r", STR]]])
    expect(fieldsOf(paramDecl(input, "q1"))).toEqual([["q", NUM]])
    expect(paramDecl(input, "q1").id).not.toBe(paramDecl(input, "r1").id)
  })

  it("a named union whose tags differ only by case has one variant record per tag", async () => {
    const { input, schema } = await extracted()
    const optionOf = (none: string) => ({ k: "option", some: NUM, none })
    expect(variantsOf(input, "shV")).toEqual([
      ["b", "ShB", [["v", optionOf("null")]]],
      ["B", structural("ShB", JSON.stringify({ tag: "B", union: "Sh" })), [["v", optionOf("undef")]]],
    ])
    // The same in a Schema.Union alias.
    expect(variantsOf(schema, "suOf", "result")).toEqual([
      ["a", "SUA", [["v", NUM]]],
      ["A", structural("SUA", JSON.stringify({ tag: "A", union: "SU" })), [["w", STR]]],
    ])
    // A Schema.Union refused (TSL-E102) after its first member chose `BadUP` releases the name: the later union `Bad`,
    // whose variant `UP` spells it too, keeps the readable name.
    expect(variantsOf(schema, "bad")).toEqual([
      ["UP", "BadUP", [["z", NUM]]],
      ["y", "BadY", [["w", NUM]]],
    ])
  })

  it("a checker-path named union refused after reserving a variant name releases it on rollback", async () => {
    const { input, outcomes } = await extracted()
    // `Rf2`'s variant `p` reserves Rf2P, then its variant `q` (a WeakMap field) refuses the union, rolling the reservation
    // back. `Rf`'s variant `2P` spells Rf2P too and, mapped later, keeps the readable name.
    expect(outcomes.filter((o) => o.decl.endsWith(`${INPUT}#Rf2`) || o.decl.endsWith(`${INPUT}#rf2`)).map((o) => o.status)).toEqual(["refused", "refused"])
    expect(variantsOf(input, "rf")).toEqual([
      ["2P", "Rf2P", [["z", NUM]]],
      ["y", "RfY", [["w", NUM]]],
    ])
  })

  it("two named unions whose variant records spell one name have two records, in either nesting order", async () => {
    const { input } = await extracted()
    // U + AB and UA + B: U is mapped first and keeps UAB.
    expect(variantsOf(input, "u")).toEqual([
      ["aB", "UAB", [["x", NUM]]],
      ["c", "UC", [["y", NUM]]],
    ])
    expect(variantsOf(input, "ua")).toEqual([
      ["b", structural("UAB", JSON.stringify({ tag: "b", union: "UA" })), [["s", STR]]],
      ["d", "UAD", [["t", STR]]],
    ])
    // V + AB and VA + B, where VA is mapped WHILE V is in flight (a field of V's later variant): V's reserved VAB is not
    // taken, and V is not refused.
    expect(variantsOf(input, "v").map(([tag, name]) => [tag, name])).toEqual([
      ["aB", "VAB"],
      ["c", "VC"],
    ])
    expect(variantsOf(input, "va")).toEqual([
      ["b", structural("VAB", JSON.stringify({ tag: "b", union: "VA" })), [["s", STR], ["k", NUM]]],
      ["d", "VAD", [["e", STR]]],
    ])
  })

  it("an enum mapped while a named union is in flight does not take the union's reserved variant name", async () => {
    const { input } = await extracted()
    // `type Enum`'s variant `pQ` reserves EnumPQ; its later variant's field `"p" | "q"` would spell EnumPQ too.
    const [pq, z] = variantsOf(input, "en")
    expect(pq).toEqual(["pQ", "EnumPQ", [["a", NUM]]])
    const field = z?.[2]?.[0]
    const enumDecl = field?.[1] !== undefined && (field[1] as TsirType).k === "ref" ? declById(input, (field[1] as { decl: string }).decl) : undefined
    expect([z?.[1], enumDecl === undefined ? undefined : nameOf(enumDecl), enumDecl?.k === "enum" ? enumDecl.members : undefined]).toEqual([
      "EnumZ",
      structural("EnumPQ", JSON.stringify(["p", "q"])),
      ["p", "q"],
    ])
  })

  it("anonymous records with one field name and different field types stay apart (structural since T-CHK-11)", async () => {
    const { input } = await extracted()
    expect([fieldsOf(paramDecl(input, "p1")), fieldsOf(paramDecl(input, "p2"))]).toEqual([[["p", NUM]], [["p", STR]]])
    expect([fieldsOf(paramDecl(input, "n1")), fieldsOf(paramDecl(input, "n2"))]).toEqual([
      [["p", { k: "option", some: NUM, none: "null" }]],
      [["p", { k: "option", some: NUM, none: "undef" }]],
    ])
  })
})
