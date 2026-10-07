// T-SRC-05: D-10's one alias resolver, finished in the front. `declaredHolder` and
// `primitiveDeclaration` (lower/expr.ts) and `renderWrapperType` (specs.ts) follow alias
// chains of ANY length through the declaration lens (`@ts-lean/tsir` `decls.ts`); only
// structural nesting is bounded.
//
// The front's type mapper keeps no alias declaration (an alias is transparent: `type A = B`
// maps to B's type), so a TSIR alias chain does not arise from TypeScript source today; it
// arises from hand-built or older TSIR, which the translator and the spec pass accept. The
// tests therefore build the chains: `renderWrapperType` over synthetic modules, the spec
// pass (`attachSpecAnnotations`) over a program whose function types are rewritten to alias
// refs, and the two lowering helpers over a real lowering context whose declaration table
// has the alias chains added.

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { isPrimitiveType, resolveDecl, typeTable, unaliased } from "@ts-lean/tsir"
import type { Diagnostic, TsirExpr, TsirFunction, TsirModule, TsirProgram, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { WRAPPER_TYPE_MAX_NESTING, attachSpecAnnotations, renderWrapperType } from "../src/specs.ts"
import { declaredHolder, primitiveDeclaration, recordElementKey } from "../src/lower/expr.ts"
import { makeLowerContext, type LowerContext } from "../src/lower/context.ts"
import { checkIdentityEquality, isPrimitiveIdentityType } from "../src/ownership/identity.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"
import { collectTypeDecls, createTypeMapContext, declarations } from "../src/types.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const CHAIN_LENGTHS = [1, 8, 9, 16, 40] as const

// ---------------------------------------------------------------------------------------------
// Synthetic TSIR: alias chains and modules.
// ---------------------------------------------------------------------------------------------

const typeId = (name: string): TypeId => `t:synthetic.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: typeId(name) })
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }

/** `length` aliases `<prefix>1 = target`, `<prefix>k = <prefix>k-1`: the type to use is `ref(<prefix><length>)`. */
function aliasChain(prefix: string, length: number, target: TsirType): TsirTypeDecl[] {
  const decls: TsirTypeDecl[] = []
  for (let i = 1; i <= length; i++) {
    decls.push({ k: "alias", id: typeId(`${prefix}${i}`), name: `${prefix}${i}`, target: i === 1 ? target : ref(`${prefix}${i - 1}`) })
  }
  return decls
}

const head = (prefix: string, length: number): TsirType => ref(`${prefix}${length}`)

const recordDecl = (name: string): TsirTypeDecl => ({ k: "record", id: typeId(name), name, fields: [{ name: "x", type: NUM, optional: false }], exact: true })
const enumDecl = (name: string): TsirTypeDecl => ({ k: "enum", id: typeId(name), name, members: ["a", "b"] })
const unionDecl = (name: string, variant: string): TsirTypeDecl => ({ k: "union", id: typeId(name), name, tagField: "tag", variants: [{ tag: "v", record: typeId(variant) }] })

/** Only `types` is read by `renderWrapperType`. */
const moduleOf = (types: readonly TsirTypeDecl[]): TsirModule => ({ path: "synthetic.ts", types, functions: [], constants: [], externals: [], assumptions: [] })

const nestedArray = (levels: number, leaf: TsirType): TsirType => {
  let type = leaf
  for (let i = 0; i < levels; i++) type = { k: "array", elem: type, readonly: false }
  return type
}
const nestedText = (levels: number, leaf: string): string => {
  let text = leaf
  for (let i = 0; i < levels; i++) text = `(${text})[]`
  return text
}

const OPTION_STR: TsirType = { k: "option", some: STR, none: "undef" }

const TARGETS = [
  { name: "number", target: NUM, text: "number" },
  { name: "number[]", target: { k: "array", elem: NUM, readonly: false } as TsirType, text: "(number)[]" },
  { name: "string | undefined", target: OPTION_STR, text: "(string) | undefined" },
] as const

// ---------------------------------------------------------------------------------------------
// R2: renderWrapperType.
// ---------------------------------------------------------------------------------------------

/** One project with a function per (target, chain length): a spec over its parameter and over its result. */
const SPEC_BODIES = {
  number: { requires: "x > 0", ensures: "__result > 0", value: "x" },
  "number[]": { requires: "x.length > 0", ensures: "__result.length > 0", value: "x" },
  "string | undefined": { requires: "x === undefined || x.length > 0", ensures: "__result === undefined || __result.length > 0", value: "x" },
} as const

const functionName = (target: string, length: number): string => `${target === "number" ? "num" : target === "number[]" ? "arr" : "opt"}${length}`

const tempDirs: string[] = []
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const TSCONFIG = JSON.stringify({
  compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true },
  include: ["./**/*.ts"],
})

function project(source: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tslean-alias-chains-"))
  tempDirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
  writeFileSync(join(dir, "index.ts"), source)
  return dir
}

describe("spec wrapper (T-SRC-05)", () => {
  it("spec wrapper: an alias chain of any length renders its target type", async () => {
    // The unit view: the rendered text of the head of each chain.
    for (const { name, target, text } of TARGETS) {
      for (const length of CHAIN_LENGTHS) {
        const module = moduleOf(aliasChain("A", length, target))
        expect(renderWrapperType(head("A", length), module), `${length} aliases of ${name}`).toBe(text)
        // Inside a structure the chain costs no depth either.
        expect(renderWrapperType({ k: "array", elem: head("A", length), readonly: true }, module), `array of ${length} aliases of ${name}`).toBe(`readonly (${text})[]`)
        expect(renderWrapperType({ k: "tuple", elems: [head("A", length), NUM], readonly: false }, module), `tuple with ${length} aliases of ${name}`).toBe(`[${text}, number]`)
      }
    }
    // The pass view: the spec wrapper over a parameter and a result typed by the chain, with an
    // `//@ requires` and an `//@ ensures` over each (a wrapper type of `unknown` fails both).
    let source = ""
    for (const { name } of TARGETS) {
      const body = SPEC_BODIES[name]
      for (const length of CHAIN_LENGTHS) {
        source += `//@ requires ${body.requires}\n//@ ensures ${body.ensures}\nexport function ${functionName(name, length)}(x: ${name === "number" ? "number" : name}): ${name} { return ${body.value} }\n`
      }
    }
    const dir = project(source)
    const tsconfig = join(dir, "tsconfig.json")
    const extracted = await extractProgram(tsconfig, { repoRoot: dir })
    expect(extracted.program.diagnostics.filter((d) => /^TSL-E26/.test(d.code))).toEqual([])
    // The mapper keeps no alias declaration, so rewrite every function's parameter and result type
    // to the head of an alias chain of its length, and drop the specs the first pass attached.
    const chains = new Map<string, { readonly prefix: string; readonly length: number; readonly target: TsirType }>()
    for (const { name, target } of TARGETS) for (const length of CHAIN_LENGTHS) chains.set(functionName(name, length), { prefix: `${functionName(name, length)}_`, length, target })
    const rewritten: TsirProgram = {
      ...extracted.program,
      modules: extracted.program.modules.map((module) => ({
        ...module,
        types: [...module.types, ...[...chains.values()].flatMap((c) => aliasChain(c.prefix, c.length, c.target))],
        functions: module.functions.map((fn): TsirFunction => {
          const chain = chains.get(fn.name)
          if (chain === undefined) return fn
          const type = head(chain.prefix, chain.length)
          return { ...fn, params: fn.params.map((p) => ({ ...p, type })), result: type, specs: null }
        }),
      })),
    }
    const attached = await attachSpecAnnotations({ ...extracted, program: rewritten }, tsconfig, dir, await libraryRegistry)
    expect(attached.program.diagnostics.filter((d) => /^TSL-E26/.test(d.code)).map((d) => `${d.code} ${d.message}`)).toEqual([])
    const functions = attached.program.modules.flatMap((m) => m.functions)
    expect(functions).toHaveLength(TARGETS.length * CHAIN_LENGTHS.length)
    for (const fn of functions) {
      expect(fn.specs?.requires, `${fn.name} requires`).toHaveLength(1)
      expect(fn.specs?.ensures, `${fn.name} ensures`).toHaveLength(1)
    }
  }, 120_000)

  it("spec wrapper: only structural nesting is bounded", () => {
    expect(WRAPPER_TYPE_MAX_NESTING).toBe(64)
    const none = moduleOf([])
    // Nesting renders in full up to the bound.
    expect(renderWrapperType(nestedArray(20, NUM), none)).toBe(nestedText(20, "number"))
    expect(renderWrapperType(nestedArray(64, NUM), none)).toBe(nestedText(64, "number"))
    // One level more is `unknown` (undefined), through each structural constructor.
    expect(renderWrapperType(nestedArray(65, NUM), none)).toBeUndefined()
    let option: TsirType = NUM
    let tuple: TsirType = NUM
    for (let i = 0; i < 65; i++) {
      option = { k: "option", some: option, none: "undef" }
      tuple = { k: "tuple", elems: [tuple], readonly: false }
    }
    expect(renderWrapperType(option, none)).toBeUndefined()
    expect(renderWrapperType(tuple, none)).toBeUndefined()
    const option64 = ((): TsirType => { let t: TsirType = NUM; for (let i = 0; i < 64; i++) t = { k: "option", some: t, none: "undef" }; return t })()
    expect(renderWrapperType(option64, none)).toMatch(/^\(/)

    // An alias costs no depth: 64 levels of arrays, each behind its own alias chain, still render.
    const decls: TsirTypeDecl[] = [...aliasChain("Leaf", 40, NUM)]
    let level: TsirType = head("Leaf", 40)
    for (let i = 1; i <= 64; i++) {
      decls.push({ k: "alias", id: typeId(`Level${i}`), name: `Level${i}`, target: { k: "array", elem: level, readonly: false } })
      decls.push(...aliasChain(`Hop${i}_`, 3, ref(`Level${i}`)))
      level = head(`Hop${i}_`, 3)
    }
    expect(renderWrapperType(level, moduleOf(decls))).toBe(nestedText(64, "number"))
    // ... and 65 structural levels behind aliases are still beyond the bound.
    decls.push({ k: "alias", id: typeId("Level65"), name: "Level65", target: { k: "array", elem: level, readonly: false } })
    expect(renderWrapperType(ref("Level65"), moduleOf(decls))).toBeUndefined()

    // Recursion terminates, quickly: the structure of a recursive alias never bottoms out, and
    // an alias-only cycle is the lens's `alias-cycle`.
    const started = Date.now()
    const cyclic = moduleOf([
      { k: "alias", id: typeId("L"), name: "L", target: { k: "array", elem: ref("L"), readonly: false } },
      { k: "alias", id: typeId("P"), name: "P", target: ref("Q") },
      { k: "alias", id: typeId("Q"), name: "Q", target: ref("P") },
      { k: "alias", id: typeId("Self"), name: "Self", target: ref("Self") },
      { k: "alias", id: typeId("M"), name: "M", target: { k: "array", elem: ref("N"), readonly: false } },
      { k: "alias", id: typeId("N"), name: "N", target: { k: "tuple", elems: [ref("M"), NUM], readonly: false } },
      ...aliasChain("Ring", 40, ref("Ring40")),
    ])
    for (const name of ["L", "P", "Q", "Self", "M", "N", "Ring40", "Ring1"]) expect(renderWrapperType(ref(name), cyclic), name).toBeUndefined()
    expect(renderWrapperType({ k: "array", elem: ref("L"), readonly: false }, cyclic)).toBeUndefined()
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it("spec wrapper: a chain ending at a record, union, enum or unknown id stays unknown", () => {
    const base: TsirTypeDecl[] = [recordDecl("Rec"), recordDecl("Variant"), unionDecl("Uni", "Variant"), enumDecl("En")]
    for (const [name, end] of [["Rec", ref("Rec")], ["Uni", ref("Uni")], ["En", ref("En")], ["Missing", ref("Missing")]] as const) {
      for (const length of CHAIN_LENGTHS) {
        const module = moduleOf([...base, ...aliasChain("C", length, end)])
        expect(renderWrapperType(head("C", length), module), `${length} aliases of ${name}`).toBeUndefined()
        // The fallback propagates through every structural constructor.
        expect(renderWrapperType({ k: "array", elem: head("C", length), readonly: false }, module)).toBeUndefined()
        expect(renderWrapperType({ k: "option", some: head("C", length), none: "null" }, module)).toBeUndefined()
        expect(renderWrapperType({ k: "tuple", elems: [NUM, head("C", length)], readonly: false }, module)).toBeUndefined()
      }
      // The declaration itself, with no alias in between.
      expect(renderWrapperType(ref(name), moduleOf(base)), name).toBeUndefined()
    }
    // A structural type next to the declarations is unaffected.
    expect(renderWrapperType(NUM, moduleOf(base))).toBe("number")
    // The type table is an optional argument: the same answer with a prebuilt one.
    const module = moduleOf([...base, ...aliasChain("C", 9, NUM)])
    expect(renderWrapperType(head("C", 9), module, typeTable(module.types))).toBe("number")
  })
})

// ---------------------------------------------------------------------------------------------
// R1: declaredHolder and primitiveDeclaration over a real lowering context.
// ---------------------------------------------------------------------------------------------

interface Lowering {
  readonly ctx: LowerContext
  readonly decls: Map<string, TsirTypeDecl>
  readonly keyNode: Node | undefined
}

/** A lowering context over the project at `tsconfig` (repo-relative, or absolute for a temporary project). The
 * context's declaration table is the live map of the type mapper: alias chains are added to it, as the mapper
 * never records one itself. `keyText`, when given, finds the string literal of that text in the first source file. */
async function withLowering<A>(tsconfig: string, root: string, keyText: string | undefined, use: (lowering: Lowering) => A): Promise<A> {
  const registry = await libraryRegistry
  return withProject({ repoRoot: root, tsconfig }, ({ adapter, program, sourceFiles }) => {
    const sourceFile = sourceFiles.find((file) => !file.fileName.includes("/node_modules/")) ?? sourceFiles[0]
    if (sourceFile === undefined) throw new Error(`no source file in ${tsconfig}`)
    const types = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: root })
    collectTypeDecls(types, sourceFiles)
    const ctx = makeLowerContext({ adapter, program, sf: sourceFile, sourceFiles, repoRoot: root, declIds: new Set(), diagnostics: [], assumptions: [], registry, types })
    let keyNode: Node | undefined
    if (keyText !== undefined) {
      sourceFile.forEachChild(function visit(node: Node) {
        if (keyNode !== undefined) return
        if (node.kind === SyntaxKind.StringLiteral && (node as unknown as { text?: string }).text === keyText) keyNode = node
        else node.forEachChild(visit)
      })
    }
    // `declarations` is typed read-only; the map behind it is the mapper's live table.
    return use({ ctx, decls: declarations(types) as Map<string, TsirTypeDecl>, keyNode })
  })
}

const ELEMENT_SOURCE = [
  "export interface Point { readonly x: number }",
  "export enum Mode { A = \"a\", B = \"b\" }",
  "export const undeclared = \"zz\"",
  "",
].join("\n")

const objOf = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:o", type, span: { file: "index.ts", start: 0, end: 1, line: 1, column: 1 } })

const declByName = (decls: ReadonlyMap<string, TsirTypeDecl>, name: string): TsirTypeDecl => {
  const found = [...decls.values()].find((d) => d.name === name)
  if (found === undefined) throw new Error(`declaration ${name} not collected`)
  return found
}

const messageOf = (result: string | Diagnostic | undefined): string | undefined => (typeof result === "object" ? result.message : result)

describe("front lowering reads the declaration lens (T-SRC-05)", () => {
  it("front lowering: declaredHolder follows alias chains of any length", async () => {
    const dir = project(ELEMENT_SOURCE)
    await withLowering(join(dir, "tsconfig.json"), dir, "zz", ({ ctx, decls, keyNode }) => {
      const key = keyNode
      if (key === undefined) throw new Error("key node not found")
      const point = declByName(decls, "Point")
      const mode = declByName(decls, "Mode")
      expect(point.k).toBe("record")
      expect(mode.k).toBe("enum")
      const refusal = (type: TsirType): string | Diagnostic | undefined => recordElementKey(ctx, key, objOf(type), key)

      const direct = refusal({ k: "ref", decl: point.id })
      expect(direct).toMatchObject({ code: "TSL-E214" })
      expect(messageOf(direct)).toContain('which the record Point does not declare')
      const directEnum = refusal({ k: "ref", decl: mode.id })
      expect(messageOf(directEnum)).toContain("string-enum")

      for (const length of [1, 9, 40]) {
        // A record behind a chain: the holder is the record, and the key is refused with the record's own text.
        for (const decl of aliasChain(`PointChain${length}_`, length, { k: "ref", decl: point.id })) decls.set(decl.id, decl)
        const through = { k: "ref", decl: typeId(`PointChain${length}_${length}`) } as const
        expect(declaredHolder(ctx, through), `${length} aliases of a record`).toBe(point)
        expect(refusal(through)).toMatchObject({ code: "TSL-E214" })
        expect(messageOf(refusal(through))).toBe(messageOf(direct))
        // ... also under an option, as the call site peels it.
        expect(messageOf(recordElementKey(ctx, key, objOf({ k: "option", some: through, none: "undef" }), key))).toBe(messageOf(direct))
        // An enum behind a chain.
        for (const decl of aliasChain(`ModeChain${length}_`, length, { k: "ref", decl: mode.id })) decls.set(decl.id, decl)
        const modeThrough = { k: "ref", decl: typeId(`ModeChain${length}_${length}`) } as const
        expect(declaredHolder(ctx, modeThrough), `${length} aliases of an enum`).toBe(mode)
        expect(messageOf(refusal(modeThrough))).toBe(messageOf(directEnum))
        // A chain that ends at a structural type, an unknown id or itself gives no holder, so no refusal.
        for (const [what, end] of [["number[]", { k: "array", elem: NUM, readonly: false }], ["number", NUM], ["an unknown id", ref("NoSuchType")]] as const) {
          const prefix = `End${what.length}x${length}_`
          for (const decl of aliasChain(prefix, length, end)) decls.set(decl.id, decl)
          const type = { k: "ref", decl: typeId(`${prefix}${length}`) } as const
          expect(declaredHolder(ctx, type), `${length} aliases of ${what}`).toBeUndefined()
          expect(refusal(type), `${length} aliases of ${what}`).toBeUndefined()
        }
        const cycle = `Cycle${length}_`
        for (const decl of aliasChain(cycle, length, ref(`${cycle}${length}`))) decls.set(decl.id, decl)
        expect(declaredHolder(ctx, ref(`${cycle}${length}`)), `a cycle of ${length} aliases`).toBeUndefined()
        expect(refusal(ref(`${cycle}${length}`))).toBeUndefined()
      }
      // No alias at all: a structural type and an unknown id.
      expect(declaredHolder(ctx, NUM)).toBeUndefined()
      expect(declaredHolder(ctx, { k: "array", elem: ref("Point"), readonly: false })).toBeUndefined()
      expect(declaredHolder(ctx, ref("Nothing"))).toBeUndefined()
    })
  }, 60_000)

  it("front lowering: primitiveDeclaration follows alias chains of any length", async () => {
    const dir = project(ELEMENT_SOURCE)
    await withLowering(join(dir, "tsconfig.json"), dir, undefined, ({ ctx, decls }) => {
      const point = declByName(decls, "Point")
      const mode = declByName(decls, "Mode")
      const identity = (l: TsirType, r: TsirType) => checkIdentityEquality(l, r, { isEnumDecl: (id) => primitiveDeclaration(ctx, id) })
      for (const length of [1, 9, 40]) {
        const verdicts: ReadonlyArray<readonly [string, TsirType, boolean]> = (() => {
          const rows: Array<readonly [string, TsirType, boolean]> = []
          const add = (name: string, end: TsirType, ok: boolean, wrap?: (type: TsirType) => TsirType): void => {
            const prefix = `P${rows.length}_${length}_`
            for (const decl of aliasChain(prefix, length, end)) decls.set(decl.id, decl)
            const type: TsirType = { k: "ref", decl: typeId(`${prefix}${length}`) }
            rows.push([name, wrap === undefined ? type : wrap(type), ok])
          }
          add("string", STR, true)
          add("number", NUM, true)
          add("an enum", { k: "ref", decl: mode.id }, true)
          add("an option of an alias of an enum", { k: "option", some: { k: "ref", decl: mode.id }, none: "undef" }, true)
          add("an option of a string", OPTION_STR, true)
          add("a record", { k: "ref", decl: point.id }, false)
          add("number[]", { k: "array", elem: NUM, readonly: false }, false)
          add("an option of number[]", { k: "option", some: { k: "array", elem: NUM, readonly: false }, none: "undef" }, false)
          add("an unknown id", ref("NoSuchType"), false)
          // A chain whose option wraps another chain (`Mode | undefined` through aliases at both levels).
          for (const decl of aliasChain(`Inner${length}_`, length, { k: "ref", decl: mode.id })) decls.set(decl.id, decl)
          add("an option of a chain of an enum", { k: "option", some: { k: "ref", decl: typeId(`Inner${length}_${length}`) }, none: "null" }, true)
          const cycle = `Cyc${length}_`
          for (const decl of aliasChain(cycle, length, ref(`${cycle}${length}`))) decls.set(decl.id, decl)
          rows.push(["an alias cycle", ref(`${cycle}${length}`), false])
          return rows
        })()
        for (const [name, type, ok] of verdicts) {
          // `a === b` over the two operands: what `lowerBinary` asks of `checkIdentityEquality`.
          const verdict = identity(type, type)
          expect(verdict.ok, `${length} aliases of ${name}`).toBe(ok)
          if (!verdict.ok) expect(verdict.code).toBe("TSL-E303")
          if (type.k === "ref") expect(primitiveDeclaration(ctx, type.decl), `${length} aliases of ${name}`).toBe(ok)
        }
      }
      // The declarations themselves, and the ids that name nothing.
      expect(primitiveDeclaration(ctx, mode.id)).toBe(true)
      expect(primitiveDeclaration(ctx, point.id)).toBe(false)
      expect(primitiveDeclaration(ctx, typeId("NoSuchType"))).toBe(false)
    })
  }, 60_000)

  it("lens parity: the front's alias reads agree with the lens", async () => {
    // Every fixture project of the front tests, each with alias chains of 1, 9 and 40 links, a chain ending at a
    // structural type, at an option of the declaration, and an alias cycle added over EVERY declaration it
    // collects. The oracle is the lens (and `isPrimitiveIdentityType`), computed here over the same table.
    const fixtures = readdirSync(join(repositoryRoot(), "packages/front/test/fixtures"))
      .filter((name) => readdirSync(join(repositoryRoot(), "packages/front/test/fixtures", name)).includes("tsconfig.json"))
      .map((name) => `packages/front/test/fixtures/${name}/tsconfig.json`)
      .sort()
    expect(fixtures.length).toBeGreaterThan(40)
    let compared = 0
    const kinds = new Set<string>()
    const failures: string[] = []
    for (const tsconfig of fixtures) {
      try {
        await withLowering(tsconfig, repositoryRoot(), undefined, ({ ctx, decls }) => {
          const originals = [...decls.values()]
          for (const decl of originals) {
            if (decl.k === "alias") continue
            for (const length of [1, 9, 40]) {
              const prefix = `Par${compared}_${length}_`
              for (const alias of aliasChain(prefix, length, { k: "ref", decl: decl.id })) decls.set(alias.id, alias)
            }
            const option = `ParOpt${compared}_`
            for (const alias of aliasChain(option, 9, { k: "option", some: { k: "ref", decl: decl.id }, none: "undef" })) decls.set(alias.id, alias)
            const structural = `ParArr${compared}_`
            for (const alias of aliasChain(structural, 9, { k: "array", elem: { k: "ref", decl: decl.id }, readonly: false })) decls.set(alias.id, alias)
            const cycle = `ParCyc${compared}_`
            for (const alias of aliasChain(cycle, 3, ref(`${cycle}3`))) decls.set(alias.id, alias)
            compared++
          }
          const table = new Map(decls)
          const oraclePrimitive = (id: string): boolean => {
            const resolved = resolveDecl({ k: "ref", decl: id as TypeId }, table)
            if (resolved !== undefined) return resolved.k === "enum"
            const type = unaliased({ k: "ref", decl: id as TypeId }, table)
            return type.k !== "ref" && isPrimitiveIdentityType(type, { isEnumDecl: oraclePrimitive })
          }
          for (const decl of table.values()) {
            kinds.add(decl.k)
            const type: TsirType = { k: "ref", decl: decl.id }
            const holder = declaredHolder(ctx, type)
            const oracle = resolveDecl(type, table)
            if (holder !== oracle) failures.push(`${tsconfig} ${decl.id}: holder ${holder?.id} vs lens ${oracle?.id}`)
            if (primitiveDeclaration(ctx, decl.id) !== oraclePrimitive(decl.id)) failures.push(`${tsconfig} ${decl.id}: primitive verdict differs from the lens`)
          }
        })
      } catch (error) {
        failures.push(`${tsconfig}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    expect(failures).toEqual([])
    expect(compared).toBeGreaterThan(100)
    expect([...kinds].sort()).toEqual(["alias", "enum", "record", "union"])
    // The lens predicate used above is the one the front shares: a smoke check that it is the real function.
    expect(isPrimitiveType({ k: "str" })).toBe(true)
  }, 300_000)
})
