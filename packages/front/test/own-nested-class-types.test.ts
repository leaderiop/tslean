import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirModule, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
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
    expect(decl(SHADOWS, (param as { decl: string }).decl)).toMatchObject({ k: "union", tagField: "tag", variants: [{ tag: "open" }, { tag: "close" }] })
  })

  it("at a field, each nested type maps as at a parameter", { timeout: 120000 }, async () => {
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
