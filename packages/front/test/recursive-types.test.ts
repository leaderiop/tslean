import { resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { declarationGroups, isRecursive } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/recursive/input.ts"
const id = (name: string): `t:${string}#${string}` => `t:${REL}#${name}`

/** T-P0-29: named types are collected BEFORE any signature maps, so a
 * recursive or mutually recursive type is met as a declaration reference
 * (`ref`) and never re-expanded until the mapper depth bound. Each test below
 * failed on `main` 5accb44 (TSL-E118 for the self-recursive shapes, TSL-E103
 * for the interface/union group, and no declaration in `module.types`). */
describe("recursive and mutually recursive named types (T-P0-29)", () => {
  const load = memoInTests(() =>
    extractProgram("packages/front/test/fixtures/recursive/tsconfig.json", {
      repoRoot: repositoryRoot(),
    }),
  )
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  let decls!: Map<string, TsirTypeDecl>
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    module = program.modules.find((m) => m.path === REL)!
    decls = new Map<string, TsirTypeDecl>(module.types.map((d) => [d.id, d]))
  })
  const status = (name: string, kind: "v" | "t" = "v") => outcomes.find((o) => o.decl === `${kind}:${REL}#${name}`)
  const fields = (name: string) => {
    const decl = decls.get(id(name))
    return decl?.k === "record" ? decl.fields : undefined
  }
  const refTo = (name: string): TsirType => ({ k: "ref", decl: id(name) })

  it("maps a self-recursive interface through an array to its own ref", () => {
    expect(fields("Tree")).toEqual([
      { name: "name", optional: false, type: { k: "str" } },
      { name: "kids", optional: false, type: { k: "array", elem: refTo("Tree"), readonly: true } },
    ])
    expect(status("kidNames")?.status).toBe("extracted")
    expect(module.functions.find((f) => f.name === "kidNames")?.params[0]?.type).toEqual(refTo("Tree"))
  })

  it("interprets read-only array callbacks in every function, recursive or not (T-P2-22)", () => {
    const models = (name: string): string[] => {
      const found: string[] = []
      const walk = (value: unknown): void => {
        if (value === null || typeof value !== "object") return
        if (Array.isArray(value)) return value.forEach(walk)
        const node = value as Record<string, unknown>
        if (node["k"] === "libCall" && typeof node["model"] === "string") found.push(node["model"])
        if (node["k"] === "extCall" && typeof node["ext"] === "string") found.push(node["ext"])
        for (const key of Object.keys(node)) walk(node[key])
      }
      walk(module.functions.find((f) => f.name === name)?.body)
      return found.sort()
    }
    expect(models("allNames")).toEqual(["lib:es/Array#prototype.flat", "lib:es/ReadonlyArray#prototype.map"])
    expect(models("kidNames")).toEqual(["lib:es/ReadonlyArray#prototype.map"])
  })

  it("maps a nullable self-link to an option of its own ref", () => {
    expect(fields("Chain")).toEqual([
      { name: "n", optional: false, type: { k: "num" } },
      { name: "next", optional: false, type: { k: "option", some: refTo("Chain"), none: "undef" } },
    ])
    expect(status("chainLength")?.status).toBe("extracted")
  })

  it("maps a mutually recursive interface pair, each side a ref to the other", () => {
    expect(fields("Left")).toEqual([{ name: "right", optional: false, type: { k: "option", some: refTo("Right"), none: "undef" } }])
    expect(fields("Right")).toEqual([{ name: "lefts", optional: false, type: { k: "array", elem: refTo("Left"), readonly: true } }])
    expect(status("rightOf")?.status).toBe("extracted")
    const groups = declarationGroups(decls)
    expect(groups.get(id("Left"))).toEqual([id("Left"), id("Right")])
    expect(isRecursive(decls, groups, id("Left"))).toBe(true)
  })

  it("maps a mutually recursive interface/union group, whichever declaration comes first", () => {
    for (const [union, record] of [["Cond", "Weighted"], ["Body2", "Node2"]] as const) {
      const u = decls.get(id(union))
      expect(u?.k, `${union} is a union declaration`).toBe("union")
      expect(fields(record), `${record} is a record`).toBeDefined()
      const groups = declarationGroups(decls)
      const group = groups.get(id(union)) ?? []
      expect(group, `${union} and ${record} share one recursive group`).toContain(id(record))
      expect(isRecursive(decls, groups, id(union))).toBe(true)
    }
    // Weighted.condition is the union's ref; the Rules variant carries Weighted refs
    expect(fields("Weighted")?.find((f) => f.name === "condition")?.type).toEqual(refTo("Cond"))
    const cond = decls.get(id("Cond"))
    expect(cond?.k === "union" ? cond.variants.map((v) => v.tag) : []).toEqual(["Leaf", "Not", "Rules"])
    const rules = decls.get(id("CondRules"))
    expect(rules?.k === "record" ? rules.fields : []).toEqual([
      { name: "rules", optional: false, type: { k: "array", elem: refTo("Weighted"), readonly: true } },
    ])
    for (const name of ["leaf", "negate", "weigh", "weightOf", "ruleCount", "bodyOf"]) {
      expect(status(name)?.status, `${name} extracts`).toBe("extracted")
    }
  })

  it("has no anonymous twin of a named type: a literal of Weighted's shape is a Weighted", () => {
    const weigh = module.functions.find((f) => f.name === "weigh")
    const object = (weigh?.body[0] as unknown as { value: { k: string; decl: string } }).value
    expect(object).toMatchObject({ k: "object", decl: id("Weighted") })
    expect([...decls.values()].filter((d) => d.k === "record" && d.fields.map((f) => f.name).join() === "condition,weight")).toHaveLength(1)
  })

  it("maps the literal of a variant to the variant's record, not a second anonymous record", () => {
    const leaf = module.functions.find((f) => f.name === "leaf")
    expect((leaf?.body[0] as unknown as { value: { decl: string } }).value.decl).toBe(id("CondLeaf"))
    expect(leaf?.result).toEqual(refTo("Cond"))
  })

  it("still refuses recursion through a Map value and through a function type (TSL-E109)", () => {
    for (const name of ["MapTree", "Thunk"]) {
      expect(status(name, "t"), `${name}`).toMatchObject({ status: "refused", codes: ["TSL-E109"] })
      expect(decls.has(id(name)), `${name} is not emitted`).toBe(false)
    }
    for (const name of ["kidCount", "nextOf"]) expect(status(name)).toMatchObject({ status: "refused", codes: ["TSL-E109"] })
  })

  it("maps a generic recursive interface by named instantiation (T-P0-31): `Wrapper<number>` closes, so it is extracted", () => {
    // T-P0-29 refused it TSL-E118 at the first re-entry. `Wrapper<number>`'s `inner` is `Wrapper<number>` again (not
    // polymorphic recursion, which generic-recursive-interfaces.test.ts refuses), so the instantiation is one declaration.
    expect(status("wrapped")?.status).toBe("extracted")
    expect(fields("Wrapper__num")).toEqual([
      { name: "inner", optional: false, type: { k: "option", some: refTo("Wrapper__num"), none: "undef" } },
      { name: "value", optional: false, type: { k: "num" } },
    ])
    expect(module.functions.find((f) => f.name === "wrapped")?.params[0]?.type).toEqual(refTo("Wrapper__num"))
    expect(program.diagnostics.filter((d) => d.code === "TSL-E118")).toEqual([])
  })

  it("refuses a caller of a refused function (TSL-E217), transitively, and never leaves a dangling call", () => {
    expect(status("hasDigit")).toMatchObject({ status: "refused", codes: ["TSL-E247"] })
    expect(status("describe")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    expect(status("describeTwice")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    const present = new Set<string>(module.functions.map((f) => f.id))
    const dangling: string[] = []
    const walk = (value: unknown, owner: string): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach((v) => walk(v, owner))
      const node = value as Record<string, unknown>
      if (node["k"] === "call" && typeof node["callee"] === "string" && node["callee"].startsWith("v:") && !present.has(node["callee"])) {
        dangling.push(`${owner} -> ${node["callee"]}`)
      }
      for (const key of Object.keys(node)) walk(node[key], owner)
    }
    for (const fn of module.functions) walk(fn.body, fn.id)
    expect(dangling).toEqual([])
    expect(program.diagnostics.some((d) => d.code === "TSL-E217" && d.message.includes("describe uses"))).toBe(true)
  })

  it("extracts deterministically: the same project twice gives the same declarations", async () => {
    const again = await extractProgram("packages/front/test/fixtures/recursive/tsconfig.json", { repoRoot: resolve(repositoryRoot()) })
    const other = again.program.modules.find((m) => m.path === REL)!
    expect(JSON.stringify(other.types)).toBe(JSON.stringify(module.types))
  })
})
