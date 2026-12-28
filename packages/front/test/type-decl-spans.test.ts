import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import type { SourceSpan, TsirModule, TsirTypeDecl } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirProgram, encodeTsirProgram } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, type Node, type SourceFile } from "../src/tsapi.ts"
import { checkpointTypeMap, collectTypeDecls, createTypeMapContext, declarationSpan, declarations, mapType, rollbackTypeMap } from "../src/types.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P0-27 (EL-COMP-005 §2, `tsir/0.10`): every TSIR type declaration the front end emits carries a span in its own
 * module's file. A named type (interface, enum, class, a union alias) is spanned at its top-level statement; a type the
 * mapper synthesizes (an inline object type, a string-literal union, a variant record) at the earliest site in source
 * order the mapper synthesized it at, whatever order the mapper met its sites in. */

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const TSCONFIG = programConfig({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] })

/** `early` (line 1) uses the inline record `{ readonly n: number }` that the interface `Box` (line 2) uses too: the
 * mapper collects `Box` first, so it meets the record there first, yet the record's span is `early`'s site. */
const SOURCE = `export function early(p: { readonly n: number }): number { return p.n }
export interface Box { readonly inner: { readonly n: number }; readonly kind: "a" | "b" }
export type Shape = { readonly tag: "c"; readonly r: number } | { readonly tag: "s"; readonly side: number }
export function area(s: Shape): number { return s.tag === "c" ? s.r : s.side }
export enum Color { Red = "red", Blue = "blue" }
export function pick(c: Color, b: Box): number { return c === Color.Red ? b.inner.n : 0 }
`

function project(files: Readonly<Record<string, string>>): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-type-decl-spans-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text)
  return dir
}

async function moduleOf(source: string): Promise<TsirModule> {
  const dir = project({ "input.ts": source })
  const { program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  return program.modules.find((m) => m.path === "input.ts")!
}

const text = (span: SourceSpan | undefined, source = SOURCE): string => (span === undefined ? "<none>" : source.slice(span.start, span.end))
const named = (module: TsirModule, suffix: string): TsirTypeDecl => {
  const found = module.types.find((t) => t.id.endsWith(`#${suffix}`))
  if (found === undefined) throw new Error(`no type #${suffix} in ${module.types.map((t) => t.id).join(", ")}`)
  return found
}
const where = (span: SourceSpan | undefined): number => span?.start ?? -1

describe("the front end spans every type declaration it emits (T-P0-27)", () => {
  it("every declaration has a span in its module's file whose line and column agree with its offsets", async () => {
    const module = await moduleOf(SOURCE)
    expect(module.types.length).toBeGreaterThanOrEqual(7)
    for (const decl of module.types) {
      const span = decl.span
      expect(span, decl.id).toBeDefined()
      expect(span!.file, decl.id).toBe("input.ts")
      expect(span!.end, decl.id).toBeGreaterThan(span!.start)
      const before = SOURCE.slice(0, span!.start).split("\n")
      expect([span!.line, span!.column], decl.id).toEqual([before.length, before[before.length - 1]!.length + 1])
    }
  })

  it("a named type is spanned at its top-level statement: an interface, a union alias, an enum", async () => {
    const module = await moduleOf(SOURCE)
    expect(text(named(module, "Box").span)).toBe(SOURCE.split("\n")[1])
    expect(text(named(module, "Shape").span)).toBe(SOURCE.split("\n")[2])
    expect(text(named(module, "Color").span)).toBe(SOURCE.split("\n")[4])
  })

  it("a named union's variant records are spanned at their member type nodes", async () => {
    const module = await moduleOf(SOURCE)
    const shape = named(module, "Shape")
    if (shape.k !== "union") throw new Error("Shape is not a union")
    const records = shape.variants.map((v) => module.types.find((t) => t.id === v.record)!)
    expect(records.map((r) => text(r.span))).toEqual(['{ readonly tag: "c"; readonly r: number }', '{ readonly tag: "s"; readonly side: number }'])
  })

  it("a synthesized type is spanned at its earliest site in source order, not at the first one the mapper met", async () => {
    const module = await moduleOf(SOURCE)
    const record = module.types.find((t) => t.k === "record" && t.fields.length === 1 && t.fields[0]!.name === "n")!
    // Inside `early`, on line 1, before `Box`'s statement where the mapper met it first.
    expect(record.span!.line).toBe(1)
    expect(where(record.span)).toBeLessThan(SOURCE.indexOf("export interface Box"))
    expect(SOURCE.slice(0, SOURCE.indexOf("\n"))).toContain(text(record.span))
    // The literal union `"a" | "b"` is synthesized inside `Box` only.
    const literal = module.types.find((t) => t.k === "enum" && t.members.join() === "a,b")!
    const box = named(module, "Box").span!
    expect(literal.span!.start).toBeGreaterThanOrEqual(box.start)
    expect(literal.span!.end).toBeLessThanOrEqual(box.end)
  })

  it("the same source extracted twice spans every declaration identically; the module decodes and re-encodes", async () => {
    const first = await moduleOf(SOURCE)
    const second = await moduleOf(SOURCE)
    expect(second.types.map((t) => [t.id, t.span])).toEqual(first.types.map((t) => [t.id, t.span]))
    const program = { schemaVersion: SCHEMA_VERSION, project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" }, dependencies: {}, modules: [first], diagnostics: [], contentHash: "0".repeat(64) }
    const decoded = decodeTsirProgram(JSON.parse(JSON.stringify(program)))
    expect(decoded.modules[0]!.types.map((t) => t.span)).toEqual(first.types.map((t) => t.span))
    expect(encodeTsirProgram(decoded).modules[0]!.types.map((t) => t.span)).toEqual(first.types.map((t) => t.span))
  })
})

describe("a re-used synthesized declaration still takes its earliest site, in either source order (T-P0-27 review)", () => {
  /** The two lines of a reproduction, the function `early` first (`earlyFirst`) or the interface first. */
  const swap = (lines: readonly [string, string, ...string[]], earlyFirst: boolean): string =>
    (earlyFirst ? lines : [lines[1], lines[0], ...lines.slice(2)]).join("\n") + "\n"
  const lineOf = (source: string, span: SourceSpan | undefined): string => {
    if (span === undefined) return "<none>"
    return source.split("\n")[span.line - 1]!
  }

  // A recursive generic instance (`Role<"a">`): the second mapping hits the instances cache.
  const GENERIC = [
    `export function early(r: Role<"a">): number { return r.inherits.length }`,
    `export interface Holder { readonly r: Role<"a"> }`,
    `export interface Role<T extends string> { readonly name: T; readonly inherits: ReadonlyArray<Role<T>> }`,
    `export function late(h: Holder): number { return h.r.inherits.length }`,
  ] as const

  for (const earlyFirst of [true, false]) {
    it(`a recursive generic instance is spanned at its earliest use (early first: ${earlyFirst})`, async () => {
      const source = swap(GENERIC, earlyFirst)
      const module = await moduleOf(source)
      const instance = module.types.find((t) => t.k === "record" && t.name.startsWith("Role__"))
      if (instance === undefined) throw new Error(`no Role instance in ${module.types.map((t) => t.id).join(", ")}`)
      expect(instance.span!.line).toBe(1)
      expect(lineOf(source, instance.span)).toBe(earlyFirst ? GENERIC[0] : GENERIC[1])
    })
  }

  // A synthesized type inside a re-used one is noted with it, as a fresh mapping at the earlier site would note it: the
  // inline record of a generic instance met again through the instances cache (`meta`, which no body reads), and the
  // inline record of an alias expansion met at a type reference to the alias (`early`'s return type `Items`).
  const NESTED = [
    `export function early(r: Tree<"a">): Items { return r.name === "a" ? [] : [] }`,
    `export interface Holder { readonly r: Tree<"a">; readonly i: Items }`,
    `export interface Tree<T extends string> { readonly name: T; readonly meta: { readonly n: number }; readonly kids: ReadonlyArray<Tree<T>> }`,
    `export type Items = ReadonlyArray<{ readonly s: string }>`,
    `export function late(h: Holder): number { return h.r.kids.length }`,
  ] as const

  for (const earlyFirst of [true, false]) {
    it(`a synthesized type reached through a re-used one is spanned at its earliest use (early first: ${earlyFirst})`, async () => {
      const source = swap(NESTED, earlyFirst)
      const module = await moduleOf(source)
      const recordWith = (field: string): TsirTypeDecl => {
        const found = module.types.find((t) => t.k === "record" && t.fields.length === 1 && t.fields[0]!.name === field)
        if (found === undefined) throw new Error(`no record of ${field} in ${module.types.map((t) => t.id).join(", ")}`)
        return found
      }
      const instance = module.types.find((t) => t.k === "record" && t.name.startsWith("Tree__"))
      if (instance === undefined) throw new Error(`no Tree instance in ${module.types.map((t) => t.id).join(", ")}`)
      for (const decl of [instance, recordWith("n"), recordWith("s")]) {
        expect(decl.span!.line, decl.id).toBe(1)
        expect(lineOf(source, decl.span), decl.id).toBe(earlyFirst ? NESTED[0] : NESTED[1])
      }
    })
  }

  // Two instantiations the checker keeps apart (two type objects) that map to one declaration: the argument records
  // differ by `readonly` alone, which TSIR does not carry. The second is expanded again and finds the declaration the
  // first registered (`genericInstanceDeclaration`'s existing-declaration branch), and its site is noted there.
  const TWINS = [
    `export function early(t: Tree<{ x: number }>): number { return 0 }`,
    `export interface Holder { readonly t: Tree<{ readonly x: number }> }`,
    `export interface Tree<T> { readonly v: T; readonly kids: ReadonlyArray<Tree<T>> }`,
    `export function late(h: Holder): number { return h.t.kids.length }`,
  ] as const

  for (const earlyFirst of [true, false]) {
    it(`one declaration of two instantiations apart in the checker is spanned at its earliest use (early first: ${earlyFirst})`, async () => {
      const source = swap(TWINS, earlyFirst)
      const module = await moduleOf(source)
      const instances = module.types.filter((t) => t.k === "record" && t.name.startsWith("Tree__"))
      expect(instances.map((t) => t.id), "one declaration").toHaveLength(1)
      expect(instances[0]!.span!.line).toBe(1)
      expect(lineOf(source, instances[0]!.span)).toBe(earlyFirst ? TWINS[0] : TWINS[1])
    })
  }

  // The walk through a re-used declaration stops at a named one, as a fresh mapping does (a named type resolves to a
  // ref and is not expanded): met again through the instances cache (`Tree<"a">` is one checker type at both sites), the
  // instance is noted at `early`, while the inline record inside the interface `Box` and the variant record of the named
  // union `Shape` that the instance's field `c` denotes keep their own sites inside their statements.
  const NAMED = [
    `export function early(t: Tree<"a">): number { return 0 }`,
    `export interface Holder { readonly t: Tree<"a"> }`,
    `export interface Tree<T extends string> { readonly v: T; readonly box: Box; readonly c: { readonly tag: "c"; readonly r: number }; readonly kids: ReadonlyArray<Tree<T>> }`,
    `export interface Box { readonly inner: { readonly n: number } }`,
    `export type Shape = { readonly tag: "c"; readonly r: number } | { readonly tag: "s"; readonly side: number }`,
    `export function area(s: Shape): number { return s.tag === "c" ? s.r : s.side }`,
  ] as const

  for (const earlyFirst of [true, false]) {
    it(`a named type reached through a re-used one keeps its own sites (early first: ${earlyFirst})`, async () => {
      const source = swap(NAMED, earlyFirst)
      const module = await moduleOf(source)
      const instance = module.types.find((t) => t.k === "record" && t.name.startsWith("Tree__"))
      if (instance === undefined || instance.k !== "record") throw new Error(`no Tree instance in ${module.types.map((t) => t.id).join(", ")}`)
      expect(lineOf(source, instance.span)).toBe(earlyFirst ? NAMED[0] : NAMED[1])
      const inner = module.types.find((t) => t.k === "record" && t.fields.length === 1 && t.fields[0]!.name === "n")!
      expect(lineOf(source, inner.span)).toBe(NAMED[3])
      const shape = named(module, "Shape")
      if (shape.k !== "union") throw new Error("Shape is not a union")
      const circle = module.types.find((t) => t.id === shape.variants.find((v) => v.tag === "c")!.record)!
      // The instance's field `c` is that variant (`variantRecordOf`).
      expect(instance.fields.find((f) => f.name === "c")!.type).toEqual({ k: "ref", decl: circle.id })
      expect(text(circle.span, source)).toBe('{ readonly tag: "c"; readonly r: number }')
      expect(lineOf(source, circle.span)).toBe(NAMED[4])
    })
  }

  // An unnamed discriminated union, its variant records with it: the second mapping re-uses the registered union.
  const UNION = [
    `export function early(s: { readonly tag: "a"; readonly x: number } | { readonly tag: "b" }): number { return 0 }`,
    `export interface H { readonly s: { readonly tag: "a"; readonly x: number } | { readonly tag: "b" } }`,
    `export function late(h: H): number { return 1 }`,
  ] as const

  for (const earlyFirst of [true, false]) {
    it(`an unnamed discriminated union and its variant records are spanned at their earliest use (early first: ${earlyFirst})`, async () => {
      const source = swap(UNION, earlyFirst)
      const module = await moduleOf(source)
      const union = module.types.find((t) => t.k === "union")
      if (union === undefined || union.k !== "union") throw new Error(`no union in ${module.types.map((t) => t.id).join(", ")}`)
      const records = union.variants.map((v) => module.types.find((t) => t.id === v.record)!)
      for (const decl of [union, ...records]) {
        expect(decl.span!.line, decl.id).toBe(1)
        expect(lineOf(source, decl.span), decl.id).toBe(earlyFirst ? UNION[0] : UNION[1])
      }
    })
  }
})

describe("the mapper keeps a declaration's site beside it (T-P0-27)", () => {
  /** The source file `input.ts` of a project of `files` and a fresh mapper over it. */
  function withMapper<A>(files: Readonly<Record<string, string>>, use: (m: { readonly ctx: ReturnType<typeof createTypeMapContext>; readonly sourceFile: SourceFile; readonly node: (file: string, needle: string, at?: number) => Node }) => A): A {
    const dir = project(files)
    return withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ adapter, sourceFiles }) => {
      const sourceFile = sourceFiles.find((file: SourceFile) => file.fileName.endsWith("/input.ts"))!
      const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: dir })
      // The node at the first occurrence of `needle` in `file` whose text starts with it (the outermost one); `at` moves
      // the offset into the needle (`node("input.ts", "const b", 6)` is the name `b`).
      const node = (file: string, needle: string, at = 0): Node => {
        const sf = sourceFiles.find((f: SourceFile) => f.fileName.endsWith(`/${file}`))!
        const offset = sf.text.indexOf(needle) + at
        let hit: Node | undefined
        sf.forEachChild(function visit(n: Node) {
          if (hit !== undefined) return
          if (n.getStart(sf) === offset && sf.text.startsWith(needle.slice(at), offset)) hit = n
          else if (n.getStart(sf) <= offset && offset < n.getEnd()) n.forEachChild(visit)
        })
        if (hit === undefined) throw new Error(`no node at ${needle} in ${file}`)
        return hit
      }
      return use({ ctx, sourceFile, node })
    })
  }

  const OWN = `export declare const a: { readonly k: number }\nexport declare const b: { readonly k: number }\n`

  it("a rollback forgets a site with its declaration; a site in another file is no site of this module", () => {
    withMapper({ "input.ts": OWN, "other.ts": "export declare const c: { readonly k: number }\n" }, ({ ctx, node }) => {
      collectTypeDecls(ctx, [])
      const name = (file: string, id: string): Node => node(file, `const ${id}`, 6)
      const typeOf = (file: string, id: string) => ctx.adapter.typeAt(name(file, id))!
      const mark = checkpointTypeMap(ctx)
      const mapped = mapType(ctx, typeOf("input.ts", "b"), name("input.ts", "b"), 0)
      if (!("k" in mapped) || mapped.k !== "ref") throw new Error("not a record ref")
      expect(text(declarationSpan(ctx, mapped.decl), OWN)).toBe("b: { readonly k: number }")
      rollbackTypeMap(ctx, mark)
      expect(declarations(ctx).has(mapped.decl)).toBe(false)
      expect(declarationSpan(ctx, mapped.decl)).toBeUndefined()
      // Met only at a node of another file: registered, but without a site in this module.
      const elsewhere = mapType(ctx, typeOf("other.ts", "c"), name("other.ts", "c"), 0)
      if (!("k" in elsewhere) || elsewhere.k !== "ref") throw new Error("not a record ref")
      expect(declarations(ctx).has(elsewhere.decl)).toBe(true)
      expect(declarationSpan(ctx, elsewhere.decl)).toBeUndefined()
      // Then met in this file: that site is kept, and a later site in the other file does not replace it.
      mapType(ctx, typeOf("input.ts", "b"), name("input.ts", "b"), 0)
      mapType(ctx, typeOf("other.ts", "c"), name("other.ts", "c"), 0)
      expect(text(declarationSpan(ctx, elsewhere.decl), OWN)).toBe("b: { readonly k: number }")
      // An earlier site replaces it; a later one does not.
      mapType(ctx, typeOf("input.ts", "a"), name("input.ts", "a"), 0)
      expect(text(declarationSpan(ctx, elsewhere.decl), OWN)).toBe("a: { readonly k: number }")
      mapType(ctx, typeOf("input.ts", "b"), name("input.ts", "b"), 0)
      expect(text(declarationSpan(ctx, elsewhere.decl), OWN)).toBe("a: { readonly k: number }")
    })
  })

  it("at one start, the shorter site wins, in either order", () => {
    for (const shortFirst of [false, true]) {
      withMapper({ "input.ts": OWN }, ({ ctx, node }) => {
        collectTypeDecls(ctx, [])
        const type = ctx.adapter.typeAt(node("input.ts", "const a", 6))!
        const statement = node("input.ts", "export declare const a")
        // The statement's first child, its `export` modifier, starts where the statement does.
        let modifier: Node | undefined
        statement.forEachChild((child: Node) => {
          modifier ??= child
        })
        expect(modifier!.getStart(ctx.sourceFile)).toBe(statement.getStart(ctx.sourceFile))
        expect(modifier!.getEnd()).toBeLessThan(statement.getEnd())
        const sites = shortFirst ? [modifier!, statement] : [statement, modifier!]
        let id: string | undefined
        for (const site of sites) {
          const mapped = mapType(ctx, type, site, 0)
          if (!("k" in mapped) || mapped.k !== "ref") throw new Error("not a record ref")
          id = mapped.decl
        }
        expect(text(declarationSpan(ctx, id!), OWN), `short first: ${shortFirst}`).toBe("export")
      })
    }
  })

  it("a type reference to an alias notes the synthesized declarations of the alias's expansion at that reference", () => {
    const ALIASED = `export declare const a: Items\nexport type Items = ReadonlyArray<{ readonly s: string }>\n`
    withMapper({ "input.ts": ALIASED }, ({ ctx, sourceFile, node }) => {
      collectTypeDecls(ctx, [sourceFile])
      const record = [...declarations(ctx).values()].find((d) => d.k === "record" && d.fields.length === 1 && d.fields[0]!.name === "s")
      if (record === undefined) throw new Error("the alias's record was not collected")
      // Collected at the alias statement (line 2), the only site met so far.
      expect(declarationSpan(ctx, record.id)!.line).toBe(2)
      // Met again through the alias cache at the reference `Items` on line 1: that earlier site is noted.
      const reference = node("input.ts", "Items")
      expect(reference.kind).toBe(SyntaxKind.TypeReference)
      const mapped = mapType(ctx, ctx.adapter.typeAt(reference)!, reference, 0)
      expect(mapped).toEqual({ k: "array", elem: { k: "ref", decl: record.id }, readonly: true })
      expect(text(declarationSpan(ctx, record.id), ALIASED)).toBe("Items")
      expect(declarationSpan(ctx, record.id)!.line).toBe(1)
    })
  })

  it("an undeclared id has no span", () => {
    withMapper({ "input.ts": OWN }, ({ ctx }) => {
      expect(declarationSpan(ctx, "t:input.ts#Nothing")).toBeUndefined()
    })
  })
})
