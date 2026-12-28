import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"

/* T-P6-66: the type mapper keys a declared type by the name of its symbol (`ids`, `aliases`, `refusedEnums`), and the module's
 * collection fills those caches from its TOP-LEVEL declarations only. A class, an interface, an enum or a union alias declared
 * inside a namespace or a function of the SAME module shares the name of a top-level declaration but is another declaration:
 * before, it found the top-level one's id (`NS.Point` → the record { x, y } of an unrelated class), a silent wrong translation.
 * Keyed by declaration: a nested class is refused TSL-E107 (it has no record, as T-P6-47 refuses it from another module), and
 * a nested interface, enum or union alias maps as the type it is, never to the top-level declaration's ref. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/own-nested-class-types"
const OWNER = `${DIR}/owner.ts`
const SHADOWS = `${DIR}/shadows.ts`
const POINT_REF: TsirType = { k: "ref", decl: `t:${OWNER}#Point` }
const NESTED = "Class types are outside the verified subset: class Point of this module is declared inside a function or a namespace: a class record is a top-level class of its module, which this class is not"

const extraction = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO }))

async function fixture() {
  const { program, outcomes } = await extraction()
  const all = (program as unknown as { readonly diagnostics: readonly Diagnostic[] }).diagnostics
  const module = (path: string) => program.modules.find((m) => m.path === path) as TsirModule
  const outcome = (path: string, name: string) => outcomes.find((o) => o.decl === `v:${path}#${name}` || o.decl === `t:${path}#${name}`)
  const fn = (path: string, name: string) => module(path).functions.find((f) => f.name === name)
  const decl = (path: string, id: string) => module(path).types.find((t) => t.id === id)
  /** The messages of the diagnostics located on line `line` of `path`, one per line. */
  const messages = (path: string, line: number): string => all.filter((d) => d.span?.file === path && d.span.line === line).map((d) => d.message).join("\n")
  return { module, outcome, fn, decl, messages }
}

describe("a class of the module's own namespace or function maps by its declaration (T-P6-66)", () => {
  it("the top-level class is the module's record, at a parameter and a return type", { timeout: 120000 }, async () => {
    const { outcome, fn, decl } = await fixture()
    expect(outcome(OWNER, "Point")?.status).toBe("extracted")
    expect(decl(OWNER, `t:${OWNER}#Point`)).toMatchObject({ k: "record", fields: [{ name: "x" }, { name: "y" }] })
    expect(outcome(OWNER, "passTop")?.status).toBe("extracted")
    expect(fn(OWNER, "passTop")?.params.map((p) => p.type)).toEqual([POINT_REF])
    expect(fn(OWNER, "passTop")?.result).toEqual(POINT_REF)
  })

  it("the namespace's class is refused TSL-E107 at a parameter, a return type and a field, never mapped to the record Point", { timeout: 120000 }, async () => {
    const { outcome, fn, decl, messages } = await fixture()
    expect(outcome(OWNER, "ownNs")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(OWNER, 30)).toBe(NESTED)
    expect(fn(OWNER, "ownNs")).toBeUndefined()
    expect(outcome(OWNER, "HolderNs")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(OWNER, 35)).toBe(`interface HolderNs is refused, field p: ${NESTED}`)
    expect(decl(OWNER, `t:${OWNER}#HolderNs`)).toBeUndefined()
  })

  it("the function-local class is refused TSL-E107 at a parameter, a return type and a field", { timeout: 120000 }, async () => {
    const { outcome, fn, decl, messages } = await fixture()
    expect(outcome(OWNER, "ownLocal")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(OWNER, 40)).toBe(NESTED)
    expect(fn(OWNER, "ownLocal")).toBeUndefined()
    expect(outcome(OWNER, "HolderLocal")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(OWNER, 45)).toBe(`interface HolderLocal is refused, field p: ${NESTED}`)
    expect(decl(OWNER, `t:${OWNER}#HolderLocal`)).toBeUndefined()
  })

  it("an alias whose target names the namespace's class is refused with it, and so is its use", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(OWNER, "AliasNs")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(OWNER, 50)).toBe(NESTED)
    expect(outcome(OWNER, "viaAlias")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
  })

  it("the namespace's class value (`typeof NS.Point`) is refused as a constructor type, not as a nested class instance", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome(OWNER, "ctorNs")).toMatchObject({ status: "refused", codes: ["TSL-E107"] })
    expect(messages(OWNER, 57)).toBe("Class types are outside the verified subset: an object type with a construct signature: constructor signatures are outside v0")
  })

  it("no declaration of the module is a record holding a nested class's fields", { timeout: 120000 }, async () => {
    const { module } = await fixture()
    const fields = module(OWNER).types.flatMap((t) => (t.k === "record" ? t.fields.map((f) => f.name) : []))
    expect(fields).not.toContain("q")
    expect(fields).not.toContain("label")
  })
})

describe("an interface, an enum or a union alias of a namespace never takes the top-level declaration of its name (T-P6-66)", () => {
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${SHADOWS}#${name}` })

  it("the top-level declarations keep their own refs", { timeout: 120000 }, async () => {
    const { fn } = await fixture()
    expect(fn(SHADOWS, "topShape")?.params.map((p) => p.type)).toEqual([ref("Shape")])
    expect(fn(SHADOWS, "topColor")?.params.map((p) => p.type)).toEqual([ref("Color")])
    expect(fn(SHADOWS, "topMsg")?.params.map((p) => p.type)).toEqual([ref("Msg")])
  })

  it("Inner.Shape is the record of its own fields, not the top-level interface Shape", { timeout: 120000 }, async () => {
    const { fn, decl } = await fixture()
    const [param] = fn(SHADOWS, "innerShape")?.params.map((p) => p.type) ?? []
    expect(param).not.toEqual(ref("Shape"))
    expect(fn(SHADOWS, "innerShape")?.result).toEqual(param)
    expect(param?.k).toBe("ref")
    expect(decl(SHADOWS, (param as { decl: string }).decl)).toMatchObject({ k: "record", fields: [{ name: "radius", type: { k: "str" } }] })
  })

  it("Inner.Color is the enum of its own members, not the top-level enum Color", { timeout: 120000 }, async () => {
    const { fn, decl } = await fixture()
    const [param] = fn(SHADOWS, "innerColor")?.params.map((p) => p.type) ?? []
    expect(param).not.toEqual(ref("Color"))
    expect(param?.k).toBe("ref")
    expect(decl(SHADOWS, (param as { decl: string }).decl)).toMatchObject({ k: "enum", members: ["green", "yellow"] })
  })

  it("Inner.Msg is the union of its own variants, not the top-level union alias Msg", { timeout: 120000 }, async () => {
    const { fn, decl } = await fixture()
    const [param] = fn(SHADOWS, "innerMsg")?.params.map((p) => p.type) ?? []
    expect(param).not.toEqual(ref("Msg"))
    expect(param?.k).toBe("ref")
    // An alias of a namespace declares no union here, so the variants go by name (T-P6-504).
    expect(decl(SHADOWS, (param as { decl: string }).decl)).toMatchObject({ k: "union", tagField: "tag", variants: [{ tag: "close" }, { tag: "open" }] })
  })

  it("a member type of the refused top-level enum Level stays TSL-E114; the namesake member of a namespace's string enum is its literal", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(SHADOWS, "lowLevel")).toMatchObject({ status: "refused", codes: ["TSL-E114"] })
    expect(outcome(SHADOWS, "lowTone")?.status).toBe("extracted")
    expect(fn(SHADOWS, "lowTone")?.params.map((p) => p.type)).toEqual([{ k: "lit", value: "low" }])
  })

  it("the refused top-level enum Level stays TSL-E114 at a parameter", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(SHADOWS, "topLevel")).toMatchObject({ status: "refused", codes: ["TSL-E114"] })
    expect(fn(SHADOWS, "topLevel")).toBeUndefined()
  })

  it("the refused top-level enum Level stays TSL-E114 as an alias target and as a union of its member literals", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    expect(outcome(SHADOWS, "AliasLevel")).toMatchObject({ status: "refused", codes: ["TSL-E114"] })
    expect(outcome(SHADOWS, "optLevel")).toMatchObject({ status: "refused", codes: ["TSL-E114"] })
    expect(fn(SHADOWS, "optLevel")).toBeUndefined()
  })

  /** The decl id `Tones.Level` maps to at `useTone`'s parameter: the namespace's own enum of its string members. */
  async function toneLevel() {
    const { outcome, fn, decl } = await fixture()
    expect(outcome(SHADOWS, "useTone")?.status).toBe("extracted")
    const [param] = fn(SHADOWS, "useTone")?.params.map((p) => p.type) ?? []
    expect(param?.k).toBe("ref")
    expect(decl(SHADOWS, (param as { decl: string }).decl)).toMatchObject({ k: "enum", members: ["high", "low"] })
    return param
  }

  it("Tones.Level, named like the refused top-level enum Level, is its own enum at a parameter and a return type", { timeout: 120000 }, async () => {
    const { fn } = await fixture()
    const param = await toneLevel()
    expect(param).not.toEqual(ref("Level"))
    expect(fn(SHADOWS, "useTone")?.result).toEqual(param)
  })

  it("Tones.Level is its own enum at a field", { timeout: 120000 }, async () => {
    const { outcome, decl } = await fixture()
    const param = await toneLevel()
    expect(outcome(SHADOWS, "ToneHolder")).toMatchObject({ status: "typeOnly", codes: [] })
    expect(decl(SHADOWS, `t:${SHADOWS}#ToneHolder`)).toMatchObject({ k: "record", fields: [{ name: "t", type: param }] })
  })

  it("Tones.Level is its own enum as an alias target, and through the alias", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    const param = await toneLevel()
    expect(outcome(SHADOWS, "AliasTone")).toMatchObject({ status: "typeOnly", codes: [] })
    expect(outcome(SHADOWS, "viaAliasTone")?.status).toBe("extracted")
    expect(fn(SHADOWS, "viaAliasTone")?.params.map((p) => p.type)).toEqual([param])
    expect(fn(SHADOWS, "viaAliasTone")?.result).toEqual(param)
  })

  it("at a field, each nested type maps as at a parameter",{ timeout: 120000 }, async () => {
    const { fn, decl } = await fixture()
    const holder = decl(SHADOWS, `t:${SHADOWS}#HolderInner`)
    expect(holder?.k).toBe("record")
    const field = (name: string) => (holder as { fields: readonly { name: string; type: TsirType }[] }).fields.find((f) => f.name === name)?.type
    expect(field("s")).toEqual(fn(SHADOWS, "innerShape")?.params[0]?.type)
    expect(field("c")).toEqual(fn(SHADOWS, "innerColor")?.params[0]?.type)
    expect(field("g")).toEqual(fn(SHADOWS, "innerMsg")?.params[0]?.type)
    expect(field("p")).toEqual(fn(SHADOWS, "innerPair")?.params[0]?.type)
    expect(field("m")).toEqual(fn(SHADOWS, "innerMode")?.params[0]?.type)
  })
})

describe("a namespace alias is never refused with a set-aside top-level alias of its name (T-P6-66)", () => {
  const UNREADABLE = `${DIR}/unreadable`

  /** The extraction of the `unreadable` program with the first contained read of the type collection made to panic. */
  async function faulted() {
    let seen = false
    probeNativeReads(() => {
      if (seen) return
      const asker = (new Error().stack ?? "").split("\n").slice(1).find((l) => !l.includes("/src/tsapi.ts") && !l.includes("own-nested-class-types")) ?? ""
      if (!/\/src\/types(?:\.ts|\/[\w-]+\.ts):\d+/.test(asker)) return
      seen = true
      throw new Error("injected checker panic")
    })
    try {
      return await extractProgram(`${REPO}/${UNREADABLE}/tsconfig.json`, { repoRoot: REPO })
    } finally {
      probeNativeReads(undefined)
    }
  }

  it("the set-aside alias refuses its own uses TSL-E241, and the namespace's alias of the same name is mapped", { timeout: 120000 }, async () => {
    const { outcomes, program } = await faulted()
    const outcome = (name: string) => outcomes.find((o) => o.decl === `v:${UNREADABLE}/a.ts#${name}` || o.decl === `t:${UNREADABLE}/a.ts#${name}`)
    expect(outcome("U")).toMatchObject({ status: "refused", codes: ["TSL-E241"] })
    expect(outcome("useTop")).toMatchObject({ status: "refused", codes: ["TSL-E241"] })
    expect(outcome("useInner")?.status).toBe("extracted")
    const fn = program.modules.find((m) => m.path === `${UNREADABLE}/a.ts`)?.functions.find((f) => f.name === "useInner")
    expect(fn?.params.map((p) => p.type)).toEqual([fn?.result])
  })
})

describe("a tagged data class of a namespace is the data class's record, not the top-level class of its name (T-P6-66)", () => {
  const DATA = `${DIR}/data/a.ts`
  const data = memoInTests(() => extractTypeValid(`${REPO}/${DIR}/data/tsconfig.json`, { repoRoot: REPO }))

  it("NS.Fault maps to the record of its tag and data fields; the top-level Fault keeps its own record", { timeout: 120000 }, async () => {
    const { program, outcomes } = await data()
    const module = program.modules.find((m) => m.path === DATA) as TsirModule
    const fn = (name: string) => module.functions.find((f) => f.name === name)
    expect(outcomes.find((o) => o.decl === `v:${DATA}#nsFault`)?.status).toBe("extracted")
    expect(fn("topFault")?.params.map((p) => p.type)).toEqual([{ k: "ref", decl: `t:${DATA}#Fault` }])
    const [param] = fn("nsFault")?.params.map((p) => p.type) ?? []
    expect(param).not.toEqual({ k: "ref", decl: `t:${DATA}#Fault` })
    expect(module.types.find((t) => t.id === (param as { decl: string }).decl)).toMatchObject({
      k: "record",
      fields: [{ name: "reason", type: { k: "str" } }, { name: "_tag", type: { k: "lit", value: "Fault" } }],
    })
  })
})
