import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { canonicalShape, typeText } from "../src/shapes.ts"
import type { Shape } from "../src/shapes.ts"
import { moduleOf } from "./support/translate-one.ts"

/** T-P6-458: two declarations have one shape if, and only if, they unroll to the same type. The other tests name the cases; this one draws
 * groups of types that hold each other and compares each pair with an unrolling of its own, which knows nothing of `shapes.ts`: the text
 * of a type written out as many declarations deep as there are declarations. The seed is fixed, so a failure is there again. */

type Decl = TsirTypeDecl
type Draw = (below: number) => number

function draws(seed: number): Draw {
  let state = seed >>> 0
  return (below) => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % below
  }
}

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const ref = (id: string): TsirType => ({ k: "ref", decl: id }) as TsirType
const record = (id: string, fields: readonly { name: string; type: TsirType; optional: boolean }[]): Decl => ({ k: "record", id, name: id.split("#")[1], fields, exact: true }) as unknown as Decl

/** Pairs of pairs, `levels` deep, of one part: written out each time, or one object that is there many times. */
function pairs(part: TsirType, levels: number, isShared: boolean): TsirType {
  if (levels === 0) return structuredClone(part)
  const first = pairs(part, levels - 1, isShared)
  return { k: "tuple", elems: [first, isShared ? first : pairs(part, levels - 1, isShared)], readonly: true } as TsirType
}

/** Any few declarations: records, unions of both kinds and aliases, whose types name each other. */
function anyGroup(module: string, count: number, draw: Draw): Decl[] {
  const pick = <T>(of: readonly T[]): T => of[draw(of.length)]!
  const id = (i: number): string => `t:${module}#T${i}`
  const kinds = Array.from({ length: count }, () => pick(["record", "record", "record", "union", "typeofUnion", "alias"] as const))
  const records = kinds.flatMap((kind, i) => (kind === "record" ? [id(i)] : []))
  const any = (): TsirType => ref(id(draw(count)))
  const type = (depth = 0): TsirType => {
    const n = draw(12)
    if (n < 2) return NUM
    if (n === 2) return STR
    if (n < 7 || depth > 1) return any()
    if (n === 7) return { k: "array", elem: type(depth + 1), readonly: draw(2) === 0 }
    if (n === 8) return { k: "option", some: any(), none: pick(["null", "undef"] as const) } as TsirType
    if (n === 9) return { k: "tuple", elems: [type(depth + 1), type(depth + 1)], readonly: true } as TsirType
    if (n === 10) return { k: "option", some: any(), none: "both" } as TsirType
    return pairs(pick([any(), { k: "option", some: any(), none: "undef" } as TsirType]), 3 + draw(3), draw(2) === 0)
  }
  return kinds.map((kind, i): Decl => {
    const named = { id: id(i), name: `T${i}` }
    if (kind === "alias") return { k: "alias", ...named, target: type() } as unknown as Decl
    if (kind === "record" || records.length === 0) {
      const names = ["a", "b", "c"].filter(() => draw(2) === 0)
      if (draw(2) === 0) names.reverse()
      return record(id(i), names.map((name) => ({ name, type: type(), optional: draw(6) === 0 })))
    }
    if (kind === "typeofUnion") {
      const members = draw(2) === 0 ? [STR, ref(pick(records))] : [pick([STR, NUM]), { k: "array", elem: STR, readonly: true }]
      return { k: "typeofUnion", ...named, members } as unknown as Decl
    }
    const variants = [{ tag: pick(["p", "q"]), record: pick(records) }, { tag: "r", record: pick(records) }]
    if (draw(2) === 0) variants.reverse()
    return { k: "union", ...named, tagField: pick(["k", "k", "t"]), variants } as unknown as Decl
  })
}

/** Records that are written alike and name each other in a ring, one of which has a field more: what tells two of them apart is far away. */
function ring(module: string, count: number, draw: Draw): Decl[] {
  const id = (i: number): string => `t:${module}#T${i}`
  const odd = draw(count)
  const written = draw(4)
  return Array.from({ length: count }, (_, i) => {
    const next = ref(id(draw(5) === 0 ? draw(count) : (i + 1) % count))
    const type = written === 0 ? ({ k: "option", some: next, none: "null" } as TsirType) : written === 1 ? ({ k: "array", elem: next, readonly: true } as TsirType) : next
    const fields = [{ name: "a", type, optional: false }]
    if (written === 3) fields.push({ name: "b", type: ref(id(draw(count))), optional: false })
    if (i === odd && draw(4) > 0) fields.push({ name: "c", type: NUM, optional: false })
    else if (draw(2) === 0) fields.reverse()
    return record(id(i), fields)
  })
}

/** The text of a declaration unrolled `depth` declarations deep, or nothing where it reaches an alias of nothing but itself. The order of
 * fields, variants and members, and the names of the declarations, are not in it. */
function unrolling(decls: ReadonlyMap<string, Decl>): (id: string, depth: number) => string | undefined {
  class Endless extends Error {}
  const memo = new Map<string, string>()
  const ofType = (type: TsirType, depth: number, open: readonly string[]): string => {
    switch (type.k) {
      case "ref": {
        const decl = decls.get(type.decl)!
        if (decl.k !== "alias") return ofDecl(type.decl, depth)
        if (open.includes(decl.id)) throw new Endless()
        return ofType(decl.target, depth, [...open, decl.id])
      }
      case "array": return `[${ofType(type.elem, depth, open)}]`
      case "option": return `${type.none === "both" ? "nilable" : "option"}(${ofType(type.some, depth, open)})`
      case "tuple": return createHash("sha256").update(type.elems.map((t) => ofType(t, depth, open)).join()).digest("hex")
      default: return type.k
    }
  }
  const written = (decl: Decl, depth: number): string => {
    switch (decl.k) {
      case "record":
        return `{${decl.fields.map(({ name, type, optional }) => `${name}:${optional && type.k !== "option" ? `option(${ofType(type, depth, [])})` : ofType(type, depth, [])}`).sort().join()}}`
      case "union": return `${decl.tagField}<${decl.variants.map(({ tag, record }) => `${String(tag)}:${ofDecl(record, depth)}`).sort().join()}>`
      case "typeofUnion": return `(${decl.members.map((m) => ofType(m, depth, [])).sort().join("|")})`
      default: throw new Error(decl.k)
    }
  }
  const ofDecl = (id: string, depth: number): string => {
    if (depth === 0) return "."
    const known = memo.get(`${id} ${depth}`)
    if (known !== undefined) return known
    const text = createHash("sha256").update(written(decls.get(id)!, depth - 1)).digest("hex")
    memo.set(`${id} ${depth}`, text)
    return text
  }
  return (id, depth) => {
    try {
      return ofDecl(id, depth)
    } catch (error) {
      if (error instanceof Endless) return undefined
      throw error
    }
  }
}

const namesOf = (decls: readonly Decl[]): LeanNames => {
  const paths = [...new Set(decls.map((d) => d.id.slice(2).split("#")[0]!))]
  return leanNames(indexProgram(paths.map((path): TsirModule => moduleOf(path, { types: decls.filter((d) => d.id.startsWith(`t:${path}#`)) }))), DEFAULT_LEAN_ROOT)
}
/** `typesFirst`: the types of the fields and aliases are asked before any declaration is. */
const shapesOf = (decls: readonly Decl[], typesFirst = false): ReadonlyMap<string, Shape | undefined> => {
  const table = new Map(decls.map((d) => [d.id as string, d]))
  const names = namesOf(decls)
  if (typesFirst) for (const type of decls.flatMap((d) => (d.k === "record" ? d.fields.map((f) => f.type) : d.k === "alias" ? [d.target] : []))) {
    try {
      typeText(type, { program: table, names })
    } catch {} // An alias of nothing but itself has no text.
  }
  return new Map(decls.flatMap((d) => (d.k === "alias" || d.k === "enum" ? [] : [[d.id as string, canonicalShape(d, table, names)] as const])))
}

/** The group again in another module: the same types, or with one field of a record that names a type of the first module. */
function copied(of: readonly Decl[], draw: Draw): Decl[] {
  const copy = of.map((d) => JSON.parse(JSON.stringify(d).replaceAll("t:a.ts#", "t:b.ts#")) as Decl)
  if (draw(2) === 0) return copy
  const at = draw(copy.length)
  const decl = copy[at]!
  if (decl.k !== "record" || decl.fields.length === 0) return copy
  const field = draw(decl.fields.length)
  const own = decl.fields[field]!.type
  const type = own.k === "ref" && draw(2) === 0 ? ref(own.decl.replace("b.ts", "a.ts")) : ref(of[draw(of.length)]!.id)
  return copy.with(at, { ...decl, fields: decl.fields.map((f, i) => (i === field ? { ...f, type } : f)) } as Decl)
}

describe("the shapes of random groups of types that hold each other", () => {
  it.each([
    ["any few declarations", 300, 1, (module: string, draw: Draw) => anyGroup(module, 2 + draw(4), draw)],
    ["rings of records written alike", 150, 2, (module: string, draw: Draw) => ring(module, 3 + draw(9), draw)],
  ])("%s: one shape for two declarations exactly where they unroll to one type, whatever else is there", (_, rounds, seed, group) => {
    const draw = draws(seed)
    const seen = { one: 0, two: 0, none: 0 }
    for (let round = 0; round < rounds; round++) {
      const first = group("a.ts", draw)
      const decls = [...first, ...(draw(3) === 0 ? group("b.ts", draw) : copied(first, draw))]
      const program = (): string => `round ${round}: ${JSON.stringify(decls)}`
      const unrolled = unrolling(new Map(decls.map((d) => [d.id as string, d])))
      const shapes = shapesOf(decls)
      const truths = [...shapes.keys()].map((id) => [id, unrolled(id, decls.length + 2)] as const)
      for (const [i, [id, truth]] of truths.entries()) {
        const shape = shapes.get(id)
        expect(shape === undefined, `${id} has a shape, ${program()}`).toBe(truth === undefined)
        if (shape === undefined) seen.none++
        else for (const [other, its] of truths.slice(i + 1)) {
          if (its === undefined) continue
          seen[truth === its ? "one" : "two"]++
          expect(shapes.get(other)!.name === shape.name, `${id} and ${other}, ${program()}`).toBe(truth === its)
        }
      }
      // Another order, and a module beside them.
      const shuffled = [...anyGroup("z.ts", 3, draw), ...decls.map((d) => [draw(1000), d] as const).sort(([a], [b]) => a - b).map(([, d]) => d)]
      for (const [how, again] of [["in another order", shapesOf(shuffled)], ["after the types", shapesOf(decls, true)]] as const) {
        for (const [id, shape] of shapes) expect([again.get(id)?.name, again.get(id)?.lines], `${id} ${how}, ${program()}`).toEqual([shape?.name, shape?.lines])
      }
    }
    // The draw makes both answers often.
    expect(seen.one).toBeGreaterThan(500)
    expect(seen.two).toBeGreaterThan(500)
  })
})
