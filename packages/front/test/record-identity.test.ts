import { describe, expect, it } from "vitest"

import type { Diagnostic, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node, SourceFile } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, declarationDiagnostics, declarations, mapType, mapTypeDetached } from "../src/types.ts"

/** T-CHK-11 (C09.9, C09.18): the identity of an anonymous record is its full structural type. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/record-identity"

interface Extracted {
  readonly module: TsirModule
  readonly decls: ReadonlyMap<string, TsirTypeDecl>
  /** The first parameter's declaration id of the function `fn` (through an option or a union ref). */
  readonly paramDecl: (fn: string) => string
}

const refOf = (type: TsirType): string => {
  if (type.k === "ref") return type.decl
  if (type.k === "option") return refOf(type.some)
  throw new Error(`not a ref: ${JSON.stringify(type)}`)
}

async function extract(dir: string): Promise<Extracted> {
  const { program, outcomes } = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
  const module = program.modules.find((m) => m.path === `${dir}/input.ts`) as TsirModule
  const decls = new Map(module.types.map((d) => [d.id as string, d]))
  return {
    module,
    decls,
    paramDecl: (fn) => {
      const found = module.functions.find((f) => f.name === fn)
      if (found === undefined) throw new Error(`no function ${fn}`)
      return refOf(found.params[0]!.type)
    },
  }
}

const nameOf = (id: string): string => id.slice(id.indexOf("#") + 1)
const record = (x: Extracted, fn: string) => {
  const decl = x.decls.get(x.paramDecl(fn))
  if (decl?.k !== "record") throw new Error(`${fn}: not a record`)
  return decl
}

describe("anonymous record identity is the full structural type (T-CHK-11)", () => {
  it("same field names, different element types: two declarations, each parameter refs its own", async () => {
    const x = await extract(DIR)
    const nums = record(x, "sumNums")
    const strs = record(x, "joinStrs")
    expect(nums.id).not.toBe(strs.id)
    expect(nums.name).not.toBe(strs.name)
    expect(nums.fields).toEqual([{ name: "a", type: { k: "array", elem: { k: "num" }, readonly: false }, optional: false }])
    expect(strs.fields).toEqual([{ name: "a", type: { k: "array", elem: { k: "str" }, readonly: false }, optional: false }])
    expect(x.module.types.filter((d) => d.k === "record" && d.fields.length === 1 && d.fields[0]!.name === "a").length).toBeGreaterThan(1)
  })

  it("equal keys share one declaration (a property `readonly` modifier is not a model difference)", async () => {
    const x = await extract(DIR)
    expect(x.paramDecl("sumNumsAgain")).toBe(x.paramDecl("sumNums"))
  })

  it("a type-level `readonly`, optional vs required, number vs bigint vs string, nested records all separate", async () => {
    const x = await extract(DIR)
    const ids = new Map<string, string>(
      ["sumNums", "roNums", "numField", "bigField", "strField", "optField", "nestNum", "nestStr"].map((fn) => [fn, x.paramDecl(fn)]),
    )
    expect(new Set(ids.values()).size).toBe(ids.size)
    // The two rows the readonly and optional mutants die on, by name.
    expect(ids.get("roNums")).not.toBe(ids.get("sumNums"))
    expect(ids.get("optField")).not.toBe(ids.get("numField"))
    expect(record(x, "optField").fields[0]).toMatchObject({ name: "a", optional: true })
    expect(record(x, "numField").fields[0]).toMatchObject({ name: "a", optional: false })
    // A nested record is compared by its own identity.
    expect(record(x, "nestNum").fields[0]!.type).not.toEqual(record(x, "nestStr").fields[0]!.type)
  })

  it("two unnamed unions over the same tags with different payloads are two unions over two variant records", async () => {
    const x = await extract(DIR)
    const un = x.decls.get(x.paramDecl("unionNums"))
    const us = x.decls.get(x.paramDecl("unionStrs"))
    if (un?.k !== "union" || us?.k !== "union") throw new Error("not unions")
    expect(un.id).not.toBe(us.id)
    const variantX = (u: typeof un) => x.decls.get(u.variants.find((v) => v.tag === "x")!.record)
    expect(variantX(un)?.id).not.toBe(variantX(us)?.id)
    expect(variantX(un)).toMatchObject({ k: "record", fields: [{ name: "v", type: { k: "array", elem: { k: "num" } } }] })
    expect(variantX(us)).toMatchObject({ k: "record", fields: [{ name: "v", type: { k: "array", elem: { k: "str" } } }] })
  })

  it("intersections merging the same names with different types are two declarations", async () => {
    const x = await extract(DIR)
    expect(x.paramDecl("mergedNum")).not.toBe(x.paramDecl("mergedStr"))
    expect(nameOf(x.paramDecl("mergedNum"))).toMatch(/^Merged/)
  })

  it("audit: an anonymous record with the field NAMES of a collected interface but other types is not that interface", async () => {
    const x = await extract(DIR)
    const named = [...x.decls.values()].find((d) => d.k === "record" && nameOf(d.id) === "Named")
    expect(named).toBeDefined()
    expect(x.paramDecl("namedSame")).toBe(named!.id)
    expect(x.paramDecl("namedOther")).not.toBe(named!.id)
    expect(record(x, "namedOther").fields[0]).toMatchObject({ name: "p", type: { k: "array", elem: { k: "str" } } })
  })

  it("audit: an anonymous record carrying a variant's tag but other field types is not that variant", async () => {
    const x = await extract(DIR)
    const shape = [...x.decls.values()].find((d) => d.k === "union" && nameOf(d.id) === "Shape")
    if (shape?.k !== "union") throw new Error("no Shape")
    const circle = shape.variants.find((v) => v.tag === "circle")!.record
    expect(x.paramDecl("shapeSame")).toBe(circle)
    expect(x.paramDecl("shapeOther")).not.toBe(circle)
  })

  it("closer: `{a: number[]}`, `{a: Len | undefined}` and `{a: Len}` are three declarations (T-FLOW-11 repro, Node witness)", async () => {
    const x = await extract(DIR)
    const ids = [x.paramDecl("sumNums"), x.paramDecl("lenOpt"), x.paramDecl("lenReq")]
    expect(new Set(ids).size).toBe(3)
    expect(new Set(ids.map(nameOf)).size).toBe(3)
    const opt = record(x, "lenOpt").fields[0]!
    expect(opt).toMatchObject({ name: "a", optional: false })
    expect(opt.type).not.toEqual(record(x, "sumNums").fields[0]!.type)
    expect(opt.type).not.toEqual(record(x, "lenReq").fields[0]!.type)
  })

  it("closer: the order of the fields inside one record is not part of its identity, the field types in each position are", async () => {
    const x = await extract(DIR)
    expect(x.paramDecl("orderAB")).toBe(x.paramDecl("orderBA"))
    expect(x.paramDecl("orderBAother")).not.toBe(x.paramDecl("orderAB"))
  })

  it("closer: case-different field names (`{bc}` vs `{Bc}`, one base name `RecordBc`) are two declarations with distinct names", async () => {
    const x = await extract(DIR)
    const lower = record(x, "caseLower")
    const upper = record(x, "caseUpper")
    expect(lower.id).not.toBe(upper.id)
    expect(lower.name).not.toBe(upper.name)
    expect(nameOf(lower.id).split("-")[0]).toBe(nameOf(upper.id).split("-")[0])
    expect(lower.fields.map((f) => f.name)).toEqual(["bc"])
    expect(upper.fields.map((f) => f.name)).toEqual(["Bc"])
  })

  it("Schema.Struct text path: same names, different types, two declarations", async () => {
    const x = await extract(`${DIR}/schema`)
    expect(x.paramDecl("pairNum")).not.toBe(x.paramDecl("pairStr"))
  })

  it("every anonymous declaration's name spells a digest, and the ids are repository-relative", async () => {
    const x = await extract(DIR)
    for (const decl of x.decls.values()) {
      expect(decl.id.startsWith("t:/")).toBe(false)
      if (/^(Record|Merged|Union)[A-Z]/.test(decl.name) && decl.name.includes("-")) expect(decl.name).toMatch(/-[0-9a-f]{12}$/)
    }
    const anonymous = [...x.decls.values()].filter((d) => d.name.includes("-"))
    expect(anonymous.length).toBeGreaterThan(8)
  })

  it("order independence (source order): the same types in the opposite source order get the same names", async () => {
    const forward = await extract(DIR)
    const reversed = await extract(`${DIR}/reversed`)
    // A declaration that mentions another by id spells its module path, which differs between the two
    // fixture files; the leaf records (no ref inside) carry the comparison.
    const leaf = (d: TsirTypeDecl) => d.k === "record" && d.fields.every((f) => f.type.k !== "ref" && f.type.k !== "option")
    const leafNames = (x: Extracted) => [...x.decls.values()].filter(leaf).map((d) => d.name).sort()
    expect(leafNames(forward).length).toBeGreaterThan(8)
    expect(leafNames(reversed)).toEqual(leafNames(forward))
    for (const fn of ["sumNums", "joinStrs", "roNums", "optField", "numField", "bigField", "strField", "mergedNum", "mergedStr", "namedOther", "shapeOther", "orderAB", "orderBAother", "caseLower", "caseUpper"]) {
      expect(nameOf(reversed.paramDecl(fn)), fn).toBe(nameOf(forward.paramDecl(fn)))
    }
  })

  it("order independence (traversal order): mapping the parameters in the opposite order names every declaration the same", () => {
    const run = (reverse: boolean): Record<string, string> => {
      const out: Record<string, string> = {}
      withProject({ repoRoot: REPO, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }) => {
        const sourceFile = sourceFiles.find((f: SourceFile) => f.fileName.endsWith("/record-identity/input.ts")) as SourceFile
        const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: REPO })
        collectTypeDecls(ctx, [sourceFile])
        const params: { fn: string; at: Node }[] = []
        sourceFile.forEachChild(function visit(node: Node) {
          if (node.kind === SyntaxKind.Parameter) {
            const owner = (node as unknown as { parent: { name?: Node } }).parent.name
            if (owner !== undefined) params.push({ fn: adapter.nodeText(owner), at: (node as unknown as { name: Node }).name })
          }
          node.forEachChild(visit)
        })
        for (const { fn, at } of reverse ? [...params].reverse() : params) {
          const mapped = mapType(ctx, adapter.typeAt(at)!, at, 0)
          out[fn] = "decl" in mapped ? mapped.decl : JSON.stringify(mapped)
        }
      })
      return out
    }
    const forward = run(false)
    expect(Object.keys(forward).length).toBeGreaterThan(15)
    expect(run(true)).toEqual(forward)
  })

  it("detached equivalence: mapping a parameter's type detached names the declaration the module mapping names", async () => {
    const x = await extract(DIR)
    const detached: Record<string, string | undefined> = {}
    withProject({ repoRoot: REPO, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((f: SourceFile) => f.fileName.endsWith("/record-identity/input.ts")) as SourceFile
      const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: REPO })
      collectTypeDecls(ctx, [sourceFile])
      const before = JSON.stringify([...declarations(ctx)])
      sourceFile.forEachChild(function visit(node: Node) {
        if (node.kind === SyntaxKind.Parameter) {
          const owner = (node as unknown as { parent: { name?: Node } }).parent.name
          const fn = owner === undefined ? undefined : adapter.nodeText(owner)
          const nameNode = (node as unknown as { name: Node }).name
          const type = adapter.typeAt(nameNode)
          if (fn !== undefined && type !== undefined && x.module.functions.some((f) => f.name === fn)) {
            const mapped = mapTypeDetached(ctx, type, nameNode)
            detached[fn] = mapped === undefined ? undefined : (mapped.k === "ref" ? mapped.decl : mapped.k)
          }
        }
        node.forEachChild(visit)
      })
      // Nothing a detached mapping did is left behind (no cache entry leaks).
      expect(JSON.stringify([...declarations(ctx)])).toBe(before)
    })
    for (const fn of ["sumNums", "joinStrs", "sumNumsAgain", "roNums", "numField", "bigField", "strField", "optField", "nestNum", "nestStr", "mergedNum", "mergedStr", "namedOther", "shapeOther", "orderAB", "orderBAother", "caseLower", "caseUpper"]) {
      expect(detached[fn], fn).toBe(x.paramDecl(fn))
    }
  })

  it("a non-discriminated union of two anonymous records stays refused, never merged", async () => {
    const { outcomes } = await extractProgram(`${DIR}/refused/tsconfig.json`, { repoRoot: REPO })
    const refused = outcomes.filter((o) => o.status !== "extracted")
    expect(refused.length).toBe(1)
    expect(JSON.stringify(refused)).toContain("TSL-E103")
  })
})

describe("no declaration id is an absolute path (C09.18)", () => {
  it("a files-gathered declaration outside the repository root is refused, and no id is absolute", () => {
    withProject({ repoRoot: REPO, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((f: SourceFile) => f.fileName.endsWith("/record-identity/input.ts")) as SourceFile
      // A root that is not a prefix of the file's path: every declaration of `files` is outside it.
      const outside = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: "/ts-lean-no-such-root" })
      const gathered = collectTypeDecls(outside, [sourceFile])
      const ids = [...gathered.keys(), ...[...declarations(outside).values()].map((d) => d.id)]
      expect(ids.filter((id) => /^t:\//.test(id) || id.includes(REPO))).toEqual([])
      expect(gathered.size).toBe(0)
      const refusals = declarationDiagnostics(outside)
      expect(refusals.length).toBeGreaterThan(0)
      expect(refusals.every((d: Diagnostic) => d.code === "TSL-E116")).toBe(true)
      expect(refusals.every((d: Diagnostic) => d.message.includes("outside the repository root") && !d.message.includes(REPO))).toBe(true)
      // The synthesized-record path refuses the same way, located.
      const param = sourceFile.statements!.find((s) => s.kind === SyntaxKind.FunctionDeclaration)!
      const nameNode = (param as unknown as { parameters: { name: Node }[] }).parameters[0]!.name
      const mapped = mapType(outside, adapter.typeAt(nameNode)!, nameNode, 0)
      expect(mapped).toMatchObject({ code: "TSL-E116" })
      expect([...declarations(outside).keys()].filter((id) => /^t:\//.test(id))).toEqual([])
      // There is no throwing id constructor: every id comes from the refusing one, so nothing here threw.
      // Inside the root the same program maps with relative ids only.
      const inside = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: REPO })
      const mappedInside = mapType(inside, adapter.typeAt(nameNode)!, nameNode, 0)
      expect(mappedInside).not.toMatchObject({ code: expect.anything() })
      expect([...declarations(inside).keys()].every((id) => id.startsWith(`t:${DIR}/`))).toBe(true)
    })
  })
})
