import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { consumerOf, entryFailures, run } from "./support/lower-panic-sweep.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-413: the type of a use of a recursive type is the declaration of its module, however the use names it. */

const DIR = "packages/translate/test/fixtures/recursive-type-of-another-module"
const repoRoot = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const FORMS = "packages/front/test/fixtures/other-modules"
const loadForms = memoInTests(() => extractProgram(`${FORMS}/tsconfig.json`, { repoRoot }))
const ROUTES = "packages/front/test/fixtures/other-modules-routes"
const loadRoutes = memoInTests(() => extractProgram(`${ROUTES}/tsconfig.json`, { repoRoot }))
const EQUAL = "packages/translate/test/fixtures/equal-recursive-types"
const loadEqual = memoInTests(() => extractProgram(`${EQUAL}/tsconfig.json`, { repoRoot }))
const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot }))
const ref = (file: string, name: string): TsirType => ({ k: "ref", decl: `t:${DIR}/${file}.ts#${name}` })

async function functionOf(file: string, name: string) {
  const { program } = await load()
  return program.modules.find((m) => m.path === `${DIR}/${file}.ts`)!.functions.find((f) => f.name === name)!
}
async function typesOf(file: string): Promise<readonly string[]> {
  const { program } = await load()
  return program.modules.find((m) => m.path === `${DIR}/${file}.ts`)!.types.map((t) => t.id)
}
async function messageOf(name: string): Promise<string | undefined> {
  const { program } = await load()
  const source = readFileSync(`${repoRoot}/${DIR}/refused.ts`, "utf8")
  const start = source.indexOf(`const ${name} `)
  return program.diagnostics.find((d) => d.span.file.endsWith("/refused.ts") && d.span.start >= start && d.span.start < source.indexOf("\n", start))?.message
}

describe("a recursive type of another module (T-P6-413)", () => {
  it.each([
    ["matcher", "depth", ref("matcher", "M")],
    ["input", "readM", ref("matcher", "M")],
    ["input", "strip", ref("matcher", "M")],
    ["third", "weigh", ref("third", "Rule")],
    ["same", "totalSame", ref("same", "Trace")],
    ["tree", "names", ref("tree", "Role__str")],
    ["trees", "left", ref("tree", "Fork")],
    ["trees", "flip", ref("tree", "Tree")],
  ])("%s.%s takes %j", async (file, name, type) => {
    expect((await functionOf(file, name)).params[0]!.type).toEqual(type)
  })

  it("a union that several modules declare has one name in every module that imports them, in whatever order (T-P6-458)", async () => {
    const { program } = await loadEqual()
    const parameter = (file: string): TsirType => program.modules.find((m) => m.path === `${EQUAL}/${file}.ts`)!.functions.find((f) => f.name === "g")!.params[0]!.type
    // `mo.ts` imports `m.ts` first and `om.ts` imports `third.ts` first.
    expect([parameter("mo"), parameter("om")]).toEqual([{ k: "ref", decl: `t:${EQUAL}/third.ts#G` }, { k: "ref", decl: `t:${EQUAL}/third.ts#G` }])
  })

  it("the fields of a type that holds one are at the declaration, below nothing or `null` too", async () => {
    const { program } = await load()
    const holder = program.modules.find((m) => m.path === `${DIR}/input.ts`)!.types.find((t) => t.name === "H")
    expect(holder).toMatchObject({ fields: [{ name: "m", optional: true, type: { k: "option", some: ref("matcher", "M"), none: "undef" } }, { name: "t", type: { k: "option", some: ref("matcher", "Trace"), none: "null" } }] })
  })

  it.each([
    ["renamed", "types.ts#Tree"],
    ["byDefault", "types.ts#Chain"],
    ["byNamespace", "holders.ts#ByNamespace"],
    ["group", "types.ts#ShapeGroup"],
    ["dot", "types.ts#ShapeDot"],
    ["mine", "types.ts#Shape"],
    ["writtenUnion", "types.ts#Left"],
    ["viaBack", "back.ts#Own"],
    ["ownDepth", "input.ts#Depth"],
    ["also", "types.ts#AlsoDot"],
    ["leftL", "types.ts#LeftL"],
    ["dotOfMine", "input.ts#MineDot"],
    ["ofHolds", "of-values.ts#Holds"],
  ])("%s takes the declaration %s", async (name, decl) => {
    const { program } = await loadForms()
    const module = program.modules.find((m) => m.path === `${FORMS}/input.ts`)!
    expect(module.functions.find((f) => f.name === name)!.params[0]!.type).toEqual({ k: "ref", decl: `t:${FORMS}/${decl}` })
  })

  it.each([["inPlace", "holders"], ["ofValue", "holders"], ["ofMade", "of-values"]])("%s: a type literal of another module that holds a recursive type is that module's record", async (name, home) => {
    const { program } = await loadForms()
    const [of, by] = [home, "input"].map((file) => program.modules.find((m) => m.path === `${FORMS}/${file}.ts`)!)
    const { type } = by!.functions.find((f) => f.name === name)!.params[0]!
    expect(of!.types.map((t) => t.id)).toContain(type.k === "ref" ? type.decl : type.k)
  })

  it.each([
    ["default", "a-default.ts#T"],
    ["namespace", "b-namespace.ts#T"],
    ["place", "c-place.ts#T"],
    ["held", "d-holds.ts#Holds"],
    ["typeof", "e-typeof.ts#RecordNSeed-f356f6ec491b"],
    ["field", "f-field.ts#Field"],
    ["each-other", "h-class.ts#T"],
    ["global", "m-type.ts#T"],
    ["in-space", "n-space.ts#Holds"],
  ])("a module that leads to the type only by one route (%s) takes the declaration %s", async (route, decl) => {
    const { program } = await loadRoutes()
    const use = program.modules.find((m) => m.path === `${ROUTES}/use-${route}.ts`)!
    expect(use.functions[0]!.params[0]!.type).toEqual({ k: "ref", decl: `t:${ROUTES}/${decl}` })
    expect(use.types).toEqual([])
  })

  it("the route may be an inferred type, or modules that need each other for their values", async () => {
    const { program } = await loadRoutes()
    const moduleOf = (name: string) => program.modules.find((m) => m.path === `${ROUTES}/${name}.ts`)!
    expect(moduleOf("use-inferred").functions[0]!.result).toEqual({ k: "ref", decl: `t:${ROUTES}/g-value.ts#T` })
    expect(moduleOf("use-each-other").functions[0]!.params[1]!.type).toEqual({ k: "ref", decl: `t:${ROUTES}/h-size.ts#S` })
    expect(["h-class", "h-size"].map((name) => moduleOf(name).types.map((t) => t.name))).toEqual([["Node2", "T"], ["S"]])
  })

  it("a module that needs another only for a value, which holds its type, is no cycle of types", async () => {
    const { program } = await loadRoutes()
    const back = program.modules.find((m) => m.path === `${ROUTES}/use-value-back.ts`)!
    expect(back.functions[0]!.params[0]!.type).toEqual({ k: "ref", decl: `t:${ROUTES}/o-holder.ts#Holder` })
    expect(back.functions[0]!.result).toEqual({ k: "ref", decl: `t:${ROUTES}/p-recursive.ts#R` })
    expect(back.types).toEqual([])
  })

  it.each([
    ["space", 2, "class K of another module"],
    ["alias", 2, "class L of another module"],
    ["global", 3, "class M of another module"],
  ])("a cycle of types through a namespace, an alias of one or a global type is refused at the use (%s)", async (route, line, message) => {
    const { program } = await loadRoutes()
    const refusals = program.diagnostics.filter((d) => d.span.file === `${ROUTES}/use-${route}.ts`)
    expect(refusals).toEqual([expect.objectContaining({ code: "TSL-E107", message: expect.stringContaining(message) })])
    expect(refusals[0]!.span.line).toBe(line)
    expect(refusals[0]!.message).toContain("(TSL-E118)")
  })

  it("a recursive type of a file that is no module of the program is refused", async () => {
    const { outcomes } = await loadRoutes()
    expect(outcomes.find((o) => o.decl === `v:${ROUTES}/use-ambient.ts#use`)).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
  })

  it("a recursive type of a package that ships its sources is refused", async () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-recursive-type-of-a-package-")))
    try {
      mkdirSync(join(dir, "node_modules/rec"), { recursive: true })
      const files = {
        "node_modules/rec/package.json": JSON.stringify({ name: "rec", version: "1.0.0", type: "module", exports: "./index.ts" }),
        "node_modules/rec/index.ts": "export interface T { readonly n: number; readonly in: readonly T[] }\n",
        "use.ts": 'import type { T } from "rec"\nexport const use = (t: T): number => t.n\n',
        "tsconfig.json": programConfig({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: ["use.ts"] }),
      }
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
      const { outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      expect(outcomes).toEqual([expect.objectContaining({ decl: "v:use.ts#use", status: "refused", codes: ["TSL-E118"] })])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.each(["plain", "flatA"])("%s: a type that does not reach itself is no reference: its shape is one for the program", async (name) => {
    const { program } = await loadForms()
    const { functions, types } = program.modules.find((m) => m.path === `${FORMS}/input.ts`)!
    const { type } = functions.find((f) => f.name === name)!.params[0]!
    expect(types.map((t) => t.id)).toContain(type.k === "ref" ? type.decl : type.k)
  })

  it.each([
    ["ring", "TSL-E118", "recursive type RingA of "],
    ["ringUnion", "TSL-E118", "recursive type RingUnion of "],
    ["ringOdd", "TSL-E102", "A symbol-typed value is outside the verified subset: `symbol`"],
  ])("%s: a type of a module on a cycle is refused %s only for its recursion", async (name, code, message) => {
    const { program, outcomes } = await loadForms()
    const { span } = outcomes.find((o) => o.decl === `v:${FORMS}/input.ts#${name}`)!
    const refusals = program.diagnostics.filter((d) => d.span.file === span!.file && d.span.line === span!.line)
    expect(refusals).toEqual([expect.objectContaining({ code, message: expect.stringContaining(message) })])
  })

  it("a literal with the fields of an interface, and a union beside `null`, are at the declaration", async () => {
    const { program } = await loadForms()
    const { functions } = program.modules.find((m) => m.path === `${FORMS}/input.ts`)!
    expect(functions.find((f) => f.name === "written")!.result).toEqual({ k: "ref", decl: `t:${FORMS}/types.ts#Tree` })
    for (const [name, at, none] of [["mine", 1, "null"], ["underNil", 0, "undef"]] as const) {
      expect(functions.find((f) => f.name === name)!.params[at]!.type).toEqual({ k: "option", some: { k: "ref", decl: `t:${FORMS}/types.ts#Shape` }, none })
    }
  })

  it("each module declares its own types, once, also where two modules import each other's functions", async () => {
    const { program } = await loadForms()
    const declared = Object.fromEntries(program.modules.map((m) => [m.path.slice(FORMS.length + 1), m.types.filter((t) => t.k !== "enum").map((t) => t.id)]))
    expect(declared["input.ts"]).toEqual([expect.stringContaining("#Depth"), expect.stringContaining("#MineDot"), expect.stringContaining("#RecordN-"), expect.stringContaining("#RecordX-"), expect.stringContaining("#RecordA-")])
    expect(declared["back.ts"]).toEqual([`t:${FORMS}/back.ts#Own`])
    expect(declared["barrel.ts"]).toEqual([])
    const ids = Object.values(declared).flat()
    expect(new Set(ids).size).toBe(ids.length)
  })

  it("a class that is a member of a union of another module takes no value with a key it does not hold", async () => {
    const { program } = await loadRoutes()
    const refusals = program.diagnostics.filter((d) => d.span.file === `${ROUTES}/use-classes.ts`)
    expect(refusals.map((d) => d.span.line)).toEqual([3, 4, 5, 6, 8])
    for (const { message } of refusals) expect(message).toMatch(/with its own property `extra` .*flows to the class type (?:Lit|P)/)
  })

  it("when the checker fails on a read of another module, no use has another type, and a type of its own module stays", { timeout: 600_000 }, async () => {
    const target = { fixture: "other-modules" }
    const base = await run(target, undefined, true)
    const reads = new Map<string, number[]>()
    for (const [at, key] of base.keys.entries()) {
      const site = key.split(" < ")[0]!
      if (consumerOf(key).startsWith("src/types/other-modules.ts:")) reads.set(site, [...(reads.get(site) ?? []), at])
    }
    expect(reads.size).toBeGreaterThan(10)
    // The first read of a line of the mapper is made while another module's types are collected.
    for (const [at, key] of base.keys.entries()) {
      const site = key.split(" < ")[0]!
      if (consumerOf(key).startsWith("src/types/map-type.ts:") && !reads.has(site)) reads.set(site, [at])
    }
    const own = `v:${FORMS}/input.ts#ownDepth`
    for (const [site, at] of reads) {
      // The last read of a line, and seven spread over the others.
      for (const read of new Set([at.at(-1)!, ...Array.from({ length: 7 }, (_, i) => at[Math.floor((i * at.length) / 7)]!)])) {
        const faulty = await run(target, read)
        expect(entryFailures(base, faulty)).toEqual([])
        // What fails is another module: a type of this one is still read.
        if (site.startsWith("canonicalSymbol")) expect(faulty.outcomes[own]).toBe(base.outcomes[own])
      }
    }
  })

  it("no module declares the type of another", async () => {
    const files = ["again", "same", "third", "input", "tree", "trees", "refused", "matcher"]
    for (const file of files) expect((await typesOf(file)).filter((id) => !id.startsWith(`t:${DIR}/${file}.ts#`))).toEqual([])
    expect(await typesOf("again")).toEqual([])
    expect((await typesOf("trees")).filter((id) => /#(?:Role|Tree|Dflt|Fork|Uses)/.test(id))).toEqual([])
  })

  it.each([
    ["mt", `breaks positivity: type MapTree is refused by its module ${DIR}/declines.ts: `],
    ["badU", `type BadU is refused by its module ${DIR}/declines.ts: `],
    ["bad", `type Bad is refused by its module ${DIR}/declines.ts: `],
    ["hb", `type HoldsBad is refused by its module ${DIR}/declines.ts: `],
    ["plain", `type Plain is refused by its module ${DIR}/declines.ts: `],
    ["cyc", `recursive type A of ${DIR}/cycle-a.ts, a module on a cycle of modules whose types name each other: put the types of the cycle in one module`],
    ["roleOfNumber", `recursive instantiation of the generic Role of another module (${DIR}/tree.ts)`],
  ])("%s: the refusal at the use names the module", async (name, message) => {
    expect(await messageOf(name)).toContain(message)
  })
})
