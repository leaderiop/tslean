import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { claimsTag } from "../src/expr/type-relations.ts"
import { atHeldTypes, lackedField } from "../src/held-types.ts"
import type { DeclarationScope } from "../src/scope.ts"
import { translate } from "../src/translation.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-388: what a type predicate claims of a record is looked for once in each pair of records, however many paths lead to the pair.
 * The bound is on how often the fields of one record are read, never on the time. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const ref = (name: string): TsirType => ({ k: "ref", decl: `t:m#${name}` as never })
const optional = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })

/** `levels` pairs of pairs around `leaf`; the parts of one pair are read a bounded number of times. */
const pairsOf = (levels: number, leaf: TsirType): TsirType =>
  Array.from({ length: levels }).reduce<TsirType>((t) => {
    let reads = 0
    return { k: "tuple", readonly: true, get elems() { if (++reads > 100) throw new Error("one tuple was read more than 100 times"); return [t, t] } }
  }, leaf)

/** Declares records, and counts how often the fields of the one read most were read. */
function declarations(records: Readonly<Record<string, Readonly<Record<string, TsirType>>>>, more: readonly TsirTypeDecl[] = []) {
  const reads = new Map<string, number>()
  const types = Object.entries(records).map(([name, fields]) => {
    const list = Object.entries(fields).map(([field, type]) => ({ name: field, type, optional: false }))
    return {
      k: "record", id: `t:m#${name}`, name, exact: true,
      get fields() {
        const n = (reads.get(name) ?? 0) + 1
        if (n > 2000) throw new Error(`the fields of ${name} were read more than 2000 times`)
        reads.set(name, n)
        return list
      },
    } as unknown as TsirTypeDecl
  }).concat(more)
  const decls: ReadonlyMap<string, TsirTypeDecl> = new Map(types.map((d) => [String(d.id), d]))
  return { types, decls, ctx: { program: { facts: { types: decls } } } as unknown as DeclarationScope, most: () => Math.max(...reads.values()) }
}

type Fields = Record<string, TsirType>
/** For each letter a chain of `n` records, each of which mentions the next of its own twice, and `up`, when it is set, the first one too.
 * `ends` gives the fields of the last ones. */
const chains = (n: number, ends: Readonly<Record<string, Fields>>, up = false): Record<string, Fields> =>
  Object.fromEntries(Object.entries(ends).flatMap(([c, end]) => Array.from({ length: n + 1 }, (_, i): [string, Fields] => [`${c}${i}`, i === n ? end : { left: ref(`${c}${i + 1}`), right: optional(ref(`${c}${i + 1}`)), ...(up ? { up: optional(ref(`${c}0`)) } : {}) }])))

const SIDE = { k: "union", id: "t:m#Side", name: "Side", tagField: "side", variants: [{ tag: "a", record: "t:m#Va" }, { tag: "b", record: "t:m#Vb" }] } as unknown as TsirTypeDecl
const SIDES = { Va: { x: NUM }, Vb: { x: NUM } }

describe("a tag that only the claimed type says (claimsTag)", () => {
  const walk = (n: number, end: Fields, up = false) => {
    const all = declarations({ ...SIDES, ...chains(n, { a: { side: STR }, b: end }, up) }, [SIDE])
    return { claims: claimsTag(ref("a0"), ref("b0"), all.ctx), most: all.most() }
  }

  it.each([false, true])("no record is read more often in a chain twice as deep (recursive: %s)", (up) => {
    const [short, long] = [walk(8, { side: STR }, up), walk(16, { side: STR }, up)]
    expect([short.claims, long.claims]).toEqual([false, false])
    expect(long.most).toBeLessThanOrEqual(short.most + (up ? 100 : 0))
  })

  it.each([false, true])("one at the end of the chains is found (recursive: %s)", (up) => {
    expect(walk(16, { side: { k: "lit", value: "a" } }, up).claims).toBe(true)
  })

  it("a function takes its parameter at the type claimed: a pair compared one way round is compared the other way round too", () => {
    const fn = (param: TsirType): TsirType => ({ k: "fn", params: [param], result: NUM, throws: null }) as unknown as TsirType
    const { ctx } = declarations({ ...SIDES, P: { side: { k: "lit", value: "a" } }, Q: { side: STR }, A: { read: ref("P"), call: fn(ref("P")) }, B: { read: ref("Q"), call: fn(ref("Q")) } }, [SIDE])
    // `P` read as `Q` claims nothing, and the function that reads a `P` is given a `Q`.
    expect(claimsTag(ref("P"), ref("Q"), ctx)).toBe(false)
    expect(claimsTag(ref("A"), ref("B"), ctx)).toBe(true)
  })

  it("one record claimed of two others is compared with each of them", () => {
    const tag: TsirType = { k: "lit", value: "a" }
    const { ctx } = declarations({ ...SIDES, Says: { side: tag }, Not: { side: STR }, To: { side: tag }, A: { p: ref("Says"), q: ref("Not") }, B: { p: ref("To"), q: ref("To") } }, [SIDE])
    expect(claimsTag(ref("Says"), ref("To"), ctx)).toBe(false)
    expect(claimsTag(ref("A"), ref("B"), ctx)).toBe(true)
  })

  it("a pair of tuples is compared once, and one met again beside another one with that one (T-P6-382)", () => {
    const { ctx } = declarations({ ...SIDES, Not: { side: STR }, Nor: { side: STR }, To: { side: { k: "lit", value: "a" } } }, [SIDE])
    const claims = (held: TsirType, claimed: TsirType): boolean => claimsTag(held, claimed, ctx)
    expect(claims(pairsOf(20, ref("Not")), pairsOf(20, ref("Nor")))).toBe(false)
    expect(claims(pairsOf(20, ref("Not")), pairsOf(20, ref("To")))).toBe(true)
    const tuple = (...elems: readonly TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true })
    const [not, nor, to] = ["Not", "Nor", "To"].map((name) => tuple(ref(name), NUM)) as [TsirType, TsirType, TsirType]
    expect([claims(tuple(not, not), tuple(nor, nor)), claims(tuple(not, not), tuple(nor, to))]).toEqual([false, true])
  })
})

describe("a field that only the claimed type has (lackedField)", () => {
  const walk = (n: number, claimed: Fields, up = false) => {
    const all = declarations(chains(n, { c: claimed, h: { v: NUM }, t: { v: NUM, z: optional(NUM) } }, up))
    return { lacked: lackedField(ref("c0"), ref("h0"), ref("t0"), all.decls), most: all.most() }
  }

  it.each([false, true])("no record is read more often in a chain twice as deep (recursive: %s)", (up) => {
    const [short, long] = [walk(8, { v: NUM }, up), walk(16, { v: NUM }, up)]
    expect([short.lacked, long.lacked]).toEqual([undefined, undefined])
    expect(long.most).toBeLessThanOrEqual(short.most + (up ? 50 : 0))
  })

  it.each([false, true])("one at the end of the chains is found (recursive: %s)", (up) => {
    expect(walk(16, { v: NUM, z: NUM }, up).lacked).toEqual({ name: "z", record: ref("h16") })
  })

  it.each<[string, Record<string, Fields>, string]>([
    ["another record is claimed of it", { H: { next: optional(ref("H")) }, C: { next: optional(ref("D")) }, D: { next: optional(ref("D")), z: NUM }, T: { next: optional(ref("T")), z: optional(NUM) } }, "H"],
    ["it lands at another record", { H: { next: optional(ref("H")) }, C: { next: optional(ref("C")), z: NUM }, T: { next: optional(ref("U")) }, U: { z: optional(NUM) } }, "H"],
    ["another record is stored", { H: { next: optional(ref("I")), z: NUM }, I: { next: optional(ref("I")) }, C: { next: optional(ref("C")), z: NUM }, T: { next: optional(ref("T")), z: optional(NUM) } }, "I"],
  ])("a record met again inside itself is looked at again where %s", (_, records, lacking) => {
    const { decls } = declarations(records)
    expect(lackedField(ref("C"), ref("H"), ref("T"), decls)).toEqual({ name: "z", record: ref(lacking) })
  })

  it.each([[["p", "q"]], [["q", "p"]]])("a record and a union of kinds with it are each compared with a list (fields %j)", (order) => {
    const list: TsirType = { k: "array", elem: optional(NUM), readonly: true }
    const inOrder = (fields: Fields): Fields => Object.fromEntries(order.map((name) => [name, fields[name]!]))
    const { decls } = declarations({ R: { length: NUM }, D: { length: NUM, 0: NUM }, C: inOrder({ p: ref("D"), q: ref("D") }), H: inOrder({ p: ref("K"), q: ref("R") }), T: inOrder({ p: list, q: list }) }, [{ k: "typeofUnion", id: "t:m#K", name: "K", members: [{ k: "bool" }, ref("R")] } as never])
    expect(lackedField(ref("C"), ref("H"), ref("T"), decls)).toEqual({ name: "0", record: ref("R") })
  })
})

describe("the type a value is held at (atHeldTypes)", () => {
  const span = { file: "m", start: 0, end: 0, line: 1, col: 1 }
  /** `(x: stored) => x as claimed`: the type of the value it returns, and the declarations the module gains. */
  const held = (all: ReturnType<typeof declarations>, stored: TsirType, ...claims: readonly TsirType[]) => {
    const functions = claims.map((claimed, i) => ({ id: `v:m#f${i}`, name: `f${i}`, exported: true, typeParams: [], params: [{ id: "l:x", name: "x", type: stored }], result: claimed, throws: null, span, body: [{ k: "return", value: { k: "array", items: [{ k: "item", value: { k: "var", ref: "l:x", type: claimed, span } }], type: { k: "array", elem: claimed, readonly: true }, span }, span }] }))
    const module = { path: "m", types: all.types, functions, constants: [], externals: [], assumptions: [] } as unknown as TsirModule
    const out = atHeldTypes([module])
    const types = out.modules[0]!.functions.map((fn) => ((fn.body[0] as unknown as { value: { type: { elem: TsirType } } }).value.type.elem))
    return { types, added: [...out.added], decls: out.modules[0]!.types }
  }

  it.each([false, true])("a record is read once for each one that leads to it, not for each path (recursive: %s)", (up) => {
    const walk = (n: number) => {
      const all = declarations(chains(n, { c: { v: NUM, z: NUM }, h: { v: NUM } }, up))
      return { ...held(all, ref("h0"), ref("c0")), most: all.most() }
    }
    const [short, long] = [walk(8), walk(16)]
    expect([short.types, long.types]).toEqual([[ref("h0")], [ref("h0")]])
    // Each pair on the way asks once whether the two are one type (`sameType`).
    expect(long.most).toBeLessThanOrEqual(2 * short.most + (up ? 100 : 0))
  })

  it("records that a claim changes on the way are declared once each, whichever path leads to them", () => {
    // The end of the chain is claimed with another type of `w` and without `v`.
    const all = declarations(chains(12, { c: { w: STR, z: NUM }, h: { w: NUM } }))
    const out = held(all, ref("h0"), ref("c0"))
    expect(out.types).toEqual([ref("c0Held")])
    expect(out.added).toHaveLength(13)
  })

  it("a recursive record that a claim changes stays the one claimed, wherever the walk enters the cycle", () => {
    const all = declarations({ C: { d: optional(ref("D")), w: STR, z: NUM }, D: { c: optional(ref("C")) }, H: { i: optional(ref("I")), d: optional(ref("I")), w: NUM }, I: { c: optional(ref("H")) } })
    for (const [stored, claimed] of [["H", "C"], ["I", "D"]] as const) {
      const out = held(all, ref(stored), ref(claimed), ref(claimed))
      expect(out.types).toEqual([ref(claimed), ref(claimed)])
      expect(out.added).toEqual([])
    }
  })

  it("a change goes to every record of a cycle, against the order they are compared in", () => {
    const tuple = (...names: string[]) => ({ k: "tuple", elems: names.map(ref), readonly: true }) as unknown as TsirType
    // The first leads to the second, that to the third, and the third back to the first and to the second. Only the first one changes.
    const cycle = (c: string, own: Fields, lacked: Fields): Record<string, Fields> => ({ [`${c}0`]: { a: optional(ref(`${c}1`)), ...own }, [`${c}1`]: { a: optional(ref(`${c}2`)), ...lacked }, [`${c}2`]: { a: optional(ref(`${c}0`)), b: optional(ref(`${c}1`)), ...lacked } })
    const all = declarations({ ...cycle("c", { w: STR, z: NUM }, { z: NUM }), ...cycle("h", { w: NUM }, {}) })
    expect(held(all, tuple("h0", "h1", "h2"), tuple("c0", "c1", "c2")).types).toEqual([tuple("c0", "c1", "c2")])
  })

  it("a recursive record that only lacks a field is the one stored", () => {
    const all = declarations({ C: { d: optional(ref("D")), z: NUM }, D: { c: optional(ref("C")) }, H: { d: optional(ref("I")) }, I: { c: optional(ref("H")) } })
    expect(held(all, ref("H"), ref("C")).types).toEqual([ref("H")])
    expect(held(all, ref("I"), ref("D")).types).toEqual([ref("I")])
  })

  it("a field that is a union of kinds holds the one stored: a change of its record is no change of the record it is in", () => {
    const kinds = (name: string, record: string) => ({ k: "typeofUnion", id: `t:m#${name}`, name, members: [{ k: "bool" }, ref(record)] }) as unknown as TsirTypeDecl
    const all = declarations({ C: { d: ref("KD"), z: NUM }, D: { c: optional(ref("C")), w: STR, z: NUM }, H: { d: ref("KI") }, I: { c: optional(ref("H")), w: NUM } }, [kinds("KD", "D"), kinds("KI", "I")])
    expect(held(all, ref("H"), ref("C")).types).toEqual([ref("H")])
    expect(held(all, ref("I"), ref("D")).types).toEqual([ref("D")])
  })
})

describe("programs (T-P6-388)", () => {
  const dirs: string[] = []
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
  })
  const refusedOf = (mod: TsirModule): Record<string, string> => Object.fromEntries([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted").map(([id, d]) => [id.split("#")[1]!, `${(d as { code?: string }).code}: ${(d as { detail?: string }).detail}`]))

  it("a field claimed of a record inside a record of the same type is not dropped", { timeout: 900000 }, async () => {
    const root = mkdtempSync(join(tmpdir(), "claimed-once-"))
    dirs.push(root)
    mkdirSync(join(root, "src"))
    writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }))
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: ["src/input.ts"] }))
    writeFileSync(join(root, "src/input.ts"), `
export interface R { readonly next?: R; readonly v: number }
export interface C2 { readonly next?: R; readonly v: number; readonly z?: number }
export interface C1 { readonly next?: C2; readonly v: number }
export function isC1(r: R): r is C1 { return r.v > 0 }
export function deep(r: R): C1 | undefined { return isC1(r) ? r : undefined }
export function value(r: R): number { return r.v }
`)
    const node = (await import(pathToFileURL(join(root, "src/input.ts")).href)) as { deep: (r: unknown) => unknown }
    expect(node.deep({ v: 1, next: { v: 2, z: 5 } })).toEqual({ v: 1, next: { v: 2, z: 5 } })
    const mod = (await recorded("tsconfig.json", { root })).program.modules[0]!
    // The Lean value of `r.next` is an `R`, which has no `z`: rebuilt as a `C2` it would say that there is none.
    expect(refusedOf(mod)).toEqual({ deep: expect.stringContaining("TSL-E500: the field `.z` has no emission here: the value is a `R` where it is stored") })
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\n`, { name: "ClaimedOnce" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("the recursive unions that flow into a copy of themselves are translated to the end", async () => {
    const mod = (await recorded("packages/front/test/fixtures/nil-key-at-open-union/recursive/tsconfig.json")).program.modules.find((m) => m.path.endsWith("recursive/input.ts"))!
    let reads = 0
    const types = mod.types.map((d) => d.k !== "record" ? d : Object.defineProperty({ ...d }, "fields", { enumerable: true, get: () => {
      if (++reads > 1_000_000) throw new Error("the fields of the records were read more than a million times")
      return d.fields
    } }))
    // A recursive union is not rebuilt as another one, however alike the two are.
    expect(refusedOf({ ...mod, types })).toEqual(Object.fromEntries([["small", "A0 → B0"], ["medium", "C0 → D0"], ["large", "E0 → F0"], ["linked", "G0 → Link"]].map(([name, pair]) => [name, `TSL-E512: result at body[0].value: ${pair} has no conversion`])))
  })
})
