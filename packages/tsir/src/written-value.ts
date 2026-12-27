import { builtinRef } from "./builtins/ref.ts"
import type { Place, TsirConst, TsirExpr, TsirFunction, TsirStmt } from "./schema.ts"
import { walkExpr, walkStmts } from "./walk.ts"

/** The values the program itself fixes for an expression (T-P6-407). Whoever needs the VALUE of an expression, and not only its kind,
 * asks here and never reads it off a type: `x as 0.5`, a predicate `x is 0.5` and a parameter `x: 0.5` give the type `0.5` to a number
 * that nothing compares with it. The front end asks the same question of the source, before there is TSIR (`knownValues`,
 * `lower/expr/constant-value.ts`). */

type Use = Extract<TsirExpr, { readonly k: "var" }>
/** What a use of a name that is given one value was given: a `const`, or a `let` that nothing writes again. `undefined` for any other
 * name: a parameter, a `let` that is written, a name bound by a pattern or a loop. */
export type Initialiser = (use: Use) => TsirExpr | undefined
/** A value as a `lit` holds it, or `undefined`. */
export type WrittenValue = Extract<TsirExpr, { readonly k: "lit" }>["value"] | undefined

/** The values without repetition. They are apart by SameValue, so the two zeros are two. */
export function distinctValues<V>(values: readonly V[]): readonly V[] {
  return values.filter((value, i) => values.findIndex((other) => Object.is(other, value)) === i)
}

const isUndefinedConstant = (model: string): boolean => {
  const ref = builtinRef(model)
  return ref?.owner === "undefined" && ref.placement === "value"
}
const isFalsy = (value: unknown): boolean => (typeof value === "object" && value !== null && "bigint" in value ? Number(value.bigint) === 0 : !value)

/** The values of `l && r`, `l || r` or `l ?? r`, when `l` has one of `left`: each of them that is the answer itself, and those of `r` where
 * one of them asks for `r`. `right` is asked only then, and its answer is given back when it is no list. */
export function logicValues<V, None>(op: "and" | "or" | "nullish", left: readonly V[], right: () => readonly V[] | None): readonly V[] | None {
  const asks = (value: V): boolean => (op === "nullish" ? value === null || value === undefined : isFalsy(value) === (op === "or"))
  const answers = left.filter((value) => !asks(value))
  if (answers.length === left.length) return answers
  const others = right()
  return Array.isArray(others) ? distinctValues([...answers, ...(others as readonly V[])]) : others
}

/** Each value `expr` can have, by what is written: a literal, its negation, `undefined`, a name given one of these once, a conditional of
 * such, or an `&&`, `||` or `??`, which is evaluated ({@link logicValues}). A cast changes nothing. `undefined`: one of them is not written. */
export function writtenValues(expr: TsirExpr, initialiser: Initialiser): readonly WrittenValue[] | undefined {
  // Each initialiser is read once: names of names would take a time exponential in their number. One met inside itself (two modules
  // that import a constant from each other) writes no value.
  const read = new Map<TsirExpr, readonly WrittenValue[] | undefined>()
  const of = (e: TsirExpr): readonly WrittenValue[] | undefined => {
    switch (e.k) {
      case "lit":
        return [e.value]
      case "libConst":
        return isUndefinedConstant(e.model) ? [undefined] : undefined
      case "num": {
        const values = e.op === "neg" ? of(e.args[0]!) : undefined
        return values?.every((value) => typeof value === "number") === true ? values.map((value) => -value) : undefined
      }
      case "assumeCast":
        return of(e.arg)
      case "cond": {
        const [then, other] = [of(e.then), of(e.else)]
        return then === undefined || other === undefined ? undefined : distinctValues([...then, ...other])
      }
      case "logic": {
        const left = of(e.l)
        return left === undefined ? undefined : logicValues(e.op, left, () => of(e.r))
      }
      case "var": {
        const init = initialiser(e)
        if (init === undefined) return undefined
        if (!read.has(init)) {
          read.set(init, undefined)
          read.set(init, of(init))
        }
        return read.get(init)
      }
      default:
        return undefined
    }
  }
  return of(expr)
}

const rootOf = (place: Place): string => (place.k === "local" ? String(place.local) : rootOf(place.base))

const localsOf = new WeakMap<TsirFunction | TsirConst, ReadonlyMap<string, TsirExpr>>()

/** What each local of the declaration `owner` that is given one value is given: a `const`, and a `let` that no code of `owner` writes
 * again, closures included, neither itself nor a part of it. By its id, which is unique inside a declaration only. */
export function onceGivenLocals(owner: TsirFunction | TsirConst): ReadonlyMap<string, TsirExpr> {
  const known = localsOf.get(owner)
  if (known !== undefined) return known
  const found = new Map<string, TsirExpr>()
  const written = new Set<string>()
  const visitor = {
    stmt: (s: TsirStmt): void => {
      if (s.k === "let" && s.init !== null) found.set(String(s.id), s.init)
      if (s.k === "assign") written.add(rootOf(s.target))
    },
  }
  if ("body" in owner) walkStmts(owner.body, visitor)
  else walkExpr(owner.value, visitor)
  for (const id of written) found.delete(id)
  localsOf.set(owner, found)
  return found
}

/** The {@link Initialiser} for the code of the declaration `owner`; `constant` gives the value of a module constant by its id. */
export const initialisersIn = (owner: TsirFunction | TsirConst, constant: (id: string) => TsirExpr | undefined): Initialiser => (use) => {
  const id = String(use.ref)
  return id.startsWith("l:") ? onceGivenLocals(owner).get(id) : constant(id)
}
