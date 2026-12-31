import { fieldValueType, idName, indexedElementOf, iteratedElementOf, recordOf, unaliased, walkStmts } from "@ts-lean/tsir"
import type { DeclTable, TsirExpr, TsirFunction, TsirType } from "@ts-lean/tsir"

/* A generic function is written for the constraint of its type parameter, and TypeScript checks it there, once. The type argument of an instance can
 * say more: of `(number | undefined)[]` it can leave `undefined[]`. The body still asks whether an element is `undefined`, which the model answers by
 * whether the element is absent. An element that is there and is `undefined` is then taken for one that has a value (T-P6-774). */

type Nil = "undef" | "null"

/** The nils of the type `type`, and whether it has any other value. A `void` is read as its nil. */
function nilsOf(type: TsirType, decls: DeclTable): { readonly nils: readonly Nil[]; readonly only: boolean } {
  const at = unaliased(type, decls)
  if (at.k === "option") return { nils: at.none === "both" ? ["undef", "null"] : [at.none], only: false }
  if (at.k === "null") return { nils: ["null"], only: true }
  return at.k === "undef" || at.k === "void" ? { nils: ["undef"], only: true } : { nils: [], only: false }
}

/** The nil that a value of the type `held` cannot say as the type `read` asks for it, at any depth: `only` where `held` leaves nothing but a nil of what
 * may be another value, and `one` where it has one of two. `absent`: the read can also find nothing, which is `undefined`. */
function lostIn(held: TsirType, read: TsirType, absent: boolean, decls: DeclTable, seen: Map<TsirType, Set<TsirType>>): "only" | "one" | undefined {
  const [own, asked] = [nilsOf(held, decls), nilsOf(read, decls)]
  if (asked.only) return undefined
  if (own.only) return "only"
  const found: readonly Nil[] = absent ? [...own.nils, "undef"] : own.nils
  if (found.length > 0 && asked.nils.some((nil) => !found.includes(nil))) return "one"
  const present = (type: TsirType): TsirType => {
    const at = unaliased(type, decls)
    return at.k === "option" ? unaliased(at.some, decls) : at
  }
  const [a, b] = [present(held), present(read)]
  // A type can name one part many times, and itself: each pair is asked once.
  const asks = seen.get(a) ?? new Set()
  if (a === b || asks.has(b)) return undefined
  seen.set(a, asks.add(b))
  if (a.k === "array" && b.k === "array") return lostIn(a.elem, b.elem, false, decls, seen)
  if (a.k === "set" && b.k === "set") return lostIn(a.elem, b.elem, false, decls, seen)
  if (a.k === "map" && b.k === "map") return lostIn(a.value, b.value, false, decls, seen)
  if (a.k === "fn" && b.k === "fn") return lostIn(a.result, b.result, false, decls, seen)
  if (a.k === "tuple" && b.k === "tuple") return first(a.elems.map((elem, k) => () => (b.elems[k] === undefined ? undefined : lostIn(elem, b.elems[k], false, decls, seen))))
  const [ownRecord, askedRecord] = [recordOf(a, decls), recordOf(b, decls)]
  if (ownRecord === undefined || askedRecord === undefined || ownRecord.id === askedRecord.id) return undefined
  return first(ownRecord.fields.map((field) => () => {
    const other = askedRecord.fields.find(({ name }) => name === field.name)
    return other === undefined ? undefined : lostIn(fieldValueType(field), fieldValueType(other), false, decls, seen)
  }))
}

function first<T>(asks: readonly (() => T | undefined)[]): T | undefined {
  for (const ask of asks) {
    const answer = ask()
    if (answer !== undefined) return answer
  }
  return undefined
}

/** Why the instance `fn` has no emission: a read of its body whose place holds only a nil, or has lost one of the two nils, while the type of the
 * read has other values, or that nil. `undefined` for a function that is no instance, and where no read is one. The answer comes from the
 * types alone, whatever the form of the read is. */
export function lostNil(fn: TsirFunction, resultOf: (id: string) => TsirType | undefined, decls: DeclTable): string | undefined {
  if (fn.instanceOf === undefined) return undefined
  const locals = new Map<string, TsirType>(fn.params.map((p) => [String(p.id), p.type]))
  walkStmts(fn.body, {
    stmt: (s) => {
      if (s.k === "let") locals.set(String(s.id), s.type)
      const element = s.k === "forOf" ? iteratedElementOf(s.iterable.type, decls) : undefined
      if (s.k === "forOf" && element !== undefined) locals.set(String(s.binding), element)
    },
    expr: (e) => {
      if (e.k === "lambda") for (const p of e.params) locals.set(String(p.id), p.type)
    },
  })
  const present = (type: TsirType): TsirType => {
    const at = unaliased(type, decls)
    return at.k === "option" ? unaliased(at.some, decls) : at
  }
  /** The type of the place that `e` reads, its name, and whether the read can also find nothing there. */
  const placeOf = (e: TsirExpr): { readonly type: TsirType | undefined; readonly name: string; readonly absent: boolean } | undefined => {
    if (e.k === "var") return { type: locals.get(String(e.ref)), name: idName(String(e.ref)), absent: false }
    if (e.k === "field") {
      const field = recordOf(present(e.obj.type), decls)?.fields.find((f) => f.name === e.name)
      return { type: field === undefined ? undefined : fieldValueType(field), name: `.${e.name}`, absent: unaliased(e.obj.type, decls).k === "option" }
    }
    if (e.k === "index") {
      const tuple = present(e.arr.type)
      if (tuple.k !== "tuple") return { type: indexedElementOf(e.arr.type, decls), name: "[…]", absent: true }
      return { type: e.index.k === "lit" && typeof e.index.value === "number" ? tuple.elems[e.index.value] : undefined, name: "[…]", absent: unaliased(e.arr.type, decls).k === "option" }
    }
    if (e.k !== "call") return undefined
    const callee = String(e.callee)
    const local = locals.get(callee)
    const type = local === undefined ? undefined : present(local)
    return { type: type?.k === "fn" ? type.result : resultOf(callee), name: `${idName(callee)}()`, absent: local !== undefined && unaliased(local, decls).k === "option" }
  }
  let why: string | undefined
  walkStmts(fn.body, {
    expr: (e) => {
      const place = why === undefined ? placeOf(e) : undefined
      if (place?.type === undefined) return
      const lost = lostIn(place.type, e.type, place.absent, decls, new Map())
      if (lost === undefined) return
      const [asks, leaves] = lost === "only" ? ["a nil or another value", "only the nil"] : ["`null` and `undefined`", "only one of them"]
      why = `the read \`${place.name}\` of an instance of the generic function \`${fn.instanceOf!.name}\` has no emission: the body is written for ${asks}, and the type argument leaves ${leaves}, which the model would take for a value that is there`
    },
  })
  return why
}
