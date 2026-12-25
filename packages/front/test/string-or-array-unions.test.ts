import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-22: a union of a string and arrays of strings (`string | string[]`, the compare-versions `string | string[] |
 * RegExpMatchArray`) maps to a `typeofUnion` whose last member is the array, of tag `object` (`tsir/0.16`), instead of
 * TSL-E103; `string[]` and the match array are ONE member (`Array.isArray` cannot tell them apart), the match array's
 * `(string | undefined)[]`. The reads both kinds have (`x.length`, `x[i]`) lower to `typeof x === "string" ? read(x as
 * string) : read(x as the array)`; every other read and every use that needs one kind stays refused. The Lean side and
 * the Node agreement are `packages/translate/test/string-or-array-unions.test.ts`. */

const DIR = "packages/front/test/fixtures/string-or-array-unions"
const INPUT = `${DIR}/input.ts`
const EDGE = `${DIR}/edge.ts`
const FLAG_OFF = `${DIR}/flag-off/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

type Codes = ReadonlyMap<string, readonly string[]>

interface Located {
  readonly code: string
  readonly message: string
  readonly span?: { readonly file: string; readonly start: number; readonly end: number } | null
}

async function extract(tsconfig: string, files: readonly string[]): Promise<{ readonly codes: Codes; readonly details: (key: string) => readonly string[]; readonly modules: ReadonlyMap<string, TsirModule> }> {
  const { program, outcomes } = await extractTypeValid(tsconfig, { repoRoot: repositoryRoot() })
  const codes = new Map<string, readonly string[]>()
  /** Each declaration's span, so a test can read the details of the refusals inside it. */
  const spans = new Map<string, { readonly file: string; readonly start: number; readonly end: number }>()
  for (const o of outcomes) {
    for (const file of files) {
      if (!o.decl.startsWith(`v:${file}#`)) continue
      const key = `${file}#${o.decl.slice(`v:${file}#`.length)}`
      codes.set(key, o.status === "extracted" ? [] : (JSON.stringify(o).match(/TSL-E\d{3}/g) ?? ["?"]))
      if (o.span) spans.set(key, o.span)
    }
  }
  const diagnostics: readonly Located[] = program.diagnostics
  const details = (key: string): readonly string[] => {
    const at = spans.get(key)
    if (at === undefined) throw new Error(`no span for ${key}`)
    return diagnostics.filter((d) => d.span?.file === at.file && d.span.start >= at.start && d.span.end <= at.end).map((d) => `${d.code} ${d.message}`)
  }
  return { codes, details, modules: new Map(program.modules.map((m) => [m.path, m])) }
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const flagOn = memoInTests(() => extract(`${DIR}/tsconfig.json`, [INPUT, EDGE]))
const flagOff = memoInTests(() => extract(`${DIR}/flag-off/tsconfig.json`, [FLAG_OFF]))

function declOf(mod: TsirModule, type: TsirType | undefined): TsirTypeDecl {
  if (type?.k !== "ref") throw new Error(`not a ref: ${JSON.stringify(type)}`)
  const decl = mod.types.find((t) => t.id === type.decl)
  if (decl === undefined) throw new Error(`no declaration ${type.decl}`)
  return decl
}

const fnOf = (mod: TsirModule, name: string) => {
  const fn = mod.functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`no function ${name}`)
  return fn
}

const STR: TsirType = { k: "str" }
const STRINGS: TsirType = { k: "array", elem: STR, readonly: false }
const MATCHED: TsirType = { k: "array", elem: { k: "option", some: STR, none: "undef" }, readonly: false }

/** The value a `return` statement returns, the first in the body. */
function returned(mod: TsirModule, name: string): TsirExpr {
  const stmt = fnOf(mod, name).body.find((s) => s.k === "return")
  if (stmt?.k !== "return" || stmt.value === null || stmt.value === undefined) throw new Error(`${name}: no return value`)
  return stmt.value
}

describe("a union of a string and arrays of strings maps to a typeofUnion with an array member (T-P6-22)", () => {
  it("`string | string[]` is a string member and an array member, last, in typeof-tag order", async () => {
    const { modules } = await flagOn()
    const input = modules.get(INPUT)!
    const sa = declOf(input, fnOf(input, "segLength").params[0]?.type)
    expect(sa).toMatchObject({ k: "typeofUnion", name: "StringOrArray", members: [STR, STRINGS] })
    // Every spelling of the same members is the same declaration.
    expect(declOf(input, fnOf(input, "compareSegments").params[1]?.type).id).toBe(sa.id)
  })

  it("`string[] | RegExpMatchArray` is ONE array member, the match array's `(string | undefined)[]`", async () => {
    const { modules } = await flagOn()
    const input = modules.get(INPUT)!
    const sm = declOf(input, fnOf(input, "compareMatched").params[0]?.type)
    expect(sm).toMatchObject({ k: "typeofUnion", members: [STR, MATCHED] })
    expect(sm.id).not.toBe(declOf(input, fnOf(input, "segLength").params[0]?.type).id)
  })

  it("`number | string[]` takes the array member too (its reads need `typeof` first)", async () => {
    const { modules, codes } = await flagOn()
    const input = modules.get(INPUT)!
    expect(declOf(input, fnOf(input, "numberOrList").params[0]?.type)).toMatchObject({ k: "typeofUnion", name: "NumberOrArray", members: [{ k: "num" }, STRINGS] })
    expect(codes.get(`${INPUT}#numberOrList`)).toEqual([])
  })

  it("a read-only array of strings, and an array of a string enum, are the array member", async () => {
    const { modules, codes } = await flagOn()
    const edge = modules.get(EDGE)!
    expect(declOf(edge, fnOf(edge, "readonlyList").params[0]?.type)).toMatchObject({ members: [STR, { ...STRINGS, readonly: true }] })
    expect(codes.get(`${EDGE}#readonlyList`)).toEqual([])
    const tags = declOf(edge, fnOf(edge, "tags").params[0]?.type)
    expect(tags).toMatchObject({ members: [STR, { k: "array", elem: { k: "ref" } }] })
    const elem = (tags as unknown as { members: { elem: TsirType }[] }).members[1]!.elem
    expect(declOf(edge, elem)).toMatchObject({ k: "enum", members: ["x", "y"] })
    expect(codes.get(`${EDGE}#tags`)).toEqual([])
  })

  it("what is no array of strings keeps TSL-E103: another element, a nested array; two arrays that differ are refused by name; a local type named like the match array is its record (T-P6-206)", async () => {
    const { codes, details, modules } = await flagOn()
    for (const fn of ["numbers", "nested", "twoArrays", "records", "symbols"]) expect(codes.get(`${EDGE}#${fn}`), fn).toEqual(["TSL-E103"])
    // Two differing arrays are refused by their own detail, not the generic "union is not discriminated".
    const twoArrays = details(`${EDGE}#twoArrays`)
    expect(twoArrays.some((d) => d.startsWith("TSL-E103 ") && d.includes("the array members of a union of a string and arrays differ (string[], readonly string[])")), twoArrays.join("\n")).toBe(true)
    // The mappings tried for the other arrays are rolled back: only the admitted unions remain, and the record of the module.
    const edge = modules.get(EDGE)!
    expect(edge.types.filter((t) => t.k === "record").map((t) => t.name)).toEqual(["RegExpMatchArray"])
    expect(edge.types.filter((t) => t.k === "typeofUnion").map((t) => t.members)).toEqual([
      [STR, { k: "ref", decl: `t:${EDGE}#RegExpMatchArray` }],
      [STR, { ...STRINGS, readonly: true }],
      [STR, { k: "array", elem: expect.objectContaining({ k: "ref" }), readonly: false }],
      [STR, MATCHED],
    ])
  })

  it("`string | RegExpExecArray` is the match-array member too, and `re.exec(s)` crosses into it", async () => {
    const { codes, modules } = await flagOn()
    const edge = modules.get(EDGE)!
    expect(declOf(edge, fnOf(edge, "execLen").params[0]?.type)).toMatchObject({ k: "typeofUnion", members: [STR, MATCHED] })
    expect(codes.get(`${EDGE}#execLen`)).toEqual([])
    expect(codes.get(`${EDGE}#execAgainst`)).toEqual([])
  })

  it("`x.length` is a match over the union: `typeof x === \"string\"`, then each member's own read at the narrowed variable", async () => {
    const { modules } = await flagOn()
    const read = returned(modules.get(INPUT)!, "segLength")
    expect(read).toMatchObject({
      k: "cond",
      type: { k: "num" },
      test: { k: "typeTest", op: "typeof", value: "string", arg: { k: "var", ref: "l:a" } },
      then: { k: "field", name: "length", optionalChain: false, obj: { k: "var", ref: "l:a", type: STR } },
      else: { k: "field", name: "length", optionalChain: false, obj: { k: "var", ref: "l:a", type: STRINGS } },
    })
  })

  it("`x?.length` and `x?.[i]` on the union itself (never absent) are the plain shared reads", async () => {
    const { modules } = await flagOn()
    const input = modules.get(INPUT)!
    expect(returned(input, "chainedLength")).toMatchObject({ k: "cond", then: { k: "field", optionalChain: false }, else: { k: "field", optionalChain: false } })
    expect(returned(input, "chainedAt")).toMatchObject({ k: "cond", then: { k: "index" }, else: { k: "index" } })
  })

  it("`x[i]` is a match over the union: a code unit of the string, an element of the array, typed as one read", async () => {
    const { modules } = await flagOn()
    const read = returned(modules.get(INPUT)!, "matchedAt")
    const optStr = { k: "option", some: STR, none: "undef" }
    expect(read).toMatchObject({
      k: "cond",
      type: optStr,
      then: { k: "index", type: optStr, arr: { k: "var", type: STR }, index: { k: "var", ref: "l:i" } },
      else: { k: "index", type: optStr, arr: { k: "var", type: MATCHED }, index: { k: "var", ref: "l:i" } },
    })
  })

  it("the uses the kinds do not share stay refused with their codes", async () => {
    const { codes } = await flagOn()
    const refused: Readonly<Record<string, string>> = {
      sliced: "TSL-E214",
      sameSegments: "TSL-E303",
      shown: "TSL-E219",
      picked: "TSL-E214",
      optionalChain: "TSL-E214",
      optionalChainAt: "TSL-E214",
      constructorOf: "TSL-E214",
    }
    for (const [fn, code] of Object.entries(refused)) expect(codes.get(`${INPUT}#${fn}`), fn).toEqual([code])
    for (const fn of ["compareSegments", "compareMatched", "segAt", "kindOf", "isList", "optionalIsList", "chainedLength", "chainedAt", "optionalStringLength", "listFirst", "isObject", "truthy", "optionalLength", "splitAgainst", "splitIntoMatched", "matchAgainst"]) {
      expect(codes.get(`${INPUT}#${fn}`), fn).toEqual([])
    }
  })

  it("with `noUncheckedIndexedAccess` off each member's rule decides the shared read: `??` takes the option, `||` needs the element (TSL-E246)", async () => {
    const { codes, modules } = await flagOff()
    expect(codes.get(`${FLAG_OFF}#segOr`)).toEqual([])
    expect(codes.get(`${FLAG_OFF}#segOrFalsy`)).toEqual(["TSL-E246"])
    expect(codes.get(`${FLAG_OFF}#segLength`)).toEqual([])
    const read = returned(modules.get(FLAG_OFF)!, "segOr")
    expect(read).toMatchObject({ k: "logic", op: "nullish", l: { k: "cond", type: { k: "option", some: STR, none: "undef" } } })
  })
})
