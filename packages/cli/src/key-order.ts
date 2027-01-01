import { isUnknownType, placeExprs, stmtParts, exprParts, type Place, type SourceSpan, type TsirExpr, type TsirModule, type TsirStmt, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { formOfValue } from "@ts-lean/tsir/builtins"
import type { SourceOperation } from "@ts-lean/translate"
import { typesIn } from "./caller-inputs.ts"

/* Which declaration lists the keys of an object that an assumed function gives (T-P6-793, EL-COMP-013 §3). JavaScript lists the keys of a plain object in one
 * order, whatever made it; the model keeps the order of its carrier. What the model makes itself has that order. What an opaque constant gives has the
 * one that the hypothesis of the user says, so the report says which order is right.
 *
 * The analysis follows the values, not the types: each place that can hold an object (a local, a parameter, what a function gives) has the opaque
 * constants whose result it may hold, and the places are joined until nothing is added. It knows no fields: what is in a part is in the whole. Where a value
 * goes to a function that the source does not name, every function that could be called there is taken to have it. */

/** Does the form give the own keys of its operand, or their values, in their order? `hasOwn` of an `unknown` value asks for one key, which it is given. */
function listsKeys(id: unknown): boolean {
  const form = formOfValue(id)
  return form?.reflectsCarrierKeys === true || (form?.site === "unknown-own-keys" && form.args.max === 1)
}

type Names = ReadonlySet<string>
const NONE: Names = new Set()

/** Can a value of the type hold an object whose keys are listed, or give one when it is called? */
function holdsKeys(modules: readonly TsirModule[]): (type: TsirType) => boolean {
  const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((t) => [t.id, t] as const)))
  const known = new Map<string, boolean>()
  /** The function type that a type is, also by a name or as one that may be absent. */
  const signatures = (type: TsirType): readonly Extract<TsirType, { readonly k: "fn" }>[] => {
    if (type.k === "fn") return [type]
    if (type.k === "option") return signatures(type.some)
    const decl = type.k === "ref" ? decls.get(type.decl) : undefined
    return decl?.k === "alias" ? signatures(decl.target) : []
  }
  const holds = (type: TsirType, open: ReadonlySet<string>): boolean => {
    switch (type.k) {
      case "map": return type.plain === true || holds(type.value, open)
      case "array":
      case "set": return holds(type.elem, open)
      case "tuple": return type.elems.some((t) => holds(t, open))
      case "option": return holds(type.some, open)
      // What it gives, and what it gives to a function that it is given: `k((r) => Object.keys(r))`.
      case "fn": return holds(type.result, open) || type.params.some((p) => signatures(p).some((fn) => fn.params.some((q) => holds(q, open))))
      case "lib": return isUnknownType(type) || type.args.some((t) => holds(t, open))
      case "opaque": return true
      case "ref": {
        if (open.has(type.decl)) return false
        const before = known.get(type.decl)
        if (before !== undefined) return before
        const decl = decls.get(type.decl)
        const answer = decl === undefined || typesIn(decl).some((t) => holds(t, new Set([...open, type.decl])))
        // Inside another type that is still open, a "no" can mean only that the other one was not asked.
        if (answer || open.size === 0) known.set(type.decl, answer)
        return answer
      }
      default: return false
    }
  }
  return (type) => holds(type, new Set())
}

/** Of a theorem: the assumed functions that give an object whose keys `by` can list. */
export interface KeyOrder { readonly externals: readonly string[]; readonly by: readonly string[] }

/** What one theorem is about, and what it reaches. */
export interface Reached {
  /** The declarations that its statement names. */
  readonly about: readonly string[]
  /** These, and what they use. */
  readonly reach: ReadonlySet<string>
  readonly externals: readonly string[]
  /** Of `externals`, those that no declaration in `about` uses: the statement has them itself. */
  readonly stated: readonly string[]
}

/** The order of keys that a theorem about `modules` rests on, or `undefined`. A theorem can join what no line of the program joins: it hands what one function
 * gives to another (`list (make m)`), gives a function to one that calls it (`f m count`), or provides a service. So a declaration that lists what comes from
 * outside may list each object that a declaration it reaches lets out, by its result or to a function that the source does not name. */
export function keyOrders(modules: readonly TsirModule[], operations: ReadonlyMap<string, readonly SourceOperation[]>): (theorem: Reached) => KeyOrder | undefined {
  const { listed, gives, out, objects } = listedExternals(modules, operations)
  return ({ about, reach, externals, stated }) => {
    const handed = new Set([...about.flatMap((id) => [...(gives.get(id) ?? [])]), ...[...reach].flatMap((id) => [...(out.get(id) ?? [])]), ...stated.filter((e) => objects.has(e))])
    const pairs = [...reach].flatMap((by) => {
      const own = listed.get(by) ?? NONE
      const all = own.has(PROVIDED) || about.some((id) => own.has(argumentOf(id))) ? new Set([...own, ...handed]) : own
      return externals.filter((e) => all.has(e)).map((external) => ({ external, by }))
    })
    return pairs.length === 0 ? undefined : { externals: [...new Set(pairs.map((p) => p.external))].sort(), by: [...new Set(pairs.map((p) => p.by))].sort() }
  }
}

/** Beside the constants: what the caller of `decl` gives it. */
const argumentOf = (decl: string): string => `argument of ${decl}`
/** And what a service gives, which the program reads and a theorem can provide. */
const PROVIDED = "a service"
/** The read of a service, in the library that has them: the core names no library. */
const readsService = (e: TsirExpr): boolean => e.k === "libCall" && e.model.endsWith("/Context#Service")

interface Listed {
  /** For each declaration that lists keys, whose objects it may list. */
  readonly listed: ReadonlyMap<string, Names>
  /** Whose objects a declaration may give. */
  readonly gives: ReadonlyMap<string, Names>
  /** Whose objects a declaration hands to a function that the source does not name. */
  readonly out: ReadonlyMap<string, Names>
  /** The constants that give an object. */
  readonly objects: Names
}

function listedExternals(modules: readonly TsirModule[], operations: ReadonlyMap<string, readonly SourceOperation[]>): Listed {
  const holds = holdsKeys(modules)
  const at = (s: SourceSpan): string => `${s.file}:${s.start}:${s.end}`
  const constants = new Map([...operations].map(([id, own]) => {
    const bySpan = new Map<string, string[]>()
    for (const { span, names } of own) bySpan.set(at(span), [...(bySpan.get(at(span)) ?? []), ...names.filter((n) => /^[^.]+\.External\.ext_/.test(n))])
    return [id, bySpan] as const
  }))
  if (![...constants.values()].some((bySpan) => [...bySpan.values()].some((names) => names.length > 0))) return { listed: new Map(), gives: new Map(), out: new Map(), objects: NONE }

  const functions = new Map(modules.flatMap((m) => m.functions.map((f) => [f.id as string, f] as const)))
  /** What a place may hold, and what was written into the object that it holds: that goes back to where the object came from. */
  const held = new Map<string, Set<string>>()
  const written = new Map<string, Set<string>>()
  const listed = new Map<string, Set<string>>()
  const out = new Map<string, Set<string>>()
  const objects = new Set<string>()
  let grew = false
  const add = (to: Map<string, Set<string>>, key: string, names: Names): void => {
    if (names.size === 0) return
    const own = to.get(key) ?? new Set()
    const before = own.size
    for (const name of names) own.add(name)
    to.set(key, own)
    grew ||= own.size > before
  }
  const union = (sets: Iterable<Names>): Names => {
    const all = new Set<string>()
    for (const set of sets) for (const name of set) all.add(name)
    return all
  }
  /** What goes to a function that the source does not name at the call, what one of the program's own gives there, and what is thrown. */
  const GIVEN = "given"
  const GAVE = "gave"
  const THROWN = "thrown"

  const visit = (decl: string, body: readonly TsirStmt[] | TsirExpr): void => {
    const placeOf = (ref: string): string => (ref.startsWith("v:") ? ref : `${decl} ${ref}`)
    /** The places that hold the object which `e` is, or is a part of. It follows no list or record that is written at the place, and no call that gives back
     * what it is given: what is written through one of these would be lost here. The front end refuses each such write (TSL-E313, E314, E121, E107); who
     * accepts one has to follow it here. */
    const roots = (e: TsirExpr): readonly string[] => {
      switch (e.k) {
        case "var": return [placeOf(e.ref)]
        case "field": return roots(e.obj)
        case "index": return roots(e.arr)
        case "assumeCast": return roots(e.arg)
        case "cond": return [...roots(e.then), ...roots(e.else)]
        case "logic": return [...roots(e.l), ...roots(e.r)]
        case "libCall": return e.receiver === null ? [] : roots(e.receiver)
        default: return []
      }
    }
    const rootOf = (place: Place): string => (place.k === "local" ? placeOf(place.local) : rootOf(place.base))
    const write = (places: readonly string[], names: Names): void => {
      for (const place of places) {
        add(held, place, names)
        add(written, place, names)
      }
    }
    const back = (place: string, e: TsirExpr): void => write(roots(e), written.get(place) ?? NONE)
    const given = (names: Names): void => {
      add(held, GIVEN, names)
      add(out, decl, names)
    }
    /** `fn` is called with `names` by code that is not shown. */
    const calledWith = (fn: TsirExpr, names: Names): void => {
      if (fn.k === "lambda") for (const p of fn.params) holds(p.type) && add(held, placeOf(p.id), names)
      else if (fn.k === "var" && functions.has(fn.ref)) for (const p of functions.get(fn.ref)!.params) holds(p.type) && add(held, `${fn.ref} ${p.id}`, names)
      else given(names)
    }

    const block = (statements: readonly TsirStmt[], result: string): void => statements.forEach((s) => statement(s, result))
    const statement = (s: TsirStmt, result: string): void => {
      switch (s.k) {
        case "let":
          if (s.init !== null) {
            add(held, placeOf(s.id), value(s.init))
            back(placeOf(s.id), s.init)
          }
          return
        case "assign":
          for (const e of placeExprs(s.target)) value(e)
          write([rootOf(s.target)], value(s.value))
          return
        case "return":
          if (s.value !== null) add(held, result, value(s.value))
          return
        case "throw": return add(held, THROWN, value(s.value))
        case "forOf":
          add(held, placeOf(s.binding), value(s.iterable))
          back(placeOf(s.binding), s.iterable)
          return block(s.body, result)
        case "try":
          if (s.catchBinding !== null) add(held, placeOf(s.catchBinding), held.get(THROWN) ?? NONE)
          // The blocks follow.
        default:
          for (const part of stmtParts(s)) Array.isArray(part) ? block(part as readonly TsirStmt[], result) : value(part as TsirExpr)
      }
    }

    /** What the value of `e` may hold. */
    const value = (e: TsirExpr): Names => {
      const own = valueOf(e)
      if (!holds(e.type)) return NONE
      if (e.k === "extCall") for (const name of constants.get(decl)?.get(at(e.span)) ?? []) objects.add(name)
      return own
    }
    const valueOf = (e: TsirExpr): Names => {
      switch (e.k) {
        case "var": {
          // A function of the program that is handed on by its name: code that is not shown may call it.
          const fn = functions.get(e.ref)
          for (const p of fn?.params ?? []) if (holds(p.type)) add(held, `${e.ref} ${p.id}`, held.get(GIVEN) ?? NONE)
          if (fn !== undefined) add(held, GAVE, held.get(e.ref) ?? NONE)
          return held.get(placeOf(e.ref)) ?? NONE
        }
        case "lambda": {
          const result = placeOf(`result ${at(e.span)}`)
          for (const p of e.params) if (holds(p.type)) add(held, placeOf(p.id), held.get(GIVEN) ?? NONE)
          if (Array.isArray(e.body)) block(e.body as readonly TsirStmt[], result)
          else add(held, result, value(e.body as TsirExpr))
          add(held, GAVE, held.get(result) ?? NONE)
          return held.get(result) ?? NONE
        }
        case "call": {
          const args = e.args.map(value)
          const fn = functions.get(e.callee)
          if (fn === undefined) {
            const own = held.get(placeOf(e.callee)) ?? NONE
            given(union(args))
            for (const arg of e.args) if (arg.type.k === "fn") calledWith(arg, own)
            return own
          }
          fn.params.forEach((p, i) => {
            if (e.args[i] === undefined) return
            add(held, `${fn.id} ${p.id}`, args[i]!)
            back(`${fn.id} ${p.id}`, e.args[i]!)
          })
          return held.get(fn.id) ?? NONE
        }
        case "libCall":
        case "extCall": {
          const receiver = e.receiver ?? null
          const operands = receiver === null ? e.args : [receiver, ...e.args]
          const args = union(e.args.map(value))
          // The operation of a service is its receiver: a function of the program can stand behind it.
          const behind = receiver === null ? NONE : union([value(receiver), ...(receiver.type.k === "fn" ? [held.get(GAVE) ?? NONE] : [])])
          const all = union([args, behind, new Set(readsService(e) ? [PROVIDED] : []), new Set(e.k === "extCall" ? constants.get(decl)?.get(at(e.span)) : [])])
          if (e.k === "libCall" && listsKeys(e.form)) add(listed, decl, all)
          for (const fn of operands) if (fn.type.k === "fn") calledWith(fn, all)
          // A member can put what it is given into what it is called on: `out.push(r)`.
          if (receiver !== null && holds(receiver.type)) write(roots(receiver), args)
          return all
        }
        default: {
          const all: Names[] = []
          for (const part of exprParts(e)) all.push(value(part as TsirExpr))
          return union(all)
        }
      }
    }
    if (Array.isArray(body)) block(body as readonly TsirStmt[], decl)
    else add(held, decl, value(body as TsirExpr))
  }

  for (const f of functions.values()) for (const p of f.params) if (holds(p.type)) add(held, `${f.id} ${p.id}`, new Set([argumentOf(f.id)]))
  do {
    grew = false
    for (const m of modules) {
      for (const f of m.functions) visit(f.id, f.body)
      for (const c of m.constants) visit(c.id, c.value)
    }
  } while (grew)
  return { listed, gives: held, out, objects }
}
