/** The literals of a module that the generator draws often. */

import { forEachNode, isUnknownType, maxOf, programTypeTable } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TypeTable } from "@ts-lean/tsir"
import { builtinRef, GLOBAL_OWNER } from "@ts-lean/tsir/builtins"
import type { LeafPool, LiteralPools } from "./arbitrary.ts"

const numberKey = (x: number): string => (Object.is(x, -0) ? "-0" : String(x))

const sortNumbers = (xs: Iterable<number>): number[] => [...xs].sort((a, b) => (numberKey(a) < numberKey(b) ? -1 : numberKey(a) > numberKey(b) ? 1 : 0))

interface PoolSets {
  readonly strings: Set<string>
  readonly numbers: Set<number>
  readonly texts: Set<string>
}

const newPool = (): PoolSets => ({ strings: new Set(), numbers: new Set(), texts: new Set() })

/** A string that equals none of `pool`'s: the directed pool's "no literal
 * matched" entry, so the fall-through branch after a chain of literal tests
 * (`op` not "Eq", "Neq" or "Gte") is drawn as often as each literal. */
const missing = (pool: ReadonlySet<string>): string => {
  let miss = ""
  while (pool.has(miss)) miss += "_"
  return miss
}

const freeze = (p: PoolSets): LeafPool => ({
  ...(p.strings.size > 0 ? { strings: [...p.strings, missing(p.strings)].sort() } : {}),
  ...(p.numbers.size > 0 ? { numbers: sortNumbers(p.numbers) } : {}),
  ...(p.texts.size > 0 ? { texts: [...p.texts].sort() } : {}),
})

/** The literal a comparison holds on one side, and the other side. */
const COMPARISONS: ReadonlySet<string> = new Set(["lt", "le", "gt", "ge", "eq", "ne", "neq"])

/** At most so many forms of one type ({@link jsonForms}), and so many types within each other. */
const MAX_FORMS = 12

const FORM_LEVELS = 3

/** Values that `JSON.parse` may give and that are of the type `ty`, one for each thing that a reader must keep apart (T-P6-696): `null` or
 * another, there or not, empty or not. The first is the plainest. Of a value typed `unknown`: one of each kind that JSON has. */
function jsonForms(ty: TsirType, types: TypeTable, levels = FORM_LEVELS): readonly unknown[] {
  if (isUnknownType(ty)) return [null, true, 0, "", [], {}, [null], { a: null }]
  switch (ty.k) {
    case "num": return [1, 0]
    case "str": return ["a", ""]
    case "bool": return [true, false]
    case "option": return [...jsonForms(ty.some, types, levels), ...(ty.none === "undef" ? [undefined] : [null])]
    case "array": return [...(levels === 0 ? [] : jsonForms(ty.elem, types, levels - 1).slice(0, 1).filter((x) => x !== undefined).map((x) => [x])), []]
    case "map": return ty.plain === true ? [{}] : []
    case "ref": {
      const resolved = types.resolve(ty)
      if (resolved.k === "type") return jsonForms(resolved.ty, types, levels)
      if (resolved.k !== "decl") return []
      const { decl } = resolved
      if (decl.k === "enum") return [...decl.members]
      if (decl.k !== "record" || levels === 0) return []
      const fields = decl.fields.map((f) => ({ name: f.name, forms: [...jsonForms(f.type, types, levels - 1), ...(f.optional ? [undefined] : [])] }))
      if (fields.some((f) => f.forms.length === 0)) return []
      const plainest = Object.fromEntries(fields.map((f) => [f.name, f.forms[0]]))
      return [plainest, ...fields.flatMap((f) => f.forms.slice(1).map((form) => ({ ...plainest, [f.name]: form })))].slice(0, MAX_FORMS)
    }
    default: return []
  }
}

/** At most so many questions of one branch are kept, the last ones: each is written into a set with those before it, so all of a long chain
 * would cost the square of its length. */
const ASKED_AT_ONCE = 8

/** The literals that one branch of a module asks of several fields of one variable (T-P6-696), each set once, in the order of the code:
 * `if (self.tag === "compare") { if (self.op === "Gte") …`, and `self.tag === "compare" && self.op === "Gte"`. Drawn field by field, such
 * a pair is as rare as the product of the two. With each set stands the one whose last text is none that the module asks of that field:
 * what the code does after the last question. */
function askedTogether(mod: TsirModule, fields: ReadonlyMap<string, PoolSets>): readonly Readonly<Record<string, string | number>>[] {
  type Asks = readonly { readonly ref: string; readonly name: string; readonly value: string | number }[]
  const found = new Map<string, Readonly<Record<string, string | number>>>()
  /** Each `a && b` that is read already, with the whole that it is a part of. */
  const chained = new Set<unknown>()
  /** What `cond` being true says of fields, beside `outer`; each set of two or more is kept. */
  const asksOf = (cond: unknown, outer: Asks): Asks => {
    let asks = outer
    // The parts of `a && b && c`, from left to right, without a stack as deep as they are many.
    const open: unknown[] = [cond]
    while (open.length > 0) {
      const c = open.pop() as { k?: unknown; op?: unknown; negate?: unknown; l?: unknown; r?: unknown; args?: unknown } | null
      if (c?.k === "logic" && c.op === "and") {
        chained.add(c)
        open.push(c.r, c.l)
        continue
      }
      const sides = c?.k === "eq" && c.negate !== true ? [c.l, c.r] : c?.k === "num" && c.op === "eq" && Array.isArray(c.args) ? c.args : []
      const literal = sides.find((x) => (x as { k?: unknown }).k === "lit") as { value?: unknown } | undefined
      const field = sides.find((x) => (x as { k?: unknown }).k === "field") as { name?: unknown; obj?: { k?: unknown; ref?: unknown } } | undefined
      if (field?.obj?.k !== "var" || (typeof literal?.value !== "string" && typeof literal?.value !== "number")) continue
      const ref = String(field.obj.ref)
      const name = String(field.name)
      asks = [...asks.filter((a) => a.ref !== ref || a.name !== name), { ref, name, value: literal.value }].slice(-ASKED_AT_ONCE)
      const own = asks.filter((a) => a.ref === ref)
      if (own.length < 2) continue
      const set = Object.fromEntries(own.map((a) => [a.name, a.value]))
      found.set(JSON.stringify(set), set)
      const pool = fields.get(name)
      if (typeof literal.value === "string" && pool !== undefined) {
        const none = { ...set, [name]: missing(pool.strings) }
        found.set(JSON.stringify(none), none)
      }
    }
    return asks
  }
  const seen = new Set<unknown>()
  const open: { readonly node: unknown; readonly asks: Asks }[] = mod.functions.map((fn) => ({ node: fn.body, asks: [] })).reverse()
  while (open.length > 0) {
    const { node, asks } = open.pop()!
    if (node === null || typeof node !== "object" || seen.has(node)) continue
    seen.add(node)
    const o = node as Record<string, unknown>
    const test = o["k"] === "if" ? o["cond"] : o["k"] === "cond" ? o["test"] : undefined
    const inner = test === undefined ? asks : asksOf(test, asks)
    if (o["k"] === "logic" && !chained.has(o)) asksOf(o, asks)
    for (const [key, x] of Object.entries(o).reverse()) open.push({ node: x, asks: key === "then" ? inner : asks })
  }
  return [...found.values()]
}

/** Whether `node` is a call of a static of `Number`, or of a global function, that answers yes or no of a number: is it finite, `NaN`, an integer? */
function asksOfNumber(node: Readonly<Record<string, unknown>>): boolean {
  if (node["k"] !== "libCall" || (node["type"] as TsirType | undefined)?.k !== "bool") return false
  const called = builtinRef(String(node["model"]))
  return (called?.owner === "Number" || called?.owner === GLOBAL_OWNER) && (node["args"] as readonly { readonly type?: TsirType }[])[0]?.type?.k === "num"
}

/** The directed pools of a module (T-P4-07): for every comparison of a
 * record field or a parameter with a literal (`self.tag === "compare"`,
 * `op === "Eq"`, `t.level >= 3`), the literal is added to that field's
 * (by field name) or that parameter's pool, a number with its neighbours
 * ±1 (the boundary of `<`/`<=`). */
function directedPools(mod: TsirModule, types: TypeTable): { fields: Map<string, PoolSets>; params: Map<string, Map<number, PoolSets>>; compared: Set<string> } {
  const fields = new Map<string, PoolSets>()
  const compared = new Set<string>()
  const params = new Map<string, Map<number, PoolSets>>()
  const addTo = (pool: PoolSets, lit: unknown): void => {
    if (typeof lit === "string") pool.strings.add(lit)
    else if (typeof lit === "number") {
      pool.numbers.add(lit)
      pool.numbers.add(lit + 1)
      pool.numbers.add(lit - 1)
    }
  }
  for (const fn of mod.functions) {
    const index = new Map<string, number>(fn.params.map((p, i) => [p.id as string, i] as const))
    const pair = (a: unknown, b: unknown): void => {
      for (const [lit, other] of [[a, b], [b, a]] as const) {
        const l = lit as { k?: unknown; value?: unknown }
        const o = other as { k?: unknown; name?: unknown; ref?: unknown }
        if (l?.k !== "lit" || o === null || typeof o !== "object") continue
        if (typeof l.value === "string") compared.add(l.value)
        if (o.k === "field" && typeof o.name === "string") {
          if (!fields.has(o.name)) fields.set(o.name, newPool())
          addTo(fields.get(o.name)!, l.value)
        } else if (o.k === "var" && typeof o.ref === "string" && index.has(o.ref)) {
          const byIndex = params.get(fn.id) ?? new Map<number, PoolSets>()
          params.set(fn.id, byIndex)
          const i = index.get(o.ref)!
          if (!byIndex.has(i)) byIndex.set(i, newPool())
          addTo(byIndex.get(i)!, l.value)
        }
      }
    }
    forEachNode(fn.body, (v) => {
      const o = v as { k?: unknown; op?: unknown; l?: unknown; r?: unknown; args?: unknown }
      if (o.k === "eq") pair(o.l, o.r)
      const read = (o.k === "assumeCast" ? (v as { arg?: unknown }).arg : v) as { k?: unknown; model?: unknown; args?: readonly { k?: unknown; ref?: unknown }[] } | undefined
      const called = read?.k === "libCall" ? builtinRef(String(read.model)) : undefined
      if (read !== undefined && called?.owner === "JSON" && called.member === "parse" && read.args?.[0]?.k === "var" && index.has(String(read.args[0].ref))) {
        const byIndex = params.get(fn.id) ?? new Map<number, PoolSets>()
        params.set(fn.id, byIndex)
        const i = index.get(String(read.args[0].ref))!
        if (!byIndex.has(i)) byIndex.set(i, newPool())
        const as = (v as { to?: TsirType; type?: TsirType }).to ?? (v as { type: TsirType }).type
        for (const form of jsonForms(as, types)) if (form !== undefined) byIndex.get(i)!.texts.add(JSON.stringify(form))
      }
      if (o.k === "num" && typeof o.op === "string" && COMPARISONS.has(o.op) && Array.isArray(o.args) && o.args.length === 2) pair(o.args[0], o.args[1])
    })
  }
  return { fields, params, compared }
}

/** The string and number literals of a module's code and types, plus
 * boundary values: mixed into `str`/`num` leaves so literal-guarded branches
 * (`tag === "compare"`) are reached; and the directed pools of its fields
 * and parameters (`directedPools`). Sorted, so pools are deterministic. */
export function literalPools(mod: TsirModule, types: TypeTable = programTypeTable([mod])): LiteralPools {
  // "NaN", "+Inf", "-Inf" and "Infinity": strings spelled like the number
  // sentinels of tsl-value/0 (T-P4-12) are exercised in every run; "～"
  // against "😀" orders differently by code unit and by code point (EV-11).
  const strings = new Set<string>(["", "a", "b", "x.y", "a.b.c", "é", "😀", "～", "\uD800", "NaN", "+Inf", "-Inf", "Infinity"])
  const numbers = new Set<number>([0, -0, 1, -1, 2, 3, 5, 7, 42, -5, 9007199254740991, 9007199254740992, 0.5, -2.5, NaN, Infinity, -Infinity])
  forEachNode([mod.functions, mod.constants, mod.types], (o) => {
    if (o["k"] === "lit" && typeof o["value"] === "string") strings.add(o["value"])
    if (o["k"] === "lit" && typeof o["value"] === "number") {
      numbers.add(o["value"])
      numbers.add(o["value"] + 1)
      numbers.add(o["value"] - 1)
    }
    if (o["k"] === "enum" && Array.isArray(o["members"])) for (const m of o["members"]) strings.add(String(m))
  })
  let asksFinite = false
  forEachNode(mod.functions, (o) => {
    if (asksOfNumber(o)) asksFinite = true
  })
  const directed = directedPools(mod, types)
  const together = askedTogether(mod, directed.fields)
  const byName = <T>(m: ReadonlyMap<string, T>): [string, T][] => [...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return {
    strings: [...strings].sort(),
    numbers: sortNumbers(numbers),
    compared: [...directed.compared].sort(),
    ...(together.length > 0 ? { together } : {}),
    ...(asksFinite ? { asksFinite } : {}),
    fields: Object.fromEntries(byName(directed.fields).map(([name, pool]) => [name, freeze(pool)] as const)),
    params: Object.fromEntries(byName(directed.params).map(([fn, byIndex]) => {
      const n = maxOf(byIndex.keys()) + 1
      return [fn, Array.from({ length: n }, (_, i) => (byIndex.has(i) ? freeze(byIndex.get(i)!) : null))] as const
    })),
  }
}
