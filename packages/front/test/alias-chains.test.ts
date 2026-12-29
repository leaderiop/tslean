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
import { WRAPPER_TYPE_MAX_CHARS, WRAPPER_TYPE_MAX_NESTING, WRAPPER_TYPE_MAX_NODES, attachSpecAnnotations, renderWrapperType, wrapperDeclarations } from "../src/specs.ts"
import { declaredHolder, primitiveDeclaration, recordElementKey } from "../src/lower/expr.ts"
import { type LowerContext } from "../src/lower/context.ts"
import { makeLowerContext } from "../src/lower/lowerers.ts"
import { checkIdentityEquality, isPrimitiveIdentityType } from "../src/ownership/identity.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { withProject } from "../src/project.ts"
import { collectTypeDecls, createTypeMapContext, declarations } from "../src/types.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { annotationsIn } from "./support/annotations-in.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const CHAIN_LENGTHS = [1, 8, 9, 16, 40] as const

/** The CPU time this thread has used, in milliseconds: a bound on work that a loaded machine (the suite shares
 * its cores with other agents' checks) does not stretch the way a wall clock is. Falls back to the wall clock
 * where `process.threadCpuUsage` is missing. */
function cpuMillis(): number {
  const read = (process as unknown as { readonly threadCpuUsage?: () => { readonly user: number; readonly system: number } }).threadCpuUsage
  const usage = typeof read === "function" ? read() : undefined
  return usage === undefined ? Date.now() : (usage.user + usage.system) / 1000
}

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

const TSCONFIG = programConfig({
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
    const attached = await attachSpecAnnotations({ ...extracted, program: rewritten }, await annotationsIn(dir, rewritten), tsconfig, dir, await libraryRegistry)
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

  it("spec wrapper: branching recursion and shared doubling DAGs are bounded in work", () => {
    expect(WRAPPER_TYPE_MAX_NODES).toBe(10_000)
    const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
    const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: typeId(name), name, target })
    // A doubling DAG: D0 = number, Dk = [Dk-1, Dk-1]. Dk visits 2^(k+1) - 1 types and expands to 2^k leaves.
    const doubling = (levels: number): TsirTypeDecl[] => {
      const decls = [alias("D0", NUM)]
      for (let i = 1; i <= levels; i++) decls.push(alias(`D${i}`, tuple(ref(`D${i - 1}`), ref(`D${i - 1}`))))
      return decls
    }
    // Interleaved: every level holds an array, an option and a bare reference to the level below.
    const interleaved = (levels: number): TsirTypeDecl[] => {
      const decls = [alias("I0", NUM)]
      for (let i = 1; i <= levels; i++) {
        const below = ref(`I${i - 1}`)
        decls.push(alias(`I${i}`, tuple({ k: "array", elem: below, readonly: false }, { k: "option", some: below, none: "null" }, below)))
      }
      return decls
    }
    // Arrays only: Jk = [Jk-1[], Jk-1[]].
    const arrayDoubling = (levels: number): TsirTypeDecl[] => {
      const decls = [alias("J0", NUM)]
      for (let i = 1; i <= levels; i++) decls.push(alias(`J${i}`, tuple({ k: "array", elem: ref(`J${i - 1}`), readonly: false }, { k: "array", elem: ref(`J${i - 1}`), readonly: false })))
      return decls
    }
    const cases: ReadonlyArray<readonly [string, readonly TsirTypeDecl[], string]> = [
      ["T = [T, T]", [alias("T", tuple(ref("T"), ref("T")))], "T"],
      ["T = [T, T, T]", [alias("T", tuple(ref("T"), ref("T"), ref("T")))], "T"],
      ["A = [B, B], B = [A, A]", [alias("A", tuple(ref("B"), ref("B"))), alias("B", tuple(ref("A"), ref("A")))], "A"],
      ["T = [number, T, T]", [alias("T", tuple(NUM, ref("T"), ref("T")))], "T"],
      ["T = [T, T] | undefined", [alias("T", { k: "option", some: tuple(ref("T"), ref("T")), none: "undef" })], "T"],
      ["T = (T, T) behind a 40-alias chain", [alias("T", tuple(ref("S40"), ref("S40"))), ...aliasChain("S", 40, ref("T"))], "T"],
      ["a doubling DAG of 20 declarations", doubling(20), "D20"],
      ["a doubling DAG of 40 declarations", doubling(40), "D40"],
      ["a doubling DAG of 40 declarations behind a 40-alias chain", [...doubling(40), ...aliasChain("H", 40, ref("D40"))], "H40"],
      ["an interleaved array/option/tuple doubling DAG of 40 declarations", interleaved(40), "I40"],
      ["an array-only doubling DAG of 40 declarations", arrayDoubling(40), "J40"],
    ]
    for (const [name, decls, start] of cases) {
      const module = moduleOf(decls)
      const began = Date.now()
      expect(renderWrapperType(ref(start), module), name).toBeUndefined()
      expect(renderWrapperType({ k: "array", elem: ref(start), readonly: false }, module), `array of ${name}`).toBeUndefined()
      expect(Date.now() - began, name).toBeLessThan(1000)
    }
    // The budget is per call and pinned from both sides. A reference and the type it resolves to are one visit
    // each, so Dk costs 2^(k+2) - 2 visits: D10 (4 094) and D11 (8 190) render in full, D12 (16 382) exceeds
    // the budget, and the call after an over-budget call starts afresh.
    const dag = moduleOf(doubling(13))
    const ten = renderWrapperType(ref("D10"), dag)
    expect(ten).toBeDefined()
    expect(ten?.split("number").length).toBe(1025)
    expect(renderWrapperType(ref("D11"), dag)).toBeDefined()
    expect(renderWrapperType(ref("D12"), dag)).toBeUndefined()
    expect(renderWrapperType(ref("D13"), dag)).toBeUndefined()
    expect(renderWrapperType(ref("D10"), dag)).toBe(ten)
  })

  it("spec wrapper: the work budget is exact, shared by every descent, and counts the lens's alias hops", () => {
    const none = moduleOf([])
    const tupleOf = (width: number, elem: TsirType = NUM): TsirType => ({ k: "tuple", elems: Array.from({ length: width }, () => elem), readonly: false })
    const arrayOf = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
    const optionOf = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
    // One unit per type visited: a tuple costs 1 + its width. 9 999 numbers fit the budget exactly, 10 000 do not.
    const fits = renderWrapperType(tupleOf(WRAPPER_TYPE_MAX_NODES - 1), none)
    expect(fits).toBeDefined()
    expect(fits?.length).toBe(2 + 6 * (WRAPPER_TYPE_MAX_NODES - 1) + 2 * (WRAPPER_TYPE_MAX_NODES - 2))
    expect(renderWrapperType(tupleOf(WRAPPER_TYPE_MAX_NODES), none)).toBeUndefined()
    expect(renderWrapperType(tupleOf(WRAPPER_TYPE_MAX_NODES + 1), none)).toBeUndefined()
    // The budget is shared by the enclosing array, option and tuple: one level more takes the same tuple over.
    expect(renderWrapperType(arrayOf(tupleOf(WRAPPER_TYPE_MAX_NODES - 2)), none)).toBeDefined()
    expect(renderWrapperType(arrayOf(tupleOf(WRAPPER_TYPE_MAX_NODES - 1)), none)).toBeUndefined()
    expect(renderWrapperType(optionOf(tupleOf(WRAPPER_TYPE_MAX_NODES - 2)), none)).toBeDefined()
    expect(renderWrapperType(optionOf(tupleOf(WRAPPER_TYPE_MAX_NODES - 1)), none)).toBeUndefined()
    expect(renderWrapperType({ k: "tuple", elems: [tupleOf(WRAPPER_TYPE_MAX_NODES - 2)], readonly: false }, none)).toBeDefined()
    expect(renderWrapperType({ k: "tuple", elems: [tupleOf(WRAPPER_TYPE_MAX_NODES - 1)], readonly: false }, none)).toBeUndefined()
    expect(renderWrapperType({ k: "tuple", elems: [NUM, tupleOf(WRAPPER_TYPE_MAX_NODES - 2)], readonly: false }, none)).toBeUndefined()
    // The lens's hops are charged to the same budget: a tuple (1) over a chain of N aliases (N lookups) ending
    // at a number (1) costs N + 2.
    const chain = (length: number): TsirModule => moduleOf(aliasChain("C", length, NUM))
    expect(renderWrapperType(tupleOf(1, head("C", WRAPPER_TYPE_MAX_NODES - 2)), chain(WRAPPER_TYPE_MAX_NODES - 2))).toBe("[number]")
    expect(renderWrapperType(tupleOf(1, head("C", WRAPPER_TYPE_MAX_NODES - 1)), chain(WRAPPER_TYPE_MAX_NODES - 1))).toBeUndefined()
    // Two references to a chain pay for it twice (a chain of 4 000 aliases three times fits, five times does not).
    expect(renderWrapperType(tupleOf(2, head("C", 4_000)), chain(4_000))).toBe("[number, number]")
    expect(renderWrapperType(tupleOf(3, head("C", 4_000)), chain(4_000))).toBeUndefined()
  })

  it("spec wrapper: the lens's alias hops are bounded, however many references reach a long chain", () => {
    const tuple = (elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: false })
    const timed = (name: string, type: TsirType, module: TsirModule): string | undefined => {
      const began = cpuMillis()
      const text = renderWrapperType(type, module)
      expect(cpuMillis() - began, name).toBeLessThan(1000)
      return text
    }
    // 10 000 references to the head of a 10 000-alias chain (a stall of tens of seconds without the charge).
    const long = moduleOf(aliasChain("C", 10_000, NUM))
    expect(timed("10 000 refs to a 10 000 chain", tuple(Array.from({ length: 10_000 }, () => head("C", 10_000))), long)).toBeUndefined()
    // ... the same under an array, an option and a single reference.
    expect(timed("array of a 10 000 chain", { k: "array", elem: head("C", 10_000), readonly: false }, long)).toBeUndefined()
    expect(timed("10 000 chain", head("C", 10_000), long)).toBeUndefined()
    // 10 000 DISTINCT heads of one 10 000-chain: the sum of their lengths is about 5 x 10^7 lookups.
    expect(timed("10 000 distinct heads", tuple(Array.from({ length: 10_000 }, (_, i) => head("C", i + 1))), long)).toBeUndefined()
    expect(timed("array of 10 000 distinct heads, deepest first", tuple(Array.from({ length: 10_000 }, (_, i) => head("C", 10_000 - i))), long)).toBeUndefined()
    // 1 000-chain variants: a tuple of 10 000 references, then 10 000 distinct heads of the chain.
    const medium = moduleOf(aliasChain("M", 1_000, NUM))
    expect(timed("10 000 refs to a 1 000 chain", tuple(Array.from({ length: 10_000 }, () => head("M", 1_000))), medium)).toBeUndefined()
    expect(timed("1 000 distinct heads of a 1 000 chain", tuple(Array.from({ length: 1_000 }, (_, i) => head("M", i + 1))), medium)).toBeUndefined()
    expect(timed("5 refs to a 1 000 chain", tuple(Array.from({ length: 5 }, () => head("M", 1_000))), medium)).toBe("[number, number, number, number, number]")
    // A chain nearly as long as the budget still renders (the lookups are the only cost), alone.
    expect(timed("a 9 000 chain", head("M", 1_000), medium)).toBe("number")
    expect(timed("a 9 000 chain", head("C", 9_000), long)).toBe("number")
    // The same chain walked by an alias cycle of 10 000, and a tuple of references to it.
    const ring = moduleOf(aliasChain("R", 10_000, ref("R10000")))
    expect(timed("a 10 000 alias cycle", head("R", 10_000), ring)).toBeUndefined()
    expect(timed("10 000 refs to a 10 000 alias cycle", tuple(Array.from({ length: 10_000 }, () => head("R", 10_000))), ring)).toBeUndefined()
  })

  it("spec wrapper: the rendered text is bounded in size", () => {
    expect(WRAPPER_TYPE_MAX_CHARS).toBe(1_048_576)
    const none = moduleOf([])
    const literal = (length: number): TsirType => ({ k: "lit", value: "x".repeat(length) })
    // Pinned from both sides: a literal of MAX - 2 characters is MAX with its quotes, and fits.
    expect(renderWrapperType(literal(WRAPPER_TYPE_MAX_CHARS - 2), none)?.length).toBe(WRAPPER_TYPE_MAX_CHARS)
    expect(renderWrapperType(literal(WRAPPER_TYPE_MAX_CHARS - 1), none)).toBeUndefined()
    expect(renderWrapperType(literal(5 * WRAPPER_TYPE_MAX_CHARS), none)).toBeUndefined()
    // A shared doubling DAG over a large literal: a few visits, a string that would not fit in memory.
    // D0 = a 128 KiB literal, Dk = [Dk-1, Dk-1]: D1 fits, D2 is over, and so is everything above,
    // without a throw (`RangeError: Invalid string length`) and without the seconds it took to get there.
    const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: typeId(name), name, target })
    const decls: TsirTypeDecl[] = [alias("D0", literal(WRAPPER_TYPE_MAX_CHARS / 8))]
    for (let i = 1; i <= 12; i++) decls.push(alias(`D${i}`, { k: "tuple", elems: [ref(`D${i - 1}`), ref(`D${i - 1}`)], readonly: false }))
    const module = moduleOf(decls)
    const began = cpuMillis()
    expect(renderWrapperType(ref("D0"), module)).toBeDefined()
    expect(renderWrapperType(ref("D1"), module)).toBeDefined()
    for (let i = 2; i <= 12; i++) expect(renderWrapperType(ref(`D${i}`), module), `D${i}`).toBeUndefined()
    // A megabyte literal at the bottom of 40 levels, with arrays and options between.
    const big: TsirTypeDecl[] = [alias("E0", literal(WRAPPER_TYPE_MAX_CHARS - 2))]
    for (let i = 1; i <= 40; i++) {
      const below = ref(`E${i - 1}`)
      big.push(alias(`E${i}`, { k: "tuple", elems: [{ k: "array", elem: below, readonly: false }, { k: "option", some: below, none: "undef" }], readonly: false }))
    }
    expect(renderWrapperType(ref("E40"), moduleOf(big))).toBeUndefined()
    expect(cpuMillis() - began).toBeLessThan(1000)
    // The text is bounded in total, not per piece: small pieces add up.
    const pieces = (count: number): TsirType => ({ k: "tuple", elems: Array.from({ length: count }, () => literal(1000)), readonly: false })
    expect(renderWrapperType(pieces(500), none)?.length).toBeGreaterThan(500_000)
    expect(renderWrapperType(pieces(1000), none)).toBeUndefined()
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
    // The declarations are an optional argument: the same answer with a prebuilt table.
    const module = moduleOf([...base, ...aliasChain("C", 9, NUM)])
    expect(renderWrapperType(head("C", 9), module, wrapperDeclarations(module))).toBe("number")
  })

  it("spec wrapper: every structural form renders its TypeScript text", () => {
    // Pinned against the text `main` produced before the lens (the wrapper source is TypeScript the
    // checker reads): the readonly prefixes, the three option tails and the leaves.
    const none = moduleOf([])
    const text = (type: TsirType): string | undefined => renderWrapperType(type, none)
    expect(text({ k: "tuple", elems: [NUM, STR], readonly: true })).toBe("readonly [number, string]")
    expect(text({ k: "tuple", elems: [NUM, STR], readonly: false })).toBe("[number, string]")
    expect(text({ k: "tuple", elems: [], readonly: true })).toBe("readonly []")
    expect(text({ k: "array", elem: NUM, readonly: true })).toBe("readonly (number)[]")
    expect(text({ k: "option", some: NUM, none: "undef" })).toBe("(number) | undefined")
    expect(text({ k: "option", some: NUM, none: "null" })).toBe("(number) | null")
    expect(text({ k: "option", some: NUM, none: "both" })).toBe("(number) | undefined | null")
    expect(text({ k: "option", some: { k: "option", some: STR, none: "null" }, none: "undef" })).toBe("((string) | null) | undefined")
    for (const [type, expected] of [
      [{ k: "bigint" }, "bigint"],
      [{ k: "bool" }, "boolean"],
      [{ k: "undef" }, "undefined"],
      [{ k: "null" }, "null"],
      [{ k: "void" }, "void"],
      [{ k: "lit", value: "a\"b" }, '"a\\"b"'],
      [{ k: "lit", value: 1.5 }, "1.5"],
      [{ k: "lit", value: true }, "true"],
    ] as const) expect(text(type as TsirType), expected).toBe(expected)
  })

  it("spec wrapper: the text cap is a total over every piece, arrays and options included", () => {
    // Each array or option level copies the text below it into a longer string: a literal of 20 000
    // characters under 64 levels is 65 pieces of about 20 000, which is over the cap although the final
    // text is under it. The cap bounds the copying, not just the result.
    const literal: TsirType = { k: "lit", value: "x".repeat(20_000) }
    const none = moduleOf([])
    const arrays = (levels: number): TsirType => nestedArray(levels, literal)
    const options = (levels: number): TsirType => {
      let type: TsirType = literal
      for (let i = 0; i < levels; i++) type = { k: "option", some: type, none: "undef" }
      return type
    }
    expect(renderWrapperType(arrays(20), none)).toBeDefined()
    expect(renderWrapperType(options(20), none)).toBeDefined()
    expect(renderWrapperType(arrays(WRAPPER_TYPE_MAX_NESTING), none)).toBeUndefined()
    expect(renderWrapperType(options(WRAPPER_TYPE_MAX_NESTING), none)).toBeUndefined()
  })

  it("spec wrapper: each module's aliases resolve through that module's own declarations", async () => {
    // Two annotated modules whose alias chains exist in one module only: a table shared between modules
    // (or built from the first one) leaves the second module's wrapper types `unknown`, and its specs fail.
    const dir = project(["//@ requires x > 0", "//@ ensures __result > 0", "export function fromIndex(x: number): number { return x }", ""].join("\n"))
    writeFileSync(join(dir, "other.ts"), ["//@ requires x.length > 0", "//@ ensures __result.length > 0", "export function fromOther(x: number[]): number[] { return x }", ""].join("\n"))
    const tsconfig = join(dir, "tsconfig.json")
    const extracted = await extractProgram(tsconfig, { repoRoot: dir })
    expect(extracted.program.diagnostics.filter((d) => /^TSL-E26/.test(d.code))).toEqual([])
    const chains: Record<string, { readonly prefix: string; readonly target: TsirType }> = {
      fromIndex: { prefix: "IndexChain", target: NUM },
      fromOther: { prefix: "OtherChain", target: { k: "array", elem: NUM, readonly: false } },
    }
    const rewritten: TsirProgram = {
      ...extracted.program,
      modules: extracted.program.modules.map((module) => ({
        ...module,
        types: [...module.types, ...module.functions.flatMap((fn) => (chains[fn.name] === undefined ? [] : aliasChain(chains[fn.name]!.prefix, 9, chains[fn.name]!.target)))],
        functions: module.functions.map((fn): TsirFunction => {
          const chain = chains[fn.name]
          if (chain === undefined) return fn
          const type = head(chain.prefix, 9)
          return { ...fn, params: fn.params.map((p) => ({ ...p, type })), result: type, specs: null }
        }),
      })),
    }
    expect(rewritten.modules.filter((m) => m.functions.some((fn) => chains[fn.name] !== undefined))).toHaveLength(2)
    const attached = await attachSpecAnnotations({ ...extracted, program: rewritten }, await annotationsIn(dir, rewritten), tsconfig, dir, await libraryRegistry)
    expect(attached.program.diagnostics.filter((d) => /^TSL-E26/.test(d.code)).map((d) => `${d.code} ${d.message}`)).toEqual([])
    const functions = attached.program.modules.flatMap((m) => m.functions).filter((fn) => chains[fn.name] !== undefined)
    expect(functions.map((fn) => fn.name).sort()).toEqual(["fromIndex", "fromOther"])
    for (const fn of functions) {
      expect(fn.specs?.requires, `${fn.name} requires`).toHaveLength(1)
      expect(fn.specs?.ensures, `${fn.name} ensures`).toHaveLength(1)
    }
  }, 120_000)

  it("spec wrapper: nesting deeper than eight from TypeScript source keeps its spec types", async () => {
    // Reachable from source (an alias chain is not: the mapper keeps no alias declaration; it bounds nesting at 32 itself, TSL-E118). On `main` the
    // `depth > 8` cut-off rendered the wrapper parameter `unknown`, so `x.length` was TSL-E262 (TS18046).
    const arrays = (levels: number): string => `number${"[]".repeat(levels)}`
    let source = ""
    for (const levels of [9, 12, 20, 30]) {
      source += `type A${levels} = ${arrays(levels)}\n//@ requires x.length >= 0\n//@ ensures __result.length >= 0\nexport const a${levels} = (x: A${levels}): A${levels} => x\n`
    }
    // A ten-level doubling tuple alias chain: D0 = number, Dk = [Dk-1, Dk-1].
    source += "type D0 = number\n"
    for (let i = 1; i <= 10; i++) source += `type D${i} = [D${i - 1}, D${i - 1}]\n`
    source += "//@ requires x[0] !== undefined\n//@ ensures __result[1] !== undefined\nexport const d10 = (x: D10): D10 => x\n"
    // Nested options and a readonly nesting.
    source += "type O10 = (((((((((((number | undefined)[])[])[])[])[])[])[])[])[])[])\n//@ requires x.length >= 0\nexport const o10 = (x: O10): O10 => x\n"
    const dir = project(source)
    const extracted = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(extracted.program.diagnostics.map((d) => `${d.code} ${d.message}`)).toEqual([])
    const functions = extracted.program.modules.flatMap((m) => m.functions)
    expect(functions.map((fn) => fn.name).sort()).toEqual(["a12", "a20", "a30", "a9", "d10", "o10"])
    for (const fn of functions) expect(fn.specs?.requires, `${fn.name} requires`).toHaveLength(1)
    for (const name of ["a9", "a12", "a20", "a30", "d10"]) expect(functions.find((fn) => fn.name === name)?.specs?.ensures, `${name} ensures`).toHaveLength(1)
  }, 120_000)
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

  it("front lowering: primitiveDeclaration terminates on an option through an alias cycle", async () => {
    // The decoder accepts `X = option(X)` and an option ring, and the lens reports a cycle only when
    // aliases alias aliases. The old code carried a `seen` set; the guard is on-stack, not an alias walk.
    const dir = project(ELEMENT_SOURCE)
    await withLowering(join(dir, "tsconfig.json"), dir, undefined, ({ ctx, decls }) => {
      const mode = declByName(decls, "Mode")
      const option = (target: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some: target, none })
      const add = (name: string, target: TsirType): void => {
        decls.set(typeId(name), { k: "alias", id: typeId(name), name, target })
      }
      add("SelfOpt", option(ref("SelfOpt")))
      add("RingA", option(ref("RingB")))
      add("RingB", option(ref("RingA"), "null"))
      add("ModeOpt", option({ k: "ref", decl: mode.id }))
      add("MixedA", option(ref("MixedB")))
      add("MixedB", option(ref("MixedA")))
      for (const length of [1, 9, 40]) {
        for (let i = 1; i <= length; i++) add(`Ring${length}_${i}`, option(ref(`Ring${length}_${i % length + 1}`)))
        // An option chain that ends at an enum: no cycle, so the verdict is decided by the enum.
        add(`Exit${length}_0`, option({ k: "ref", decl: mode.id }))
        for (let i = 1; i <= length; i++) add(`Exit${length}_${i}`, option(ref(`Exit${length}_${i - 1}`)))
      }
      for (const name of ["SelfOpt", "RingA", "RingB", "MixedA", "MixedB", "Ring1_1", "Ring9_1", "Ring9_5", "Ring40_1", "Ring40_40"]) {
        expect(primitiveDeclaration(ctx, typeId(name)), name).toBe(false)
      }
      // A ring is not primitive, and an equality over it is refused like any non-primitive.
      const identity = (type: TsirType) => checkIdentityEquality(type, type, { isEnumDecl: (id) => primitiveDeclaration(ctx, id) })
      for (const name of ["SelfOpt", "RingA", "Ring40_1"]) {
        const verdict = identity(ref(name))
        expect(verdict.ok, name).toBe(false)
        if (!verdict.ok) expect(verdict.code).toBe("TSL-E303")
      }
      // The guard is per call and per path: a declaration met twice on different paths is still decided.
      expect(primitiveDeclaration(ctx, typeId("ModeOpt"))).toBe(true)
      for (const length of [1, 9, 40]) expect(primitiveDeclaration(ctx, typeId(`Exit${length}_${length}`)), `exit ${length}`).toBe(true)
      expect(primitiveDeclaration(ctx, typeId("RingA"))).toBe(false)
      // The holder of these is still the lens's answer: no declaration.
      for (const name of ["SelfOpt", "RingA", "Ring40_1"]) expect(declaredHolder(ctx, ref(name)), name).toBeUndefined()
    })
  }, 60_000)

  it("front lowering: primitiveDeclaration peels every option level of a payload", async () => {
    // An option may hold an option (hand-built or older TSIR): the reference at the bottom is still decided.
    const dir = project(ELEMENT_SOURCE)
    await withLowering(join(dir, "tsconfig.json"), dir, undefined, ({ ctx, decls }) => {
      const mode = declByName(decls, "Mode")
      const point = declByName(decls, "Point")
      const option = (target: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some: target, none })
      const add = (name: string, target: TsirType): void => {
        decls.set(typeId(name), { k: "alias", id: typeId(name), name, target })
      }
      add("ModeOpt", option({ k: "ref", decl: mode.id }))
      add("TwoLevels", option(option({ k: "ref", decl: mode.id }, "null")))
      add("ThreeThroughAlias", option(option(option(ref("ModeOpt"), "null"))))
      add("TwoOverRecord", option(option({ k: "ref", decl: point.id })))
      add("TwoOverNumber", option(option(NUM)))
      add("TwoOverArray", option(option({ k: "array", elem: NUM, readonly: false })))
      add("TwoRing", option(option(ref("TwoRing"))))
      for (const [name, expected] of [["TwoLevels", true], ["ThreeThroughAlias", true], ["TwoOverRecord", false], ["TwoOverNumber", true], ["TwoOverArray", false], ["TwoRing", false]] as const) {
        expect(primitiveDeclaration(ctx, typeId(name)), name).toBe(expected)
      }
    })
  }, 60_000)

  it("front lowering: primitiveDeclaration is total on option chains and rings of any size", async () => {
    // Each declaration of an option chain holds the next one: a recursion per declaration overflows the
    // stack at a few thousand, so the descent is iterative and the lens does every resolution.
    const dir = project(ELEMENT_SOURCE)
    await withLowering(join(dir, "tsconfig.json"), dir, undefined, ({ ctx, decls }) => {
      const mode = declByName(decls, "Mode")
      const option = (target: TsirType, none: "undef" | "null" = "undef"): TsirType => ({ k: "option", some: target, none })
      const add = (name: string, target: TsirType): void => {
        decls.set(typeId(name), { k: "alias", id: typeId(name), name, target })
      }
      for (const size of [5_000, 50_000, 200_000]) {
        // `Chain<size>_k = option(Chain<size>_k-1)`, `_0 = option(Mode)`; a ring closes `_1` back to `_size`; a
        // mixed chain alternates an option with a pure alias of the next declaration.
        add(`Chain${size}_0`, option({ k: "ref", decl: mode.id }))
        for (let i = 1; i <= size; i++) add(`Chain${size}_${i}`, option(ref(`Chain${size}_${i - 1}`), i % 2 === 0 ? "null" : "undef"))
        for (let i = 1; i <= size; i++) add(`Ring${size}_${i}`, option(ref(`Ring${size}_${i % size + 1}`)))
        add(`Mixed${size}_0`, { k: "ref", decl: mode.id })
        for (let i = 1; i <= size; i++) add(`Mixed${size}_${i}`, i % 2 === 0 ? ref(`Mixed${size}_${i - 1}`) : option(ref(`Mixed${size}_${i - 1}`)))
        for (const [name, expected] of [[`Chain${size}_${size}`, true], [`Chain${size}_0`, true], [`Ring${size}_1`, false], [`Ring${size}_${size}`, false], [`Mixed${size}_${size}`, true]] as const) {
          const began = cpuMillis()
          expect(primitiveDeclaration(ctx, typeId(name)), name).toBe(expected)
          expect(cpuMillis() - began, name).toBeLessThan(1000)
        }
        // The equality over a ring is refused, over a chain that ends at an enum it lowers.
        const identity = (name: string) => checkIdentityEquality(ref(name), ref(name), { isEnumDecl: (id) => primitiveDeclaration(ctx, id) })
        expect(identity(`Chain${size}_${size}`).ok).toBe(true)
        const refused = identity(`Ring${size}_1`)
        expect(refused.ok).toBe(false)
        if (!refused.ok) expect(refused.code).toBe("TSL-E303")
      }
    })
  }, 180_000)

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
            // A string enum, and a union of primitive members (compared by kind, then value: T-P6-08), none of them an
            // object (an array of strings, T-P6-22, a `Date`, T-P6-57, or a record, T-P6-108: compared by reference).
            if (resolved !== undefined) return resolved.k === "enum" || (resolved.k === "typeofUnion" && resolved.members.every((m) => (m.k === "ref" ? table.get(m.decl)?.k === "enum" : m.k !== "array" && m.k !== "opaque")))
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
    expect([...kinds].sort()).toEqual(["alias", "enum", "record", "typeofUnion", "union"])
    // The lens predicate used above is the one the front shares: a smoke check that it is the real function.
    expect(isPrimitiveType({ k: "str" })).toBe(true)
  }, 300_000)
})
