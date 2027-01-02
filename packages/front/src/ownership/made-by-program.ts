import { metAgain, pushAll, stmtParts, unaliased, walkExpr, walkStmts, type DeclId, type LocalId, type TsirConst, type TsirExpr, type TsirFunction, type TsirStmt, type TsirType, type TsirTypeDecl, type TsirVisitor } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { identitySources, isFreshStorage, valueShape } from "../value-sources.ts"
import { partsDeclared, partsWithin } from "../unknown-holders.ts"

/* Where a value comes from (T-P6-843, EL-COMP-007 §6). The program makes a value only where each expression that can give it is on the list below. What is
 * not on it comes from outside: a parameter, the variable of a `for…of`, what a `catch` binds, a field, an element, what a function that is no declaration
 * of the program gives back. That says nothing about what has happened to the value since, and is asked for what nothing can change: whether it is an array,
 * a function or another object. */

/** Each local that a `let` or a `const` declares, with its type and every value that it is given. A parameter, the variable of a `for…of` and what a `catch`
 * binds have a value that no expression here says, so they are not among them, whatever is assigned to them later. */
export interface LocalDefinitions {
  readonly types: ReadonlyMap<LocalId, TsirType>
  readonly defs: ReadonlyMap<LocalId, readonly TsirExpr[]>
}

export const localDefinitions = (fn: TsirFunction): LocalDefinitions => definitionsIn((visitor) => walkStmts(fn.body, visitor))

function definitionsIn(visit: (visitor: TsirVisitor) => void): LocalDefinitions {
  const types = new Map<LocalId, TsirType>()
  const given = new Map<LocalId, TsirExpr[]>()
  const define = (local: LocalId, value: TsirExpr): void => {
    const known = given.get(local)
    if (known === undefined) given.set(local, [value])
    else known.push(value)
  }
  visit({
    stmt: (statement: TsirStmt) => {
      if (statement.k === "let") {
        types.set(statement.id, statement.type)
        if (statement.init !== null) define(statement.id, statement.init)
      } else if (statement.k === "assign" && statement.target.k === "local") define(statement.target.local, statement.value)
    },
  })
  return { types, defs: new Map([...given].filter(([local]) => types.has(local))) }
}

/** The expressions that make a list or an object by themselves. */
const MADE_KINDS: ReadonlySet<TsirExpr["k"]> = new Set(["array", "object", "spreadUpdate", "spreadMerge"])

/** The `return` values of a function body, lambdas excluded (a lambda's
 * return belongs to the lambda). */
export function returnValues(body: readonly TsirStmt[], out: TsirExpr[]): void {
  for (const statement of body) {
    if (statement.k === "return") {
      if (statement.value !== null) out.push(statement.value)
      continue
    }
    for (const part of stmtParts(statement)) if (Array.isArray(part)) returnValues(part as readonly TsirStmt[], out)
  }
}

/** The values a lambda returns. */
export function lambdaReturns(lambda: Extract<TsirExpr, { readonly k: "lambda" }>): readonly TsirExpr[] {
  if (!Array.isArray(lambda.body)) return [lambda.body as TsirExpr]
  const returns: TsirExpr[] = []
  returnValues(lambda.body as readonly TsirStmt[], returns)
  return returns
}

/** Whether the pass-through positions of `expr` reach a library or external call that returns one of its operands.
 * A cast on the way counts too: the cast is refused as a leaf either way, so the answer for it is the same. */
export function followsOperandCall(expr: TsirExpr): boolean {
  const identical = valueShape(expr).sources.flatMap((source) => (source.k === "is" ? [source] : []))
  if (identical.length === 0) return false
  return expr.k === "libCall" || expr.k === "extCall" || identical.some((source) => followsOperandCall(source.of))
}

/** Whether `each` holds for every element of the list `value`: the ones of a literal, and what the function of a `map` gives back. A built-in that
 * gives the list itself back (`fill`) may have put another element into it. */
export const holdsMade = (value: TsirExpr, each: (item: TsirExpr) => boolean): boolean =>
  !followsOperandCall(value) && identitySources(value, { acrossRetyping: false }).every((leaf) => {
    if (leaf.k === "array") return leaf.items.every((item) => (item.k === "spread" ? holdsMade(item.value, each) : each(item.value)))
    const callback = leaf.k === "libCall" && builtinCallOf(leaf)?.ref.member === "map" ? leaf.args[0] : undefined
    return callback?.k === "lambda" && lambdaReturns(callback).every(each)
  })

/**
 * Answers whether a type is one that `is` names, or a value of it can hold one. Made once for a program and a question, and asked for each value: every declaration is read
 * once for all questions, and its answer goes to each one that names it. That is the end of the whole walk, so the answer for a type that holds itself is no guess
 * made on the way. A tuple, a function or a library type has no declaration, and one object can stand in it many times: 30 levels of `[T, T]` are 2^30 paths (T-P6-382).
 */
export function typesHolding(decls: ReadonlyMap<string, TsirTypeDecl>, is: (part: TsirType) => boolean): (type: TsirType) => boolean {
  /** Whether one that `is` names stands in `types`, and else the declarations that they name. */
  const read = (types: readonly TsirType[]): true | ReadonlySet<string> => {
    const named = new Set<string>()
    const met = new Set<object>()
    const open = [...types]
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      if (metAgain(at, met)) continue
      if (is(at)) return true
      if (at.k === "ref") named.add(at.decl)
      else pushAll(open, partsWithin(at))
    }
    return named
  }
  const findHolders = (): ReadonlySet<string> => {
    const holders = new Set<string>()
    const usersOf = new Map<string, string[]>()
    const open: string[] = []
    for (const [id, decl] of decls) {
      const found = read(partsDeclared(decl))
      if (found === true) open.push(id)
      else for (const name of found) {
        const users = usersOf.get(name)
        if (users === undefined) usersOf.set(name, [id])
        else users.push(id)
      }
    }
    for (let id = open.pop(); id !== undefined; id = open.pop()) {
      if (holders.has(id)) continue
      holders.add(id)
      pushAll(open, usersOf.get(id) ?? [])
    }
    return holders
  }
  let holders: ReadonlySet<string> | undefined
  const known = new WeakMap<TsirType, boolean>()
  return (type) => {
    const before = known.get(type)
    if (before !== undefined) return before
    const found = read([type])
    const answer = found === true || [...found].some((id) => (holders ??= findHolders()).has(id))
    known.set(type, answer)
    return answer
  }
}

export type MadeByProgram = (owner: DeclId, value: TsirExpr) => boolean

/** Whether the program makes the value of an expression in the declaration `owner`. Every name, constant and function is looked at once, at the first question. */
export function madeByProgram(functions: readonly TsirFunction[], constants: readonly TsirConst[], decls: ReadonlyMap<string, TsirTypeDecl>): MadeByProgram {
  /** Whether a value of `type` holds one of a library, or is one. */
  const holdsLibrary = typesHolding(decls, (part) => part.k === "lib")
  /** What has to be made by the program for `value` to be so, each by its key. Absent: it comes from outside. */
  const needs = (owner: string, value: TsirExpr): readonly string[] | undefined => all(identitySources(value, { acrossRetyping: true }).map((leaf) => needsOfLeaf(owner, leaf)))
  const needsOfLeaf = (owner: string, leaf: TsirExpr): readonly string[] | undefined => {
    if (MADE_KINDS.has(leaf.k) || leaf.type.k === "undef" || leaf.type.k === "null") return []
    if (leaf.k === "var") return [String(leaf.ref).startsWith("l:") ? keyOfLocal(owner, String(leaf.ref)) : String(leaf.ref)]
    if (leaf.k === "call") return [String(leaf.callee)]
    if (leaf.k !== "libCall") return undefined
    if (leaf.type.k !== "lib") return isFreshStorage(leaf) ? [] : undefined
    return leaf.receiver === null ? all(leaf.args.map((arg) => needsToGiveBack(owner, arg))) : undefined
  }
  /** A call of a library may give back a value of a library that it is given, or one that a function gives back. */
  const needsToGiveBack = (owner: string, arg: TsirExpr): readonly string[] | undefined => {
    if (arg.k === "lambda") return all(lambdaReturns(arg).map((returned) => needsToGiveBack(owner, returned)))
    if (arg.k === "array") return all(arg.items.map((item) => needsToGiveBack(owner, item.value)))
    const own = unaliased(arg.type, decls)
    if (!holdsLibrary(own)) return []
    // What a value of a library holds was given to the call that made it, which is asked about it as well.
    return own.k === "lib" ? needs(owner, arg) : undefined
  }

  let known: ReadonlySet<string> | undefined
  const findAll = (): ReadonlySet<string> => {
    const made = new Set<string>()
    const outside: string[] = []
    const usersOf = new Map<string, string[]>()
    const note = (key: string, found: readonly string[] | undefined): void => {
      made.add(key)
      if (found === undefined) outside.push(key)
      else for (const need of found) {
        const users = usersOf.get(need)
        if (users === undefined) usersOf.set(need, [key])
        else users.push(key)
      }
    }
    const noteLocals = (owner: string, { defs }: LocalDefinitions): void => {
      for (const [local, values] of defs) note(keyOfLocal(owner, local), all(values.map((value) => needs(owner, value))))
    }
    for (const fn of functions) {
      noteLocals(fn.id, localDefinitions(fn))
      const returns: TsirExpr[] = []
      returnValues(fn.body, returns)
      // The call of an async function stands for what its promise holds: no promise is a value of a program, and each is awaited where it is made.
      note(fn.id, all(returns.map((value) => needs(fn.id, value))))
    }
    for (const constant of constants) {
      noteLocals(constant.id, definitionsIn((visitor) => walkExpr(constant.value, visitor)))
      note(constant.id, needs(constant.id, constant.value))
    }
    // A name that nothing here gives a value comes from outside, and so does all that can have such a value.
    for (const need of usersOf.keys()) if (!made.has(need)) outside.push(need)
    for (let key = outside.pop(); key !== undefined; key = outside.pop()) {
      made.delete(key)
      for (const user of usersOf.get(key) ?? []) if (made.has(user)) outside.push(user)
    }
    return made
  }
  return (owner, value) => {
    const found = needs(owner, value)
    return found !== undefined && found.every((need) => (known ??= findAll()).has(need))
  }
}

const keyOfLocal = (owner: string, local: string): string => `${owner}\n${local}`

const all = (each: readonly (readonly string[] | undefined)[]): readonly string[] | undefined => (each.every((found) => found !== undefined) ? each.flat() : undefined)
