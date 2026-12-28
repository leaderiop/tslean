import { resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/generic-recursive-interfaces/input.ts"
const TSCONFIG = "packages/front/test/fixtures/generic-recursive-interfaces/tsconfig.json"
const id = (name: string): `t:${string}#${string}` => `t:${REL}#${name}`
const OTHER_LINK: `t:${string}#${string}` = "t:packages/front/test/fixtures/generic-recursive-interfaces/other.ts#Link"
const refTo = (name: string): TsirType => ({ k: "ref", decl: id(name) })

/** T-P0-31: a recursive GENERIC interface maps by named instantiation. Each
 * instantiation that re-enters itself is one declaration (`Role<string>` →
 * `Role__str`), its recursive field a `ref` to it. Every function below was
 * refused TSL-E118 on `main` 8c9ae983 (`recursive type Role<string> has no
 * non-generic declaration to refer to`). */
describe("generic recursive interfaces map by named instantiation (T-P0-31)", () => {
  const load = memoInTests(() => extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  let module!: Extraction["program"]["modules"][number]
  let decls!: Map<string, TsirTypeDecl>
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
    module = program.modules.find((m) => m.path === REL)!
    decls = new Map<string, TsirTypeDecl>(module.types.map((d) => [d.id, d]))
  })
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const fields = (name: string) => {
    const decl = decls.get(id(name))
    return decl?.k === "record" ? decl.fields : undefined
  }
  const param = (name: string) => module.functions.find((f) => f.name === name)?.params[0]?.type

  it("maps a self-recursive generic at its default argument to one named declaration that refers to itself", () => {
    expect(decls.get(id("Role__str"))).toEqual({
      k: "record",
      id: id("Role__str"),
      name: "Role__str",
      exact: true,
      // Synthesized: spanned at a site in its own module (tsir/0.10, T-P0-27).
      span: expect.objectContaining({ file: REL }),
      fields: [
        { name: "name", optional: false, type: { k: "str" } },
        { name: "inherits", optional: false, type: { k: "array", elem: refTo("Role__str"), readonly: true } },
      ],
    })
    for (const name of ["roleName", "parentCount"]) {
      expect(status(name)?.status, name).toBe("extracted")
      expect(param(name), name).toEqual(refTo("Role__str"))
    }
  })

  it("gives one self-recursive generic at two arguments two declarations, each referring only to itself", () => {
    expect(fields("Chain__num")).toEqual([
      { name: "value", optional: false, type: { k: "num" } },
      { name: "next", optional: false, type: { k: "option", some: refTo("Chain__num"), none: "undef" } },
    ])
    expect(fields("Chain__str")).toEqual([
      { name: "value", optional: false, type: { k: "str" } },
      { name: "next", optional: false, type: { k: "option", some: refTo("Chain__str"), none: "undef" } },
    ])
    expect(param("headNumber")).toEqual(refTo("Chain__num"))
    expect(param("headString")).toEqual(refTo("Chain__str"))
    for (const name of ["headNumber", "headString", "secondNumber"]) expect(status(name)?.status, name).toBe("extracted")
    expect(module.functions.find((f) => f.name === "secondNumber")?.result).toEqual({ k: "option", some: refTo("Chain__num"), none: "undef" })
  })

  it("maps an instantiation that is not re-entered inline, its recursive field a ref to the re-entered one", () => {
    expect(status("adminName")?.status).toBe("extracted")
    const own = param("adminName")
    const record = own?.k === "ref" ? decls.get(own.decl) : undefined
    // The name is a constant of the instance (EL-COMP-018).
    expect(record?.k === "record" ? record.constants : undefined).toEqual([{ name: "name", value: "admin" }])
    expect(record?.k === "record" ? record.fields : undefined).toEqual([
      { name: "inherits", optional: false, type: { k: "array", elem: refTo("Role__str"), readonly: true } },
    ])
  })

  it("names the generic function instance at a recursive instantiation with the declaration the lowering refers to", () => {
    const instance = module.functions.find((f) => f.name.startsWith("firstOf__"))
    expect(instance?.name).toBe(`firstOf__ref(t:${REL}%23Chain__num)`)
    expect(instance?.params[0]?.type).toEqual({ k: "array", elem: refTo("Chain__num"), readonly: true })
    expect(status("firstChain")?.status).toBe("extracted")
  })

  it("refuses polymorphic recursion (Nest<number> needs Nest<Nest<number>>) at its first growing step, not at the depth bound", () => {
    expect(status("nestValue")).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    const message = program.diagnostics.find((d) => d.code === "TSL-E118")?.message ?? ""
    expect(message).toContain("polymorphic recursion: Nest re-enters itself")
    expect(message).not.toContain("depth bound")
    expect([...decls.keys()].filter((key) => key.includes("#Nest"))).toEqual([])
  })

  it("refuses polymorphic recursion whose growth is nested in the argument (Deep<number> needs Deep<ReadonlyArray<ReadonlyArray<number>>>)", () => {
    expect(status("deepValue")).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    expect(program.diagnostics.some((d) => d.code === "TSL-E118" && d.message.includes("polymorphic recursion: Deep re-enters itself"))).toBe(true)
    expect([...decls.keys()].filter((key) => key.includes("#Deep"))).toEqual([])
  })

  it("refers to a non-generic interface of another module in that module, and declares nothing for it here (T-P6-413)", () => {
    expect(status("linkValue")?.status).toBe("extracted")
    expect(param("linkValue")).toEqual({ k: "ref", decl: OTHER_LINK })
    expect([...decls.keys()].filter((key) => key.includes("#Link"))).toEqual([])
  })

  it("keeps the T-P0-29 refusal for what is not a generic interface's instantiation: a class merge", () => {
    expect(status("mergedValue")).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    expect(program.diagnostics.some((d) => d.code === "TSL-E118" && d.message.includes("recursive type Merged<number> has no non-generic declaration to refer to"))).toBe(true)
    expect([...decls.keys()].filter((key) => key.includes("#Merged"))).toEqual([])
  })

  it("still refuses a generic recursion through a Map value (TSL-E109), emitting no declaration for it", () => {
    expect(status("mapTreeLabel")).toMatchObject({ status: "refused", codes: ["TSL-E109"] })
    expect(program.diagnostics.find((d) => d.code === "TSL-E109")?.message).toContain("MapTree__num recurses through a Map/Set/function position")
    expect([...decls.keys()].filter((key) => key.includes("#MapTree"))).toEqual([])
  })

  it("maps a recursive generic at an array argument, outside any enclosing expansion of it, as a closing instantiation", () => {
    expect(status("headLength")?.status).toBe("extracted")
    expect(fields("Chain__roarr(num)")?.map((f) => f.name)).toEqual(["value", "next"])
    expect(param("headLength")).toEqual(refTo("Chain__roarr(num)"))
  })

  it("refuses an instantiation whose name a declaration of the module spells, or that another generic's instantiation took (TSL-E108)", () => {
    expect(status("treeValue")).toMatchObject({ status: "refused", codes: ["TSL-E108"] })
    expect(fields("Tree__num")).toEqual([{ name: "n", optional: false, type: { k: "num" } }])
    expect(program.diagnostics.some((d) => d.code === "TSL-E108" && d.message.includes("the instantiation Tree__num is named like a declaration of its module"))).toBe(true)
    // `Inner.Chain<number>` (a namespace's `Chain` of this module) is named `Chain__num` too, but its record is not `Chain`'s.
    expect(status("innerItem")).toMatchObject({ status: "refused", codes: ["TSL-E108"] })
    expect(program.diagnostics.some((d) => d.code === "TSL-E108" && d.message.includes("Chain__num: two different records of one instantiation"))).toBe(true)
    expect(fields("Chain__num")?.map((f) => f.name)).toEqual(["value", "next"])
  })

  it("refuses a recursive instantiation of another module's generic (TSL-E118), declaring nothing for it", () => {
    expect(status("otherItem")).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    const other = "packages/front/test/fixtures/generic-recursive-interfaces/other.ts"
    expect(program.diagnostics.some((d) => d.code === "TSL-E118" && d.message.includes(`recursive instantiation of the generic Chain of another module (${other})`))).toBe(true)
  })

  it("never leaves a ref to a declaration that its module does not emit", () => {
    const emitted = new Set<string>(program.modules.flatMap((m) => m.types.map((t) => t.id)))
    expect(emitted).toContain(OTHER_LINK)
    const dangling: string[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "ref" && typeof node["decl"] === "string" && !emitted.has(node["decl"])) dangling.push(node["decl"])
      for (const key of Object.keys(node)) walk(node[key])
    }
    walk(module.types)
    walk(module.functions)
    expect(dangling).toEqual([])
  })

  it("extracts deterministically: the same project twice gives the same declarations and functions", async () => {
    const again = await extractProgram(TSCONFIG, { repoRoot: resolve(repositoryRoot()) })
    const other = again.program.modules.find((m) => m.path === REL)!
    expect(JSON.stringify(other.types)).toBe(JSON.stringify(module.types))
    expect(JSON.stringify(other.functions)).toBe(JSON.stringify(module.functions))
  })
})

/** T-P0-31 review: an instantiation has ONE declaration, in the module that declares the generic. A module that maps an
 * instantiation of an imported recursive generic refuses it (TSL-E118) instead of declaring a second record of it: on
 * the first submission `a.ts` declared its own `Chain__num`, so `passThrough`'s `mk(n)` (a `b.ts` `Chain__num`) was
 * emitted against `a.ts`'s and its Lean did not typecheck (`B.Record_Chain__num` expected `Record_Chain__num`), and
 * `useHead`/`roundtrip` were refused by the translator (TSL-E512). */
describe("a recursive generic instantiation is declared only in the generic's module (T-P0-31)", () => {
  const DIR = "packages/front/test/fixtures/generic-recursive-interfaces/cross-module"
  const load2 = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await load2())
  })
  const moduleOf = (file: string) => program.modules.find((m) => m.path === `${DIR}/${file}`)!
  const status = (file: string, name: string) => outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`)
  const home = `t:${DIR}/b.ts#Chain__num`

  it("declares the instantiation once, in the generic's module, and its own functions refer to it", () => {
    const b = moduleOf("b.ts")
    expect(b.types.find((d) => d.id === home)).toMatchObject({ k: "record", name: "Chain__num" })
    for (const name of ["head", "mk", "second"]) expect(status("b.ts", name)?.status, name).toBe("extracted")
    expect(b.functions.find((f) => f.name === "head")?.params[0]?.type).toEqual({ k: "ref", decl: home })
    expect(b.functions.find((f) => f.name === "mk")?.result).toEqual({ k: "ref", decl: home })
  })

  it("refuses each mention of the instantiation in an importing module (TSL-E118), never declaring a second record of it", () => {
    for (const name of ["useHead", "roundtrip", "passThrough"]) {
      expect(status("a.ts", name), name).toMatchObject({ status: "refused", codes: ["TSL-E118"] })
    }
    expect(program.diagnostics.filter((d) => d.code === "TSL-E118").map((d) => d.message)).toEqual(
      Array(3).fill(`This type nests deeper than the mapper supports: recursive instantiation of the generic Chain of another module (${DIR}/b.ts): only that module declares its recursive instantiations, so this module has no declaration to refer to`),
    )
    expect(moduleOf("a.ts").types.map((d) => d.id)).toEqual([`t:${DIR}/a.ts#Own__num`])
  })

  it("still maps a recursive generic of the importing module by named instantiation", () => {
    expect(status("a.ts", "ownValue")?.status).toBe("extracted")
    expect(moduleOf("a.ts").functions.find((f) => f.name === "ownValue")?.params[0]?.type).toEqual({ k: "ref", decl: `t:${DIR}/a.ts#Own__num` })
  })

  it("leaves no module a ref to an instantiation declared outside its generic's module, nor a dangling ref", () => {
    const declared = new Set<string>(program.modules.flatMap((m) => m.types.map((d) => d.id)))
    const refs: string[] = []
    const walk = (value: unknown): void => {
      if (value === null || typeof value !== "object") return
      if (Array.isArray(value)) return value.forEach(walk)
      const node = value as Record<string, unknown>
      if (node["k"] === "ref" && typeof node["decl"] === "string") refs.push(node["decl"])
      for (const key of Object.keys(node)) walk(node[key])
    }
    for (const m of program.modules) {
      walk(m.types)
      walk(m.functions)
    }
    expect(refs.filter((ref) => !declared.has(ref))).toEqual([])
    expect(refs.filter((ref) => ref.includes("#Chain__")).every((ref) => ref === home)).toBe(true)
    expect(refs).toContain(home)
  })
})

it("a ring of three generics that goes through a Map value is refused where it is closed (T-P6-484)", async () => {
  const { program, outcomes } = await extractProgram("packages/front/test/fixtures/generic-ring/tsconfig.json", { repoRoot: repositoryRoot() })
  expect(outcomes.find((o) => o.decl.endsWith("#ringValue"))).toMatchObject({ status: "refused", codes: ["TSL-E109"] })
  expect(program.diagnostics.map((d) => d.message)).toEqual([expect.stringMatching(/RingA__num is mutually recursive with t:.*#RingC__num through a Map\/Set\/function position/)])
})
