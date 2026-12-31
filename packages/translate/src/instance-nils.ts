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
 * types alone. It asks for the reads that nothing converts from the type of their place: the others (a local, a field, a member of a tuple, a
 * call, an element that is not only a nil) say every nil (`expr/claims.ts#widening`, T-P6-767). */
export function lostNil(fn: TsirFunction, decls: DeclTable): string | undefined {
  if (fn.instanceOf === undefined) return undefined
  const locals = new Map<string, TsirType>(fn.params.map((p) => [String(p.id), p.type]))
  /** The variables of the loops and the lambdas. */
  const bound = new Map<string, TsirType>()
  walkStmts(fn.body, {
    stmt: (s) => {
      if (s.k === "let") locals.set(String(s.id), s.type)
      const element = s.k === "forOf" ? iteratedElementOf(s.iterable.type, decls) : undefined
      if (s.k === "forOf" && element !== undefined) bound.set(String(s.binding), element)
    },
    expr: (e) => {
      if (e.k === "lambda") for (const p of e.params) bound.set(String(p.id), p.type)
    },
  })
  /** The value of a receiver behind `?.`: `undefined` for one that cannot be absent. */
  const behindChain = (type: TsirType | undefined): TsirType | undefined => {
    const at = type === undefined ? undefined : unaliased(type, decls)
    return at?.k === "option" ? unaliased(at.some, decls) : undefined
  }
  /** The type of the place that `e` reads, its name, and whether the read can also find nothing there. `undefined` for a read that is converted. */
  const placeOf = (e: TsirExpr): { readonly type: TsirType | undefined; readonly name: string; readonly absent: boolean } | undefined => {
    if (e.k === "var") return { type: bound.get(String(e.ref)), name: idName(String(e.ref)), absent: false }
    if (e.k === "field") {
      const receiver = behindChain(e.obj.type)
      const field = receiver === undefined ? undefined : recordOf(receiver, decls)?.fields.find((f) => f.name === e.name)
      return { type: field === undefined ? undefined : fieldValueType(field), name: `.${e.name}`, absent: true }
    }
    if (e.k === "index") {
      const receiver = behindChain(e.arr.type)
      if ((receiver ?? unaliased(e.arr.type, decls)).k !== "tuple") {
        const element = indexedElementOf(e.arr.type, decls)
        // The list does not tell an element that is only a nil from one that is out of range.
        return { type: receiver === undefined && element !== undefined && !nilsOf(element, decls).only ? undefined : element, name: "[…]", absent: true }
      }
      return { type: receiver?.k === "tuple" && e.index.k === "lit" && typeof e.index.value === "number" ? receiver.elems[e.index.value] : undefined, name: "[…]", absent: true }
    }
    // What the author claims of a value that is a nil is no loss; of what a list or a record holds, it is.
    if (e.k === "assumeCast") return { type: nilsOf(e.arg.type, decls).only ? undefined : e.arg.type, name: "as", absent: false }
    const callee = e.k === "call" ? behindChain(locals.get(String(e.callee))) : undefined
    return callee?.k === "fn" && e.k === "call" ? { type: callee.result, name: `${idName(String(e.callee))}()`, absent: true } : undefined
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
