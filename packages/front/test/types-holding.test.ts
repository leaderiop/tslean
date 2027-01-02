import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractProgram } from "../src/index.ts"
import { typesHolding } from "../src/ownership/made-by-program.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-846: whether a value of a type can hold one that is asked for. Counted here in visits: a type that is mentioned twice at each of 30 levels has 2^30 paths, and a limit
 * of time says only that somebody waited. */

const NUM = { k: "num" } as TsirType
const SET = { k: "set", elem: NUM } as TsirType
const ref = (id: string): TsirType => ({ k: "ref", decl: id }) as TsirType
const record = (id: string, ...types: readonly TsirType[]): TsirTypeDecl => ({ k: "record", id, fields: types.map((type, index) => ({ name: `f${index}`, type })) }) as unknown as TsirTypeDecl
const alias = (id: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id, target }) as unknown as TsirTypeDecl
const unionOf = (id: string, ...members: readonly TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id, members }) as unknown as TsirTypeDecl
const tagged = (id: string, ...records: readonly string[]): TsirTypeDecl => ({ k: "union", id, tagField: "t", variants: records.map((name) => ({ record: name, tag: name })) }) as unknown as TsirTypeDecl

/** The question whether a type holds a `Set`, and how many types it looked at so far. */
function asked(decls: readonly TsirTypeDecl[], is = (part: TsirType): boolean => part.k === "set"): { readonly holds: (type: TsirType) => boolean; readonly visits: () => number } {
  let visits = 0
  const holds = typesHolding(new Map(decls.map((decl) => [decl.id as string, decl])), (part) => (visits++, is(part)))
  return { holds, visits: () => visits }
}

const LEVELS = 30

describe("a type that mentions the next one twice, 30 levels deep", () => {
  /** Types without a declaration: each level is one object. */
  const IN_PLACE: Readonly<Record<string, (next: TsirType) => TsirType>> = {
    tuple: (next) => ({ k: "tuple", elems: [next, next] }) as unknown as TsirType,
    function: (next) => ({ k: "fn", params: [next], result: next, throws: null }) as unknown as TsirType,
    "library type": (next) => ({ k: "lib", model: "Effect", args: [next, next] }) as unknown as TsirType,
    "tuple of a list and an option": (next) => ({ k: "tuple", elems: [{ k: "array", elem: next }, { k: "option", some: next }] }) as unknown as TsirType,
  }
  it.each(Object.keys(IN_PLACE).flatMap((form) => [[form, NUM, false] as const, [form, SET, true] as const]))("%s: each part is looked at once for a question, and nothing for a question that was answered", (form, leaf, expected) => {
    const types = [leaf]
    for (let level = 0; level < LEVELS; level++) types.push(IN_PLACE[form]!(types.at(-1)!))
    const { holds, visits } = asked([])
    expect(holds(types.at(-1)!)).toBe(expected)
    // At most four objects a level; the leaf below the last one is a number, which is looked at for each mention.
    expect(visits()).toBeLessThanOrEqual(4 * LEVELS + 2)
    expect(types.map(holds)).toEqual(types.map(() => expected))
    const all = visits()
    expect(all).toBeLessThanOrEqual((4 * LEVELS + 2) * (LEVELS + 1))
    expect(types.map(holds)).toEqual(types.map(() => expected))
    expect(visits()).toBe(all)
  })

  /** Declarations: `A0` names `A1` twice, and so on; a record of two fields, a union, an alias of a tuple, and the instances of a generic record. */
  const DECLARED: Readonly<Record<string, (id: string, next: string) => readonly TsirTypeDecl[]>> = {
    record: (id, next) => [record(id, ref(next), ref(next))],
    union: (id, next) => [unionOf(id, { k: "array", elem: ref(next) } as TsirType, { k: "tuple", elems: [ref(next), ref(next)] } as unknown as TsirType)],
    "union of records": (id, next) => [tagged(id, `${id}a`, `${id}b`), record(`${id}a`, ref(next)), record(`${id}b`, ref(next))],
    alias: (id, next) => [alias(id, { k: "tuple", elems: [ref(next), ref(next)] } as unknown as TsirType)],
    generic: (id, next) => [record(id, ref(`Box(${next})`), { k: "array", elem: ref(`Box(${next})`) } as TsirType), record(`Box(${next})`, ref(next), ref(next))],
  }
  it.each(Object.keys(DECLARED).flatMap((form) => [[form, NUM, false] as const, [form, SET, true] as const]))("%s: each declaration is read once for all questions", (form, leaf, expected) => {
    const decls = [...Array.from({ length: LEVELS }, (_, level) => DECLARED[form]!(`A${level}`, `A${level + 1}`)).flat(), record(`A${LEVELS}`, leaf)]
    const { holds, visits } = asked(decls)
    const all = decls.map(({ id }) => ref(id))
    expect(holds(all[0]!)).toBe(expected)
    const once = visits()
    expect(once).toBeLessThanOrEqual(5 * decls.length + 1)
    expect(all.map(holds)).toEqual(all.map(() => expected))
    // A question about a name looks at the name.
    expect(visits()).toBeLessThanOrEqual(once + all.length)
  })
})

it("a chain of 5,000 declarations that each ask costs a few looks for each", () => {
  const LONG = 5000
  const { holds, visits } = asked([...Array.from({ length: LONG }, (_, index) => record(`A${index}`, ref(`A${index + 1}`))), record(`A${LONG}`, SET)])
  for (let index = 0; index <= LONG; index++) expect(holds(ref(`A${index}`))).toBe(true)
  expect(visits()).toBeLessThanOrEqual(3 * LONG)
})

describe("a type that holds itself", () => {
  // `A` and `B` name each other, and only `B` leads to the `Set`. `Lone` holds itself and nothing else; `Above` names a type of the ring, and `Loop` is an alias of itself.
  const DECLS = [record("A", ref("B")), record("B", ref("A"), ref("C")), record("C", SET), record("Lone", { k: "option", some: ref("Lone") } as TsirType, NUM), record("Above", ref("A"), ref("Lone")), alias("Loop", ref("Loop"))]
  const ANSWERS: Readonly<Record<string, boolean>> = { A: true, B: true, C: true, Lone: false, Above: true, Loop: false }
  it.each(Object.keys(ANSWERS))("has the same answers whichever is asked first: %s", (first) => {
    const { holds } = asked(DECLS)
    expect(holds(ref(first))).toBe(ANSWERS[first])
    expect(Object.fromEntries(Object.keys(ANSWERS).map((id) => [id, holds(ref(id))]))).toEqual(ANSWERS)
  })
})

it("a type holds one when any declaration that it names does, wherever that one stands in it", () => {
  const { holds } = asked([record("With", SET), record("Without", NUM)])
  const tuple = (...ids: readonly string[]): TsirType => ({ k: "tuple", elems: ids.map(ref) }) as unknown as TsirType
  expect([tuple("With", "Without"), tuple("Without", "With"), tuple("Without", "Without")].map(holds)).toEqual([true, true, false])
})

it("a question about a name is asked of each name on the way, an alias and a type without a declaration included", () => {
  const { holds } = asked([record("A", ref("Name")), alias("Name", ref("Other")), record("Other", NUM), record("B", ref("Unknown"))], (part) => part.k === "ref" && ["Name", "Unknown"].includes(part.decl))
  expect(["A", "Name", "Other", "B", "Unknown"].map((id) => holds(ref(id)))).toEqual([true, true, false, true, true])
})

describe("in a program, 30 levels deep", () => {
  const directories: string[] = []
  afterAll(() => {
    for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
  })
  const extracted = async (level: (next: string) => string, leaf: string, functions: string) => {
    const repoRoot = mkdtempSync(join(tmpdir(), "tsl-types-holding-"))
    directories.push(repoRoot)
    const types = Array.from({ length: LEVELS }, (_, index) => `type T${index} = ${level(`T${index + 1}`)}`).join("\n")
    writeFileSync(join(repoRoot, "a.ts"), `${types}\ntype T${LEVELS} = ${leaf}\n${functions}`)
    writeFileSync(join(repoRoot, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, files: ["a.ts"] }))
    const { program, realmReliances } = await extractProgram("tsconfig.json", { repoRoot })
    return { types: program.modules[0]!.types, asks: realmReliances.filter(({ assumption }) => assumption === "a:realm.7").map(({ decl, note }) => `${decl}: ${/`[^`]*` asks a `[^`]*`/.exec(note)?.[0]}`) }
  }

  it("a `Date` below tuples is found by a built-in that may ask all that it is given", async () => {
    const functions = "export const f = (x: T0): string => [x].join()\nexport const g = (x: T0): string => { const y = [x, x]; return y.join() }\n"
    expect((await extracted((next) => `readonly [${next}, ${next}]`, "Date", functions)).asks).toEqual(["v:a.ts#f: `Array#join` asks a `Date`", "v:a.ts#g: `Array#join` asks a `Date`"])
    expect((await extracted((next) => `readonly [${next}, ${next}]`, "number", functions)).asks).toEqual([])
  })

  // So `kindsOf`, which goes from a union to its members, has one level to go.
  it("unions that name each other are one union for TypeScript", async () => {
    const { types, asks } = await extracted((next) => `${next} | ${next} | string`, "Date | number", "export const f = (x: T0): boolean => x instanceof Date\n")
    expect(asks).toEqual(["v:a.ts#f: `instanceof` asks a `Date`"])
    expect(types.map(({ k }) => k).filter((k) => k === "typeofUnion").length).toBeLessThanOrEqual(2)
  })
})
