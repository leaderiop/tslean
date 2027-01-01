import { addReaching, idName, partsOfType, programTypeTable, stronglyConnected, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { SourceSpan, TsirExpr, TsirProgram, TsirStmt, TsirType, TsirTypeDecl, TsirVisitor, TypeTable } from "@ts-lean/tsir"
import { REALM_ASSUMPTIONS } from "./ownership/realm.ts"
import type { DateReliance } from "./ownership/realm.ts"
import { completesNormally } from "./tsir-completion.ts"
import { writeCallOf } from "./value-sources.ts"

/* The fifth realm assumption (EL-COMP-007 §10) where breaking it gives an answer and no error (T-P6-312): Node throws a `RangeError` when the
 * stack is full, the model has no stack, and a `catch` makes a result of the error. */

type Walk = (visitor: TsirVisitor) => void
const inBody = (body: readonly TsirStmt[]): Walk => (visitor) => walkStmts(body, visitor)
const inValue = (value: TsirExpr): Walk => (visitor) => walkExpr(value, visitor)
/** What a body calls or mentions. */
const namesOf = (walk: Walk): Set<string> => {
  const names = new Set<string>()
  walk({ expr: (e) => void (e.k === "call" ? names.add(e.callee) : e.k === "var" ? names.add(e.ref) : undefined) })
  return names
}

/** Whether the statement answers for an error of its body: it has a `catch`, or a `finally` that always leaves. */
const swallows = (s: Extract<TsirStmt, { readonly k: "try" }>): boolean => s.handler !== null || (s.finalizer !== null && !completesNormally(s.finalizer))

/** Whether a value of a type can hold a function: a read of a number that a recursion gave does not run it again. Each type is looked at once, however
 * often the others mention it, and a type that holds none is not asked again. */
type HoldsFunction = (type: TsirType) => boolean
type Declared = Exclude<TsirTypeDecl, { readonly k: "alias" }>
function functionHolders(types: TypeTable): HoldsFunction {
  const without = new Set<TsirType | Declared>()
  return (type) => {
    // The set is walked with what is added to it on the way.
    const met = new Set<TsirType | Declared>([type])
    for (const at of met) {
      if (without.has(at)) continue
      for (const part of "id" in at ? partsOfDeclaration(at) : [at]) {
        const of = types.resolve(part)
        // A type that nobody knows can hold anything.
        if (of.k === "unresolved" || (of.k === "type" && of.ty.k === "fn")) return true
        if (of.k === "type") for (const inner of partsOfType(of.ty)) met.add(inner)
        else met.add(of.decl)
      }
    }
    for (const at of met) without.add(at)
    return false
  }
}
/** The types that a value of a declared type is made of. */
function partsOfDeclaration(decl: Declared): readonly TsirType[] {
  switch (decl.k) {
    case "record": return decl.fields.map((field) => field.type)
    case "union": return decl.variants.map((variant) => ({ k: "ref", decl: variant.record }))
    case "typeofUnion": return decl.members
    case "enum": return []
  }
}

type Lambda = Extract<TsirExpr, { readonly k: "lambda" }>
/** What a closure leads to that can hold the closure made before it by the same code. */
const CHAIN = "closures that hold each other"

/** The closures of a body that can come to hold each other, however the program hands them on (a loop, `reduce`, a list, a field, a function that wraps
 * its argument): each that has a function from around it, `(k) => h(k) + 1`. Not one whose every such function is a `const` that is written as a function,
 * since the names of that one say what it calls, and none that a built-in only calls (`xs.map((x) => h(x))` of numbers). */
function chainedClosures(walk: Walk, holdsFunction: HoldsFunction): Lambda[] {
  const written = new Set<string>()
  const onlyCalled = new Set<TsirExpr>()
  const lambdas: Lambda[] = []
  walk({
    stmt: (s) => void (s.k === "let" && !s.mutable && (s.init?.k === "lambda" || (s.init?.k === "var" && s.init.ref.startsWith("v:"))) && written.add(s.id)),
    expr: (e) => {
      if (e.k === "lambda") lambdas.push(e)
      if ((e.k === "extCall" || e.k === "libCall") && !holdsFunction(e.type) && writeCallOf(e) === undefined) for (const arg of e.args) onlyCalled.add(arg)
    },
  })
  return lambdas.filter((lambda) => {
    if (onlyCalled.has(lambda)) return false
    const captured = new Set<string>(lambda.captures)
    let hasOne = false
    const meets = (name: string): void => void (hasOne ||= captured.has(name) && !written.has(name))
    inValue(lambda)({ expr: (e) => void (e.k === "call" ? meets(e.callee) : e.k === "var" && holdsFunction(e.type) ? meets(e.ref) : undefined) })
    return hasOne
  })
}

/** One thing that can hold code: a declaration, or a local of one that can hold a function. */
interface Holder {
  readonly names: Set<string>
  /** Each `try` in its code that can answer for a full stack. */
  readonly tries: Set<TsirStmt>
}

/** Every `try` that can answer for a full stack, by declaration in source order. The stack can be full in its body where the body names something that
 * leads to a function that calls itself, or where its code runs inside such a function, at any depth: then any call can be the one too many, and
 * `for...of` over a list calls its iterator. A function that is only named counts as called. A local that can hold a function leads to what each value
 * that it is given names, also by a call that writes it (`push`, `set`), so closures that a loop puts into each other are a recursion too. Two locals of one name count as one. */
export function caughtOverflows(program: TsirProgram): DateReliance[] {
  const holdsFunction = functionHolders(programTypeTable(program.modules))
  const holders = new Map<string, Holder>()
  const decls = program.modules.flatMap((module) => [
    ...module.functions.map((fn) => ({ id: fn.id, isCode: true, walk: inBody(fn.body) })),
    ...module.constants.map((constant) => ({ id: constant.id, isCode: holdsFunction(constant.type), walk: inValue(constant.value) })),
  ])
  /** A name in the code of `owner`: a local is one of that declaration. */
  const keyIn = (owner: string, name: string): string => (name.startsWith("l:") ? `${owner} ${name}` : name)
  const chained = new Set<TsirExpr>()
  const add = (key: string, owner: string, walk: Walk): void => {
    const holder = holders.get(key) ?? { names: new Set(), tries: new Set() }
    holders.set(key, holder)
    for (const name of namesOf(walk)) holder.names.add(keyIn(owner, name))
    walk({ expr: (e) => void (chained.has(e) && holder.names.add(CHAIN)) })
    walk({ stmt: (s) => void (s.k === "try" && swallows(s) && holder.tries.add(s)) })
  }
  // Looked for in the whole code of a declaration: a part of it does not show how each name in it is written.
  for (const { id, walk } of decls) for (const closure of chainedClosures(walk, holdsFunction)) {
    chained.add(closure)
    add(CHAIN, id, inValue(closure))
  }
  for (const { id, isCode, walk } of decls) {
    if (isCode) add(id, id, walk)
    walk({
      stmt: (s) => {
        if (s.k === "let" && s.init !== null && holdsFunction(s.type)) add(keyIn(id, s.id), id, inValue(s.init))
        else if (s.k === "assign" && s.target.k === "local" && holdsFunction(s.value.type)) add(keyIn(id, s.target.local), id, inValue(s.value))
        else if (s.k === "forOf" && holdsFunction(s.iterable.type)) add(keyIn(id, s.binding), id, inValue(s.iterable))
      },
      expr: (e) => {
        if (e.k !== "extCall" && e.k !== "libCall") return
        // The parameter of a callback leads to what the call has beside the callback: `[down].map((h) => h(n))`.
        for (const callback of e.args) {
          if (callback.k !== "lambda") continue
          for (const param of callback.params) if (holdsFunction(param.type)) for (const given of [e.receiver ?? null, ...e.args]) if (given !== null && given !== callback) add(keyIn(id, param.id), id, inValue(given))
        }
        const written = writeCallOf(e)?.operand
        if (written === undefined || written === null) return
        const locals = [...namesOf(inValue(written))].filter((name) => name.startsWith("l:"))
        for (const arg of e.args) if (holdsFunction(arg.type)) for (const local of locals) add(keyIn(id, local), id, inValue(arg))
      },
    })
  }
  const next = (key: string): ReadonlySet<string> => holders.get(key)?.names ?? new Set()
  const recursive = new Set(stronglyConnected(holders.keys(), next).filter((group) => group.length > 1 || next(group[0]!).has(group[0]!)).flat())
  const leads = addReaching(new Set(recursive), holders.keys(), next)
  // A set is walked with what is added to it on the way.
  const inside = new Set(recursive)
  for (const key of inside) for (const called of next(key)) if (holders.has(called)) inside.add(called)
  const triesInside = new Set([...inside].flatMap((key) => [...holders.get(key)!.tries]))

  const out: DateReliance[] = []
  for (const { id, walk } of decls) {
    const found: { readonly span: SourceSpan; readonly what: string }[] = []
    walk({
      stmt: (s) => {
        if (s.k !== "try" || !swallows(s)) return
        let first: { readonly span: SourceSpan; readonly what: string } | undefined
        const oneTooMany = (span: SourceSpan): void => {
          if (triesInside.has(s)) first ??= { span, what: "it runs inside a function that calls itself, so any call can be the one too many" }
        }
        inBody(s.body)({
          stmt: (inner) => void (inner.k === "forOf" && oneTooMany(inner.iterable.span)),
          expr: (e) => {
            const name = e.k === "call" ? e.callee : e.k === "var" ? e.ref : undefined
            const key = name === undefined ? undefined : keyIn(id, name)
            if (key !== undefined && leads.has(key)) first ??= { span: e.span, what: `\`${idName(name as never)}\` ${recursive.has(key) && !name!.startsWith("l:") ? "" : "leads to a function that "}can call itself without a bound that the program shows` }
            else if (e.k === "call" || e.k === "libCall" || e.k === "extCall") oneTooMany(e.span)
          },
        })
        if (first !== undefined) found.push(first)
      },
    })
    found.sort((a, b) => a.span.start - b.span.start)
    for (const { span, what } of found) {
      out.push({ decl: id, span, note: `${id} relies on realm assumption 5 (${REALM_ASSUMPTIONS[4]}): ${what}, and the \`try\` around it makes a result of the \`RangeError\` that Node throws when the stack is full. The model has no stack and never throws it (spec 007 §10)` })
    }
  }
  return out
}
