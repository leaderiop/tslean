import { exprParts, metAgain, pushAll, typeTable, unaliased, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { TsirConst, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { builtinCallOf, readsVoid } from "@ts-lean/tsir/builtins"
import { withChildren } from "./program.ts"
import { refuse } from "./refusal.ts"
import type { TypeDecls } from "./types.ts"

/** The values of type `void` (T-P6-262, T-P6-303). TypeScript lets a function that gives any value stand where one that gives `void` is
 * asked for (`const log: (n: number) => void = (n) => n + 1`), so a `void` says nothing of the value: `log(1) === undefined` is false in
 * JavaScript. In the emitted Lean it is `TsLean.JsVoid`, a type with no way out: any value converts into it, it converts into nothing
 * else (`convert.ts`), and it has no equality and no text. So it is dropped, held, or passed on as a `void`, and nothing is said of it.
 *
 * What is known to be `undefined` is typed so, before anything reads the program ({@link atKnownVoids}): the result of a function each
 * of whose `return`s gives nothing, or such a value. That is read off the body, never off a declared type, a type predicate or an
 * assertion, and Lean checks it: the body of such a function has the result type `Unit`, which no `JsVoid` has.
 *
 * A few operators are decided by the type of their operand alone, so Lean does not see the operand: {@link refuseVoidReads} refuses
 * each operator over a `void`, with the place of the read. */

type Decls = TypeDecls

/** The statements and the initialiser a declaration runs. */
const bodyOf = (source: TsirFunction | TsirConst): readonly TsirStmt[] | TsirExpr => ("params" in source ? source.body : source.value)

const isBlock = (body: unknown): body is readonly TsirStmt[] => Array.isArray(body)

/** The immutable locals of a declaration, by id, with what they are initialised with. */
type Inits = ReadonlyMap<string, TsirExpr>

/** An expression that is to be `undefined`, or, with `gives`, a function that is to give it. */
interface Asked {
  readonly expr: TsirExpr
  readonly inits: Inits
  readonly gives: boolean
}

/** A function of the program or a function literal, with the immutable locals its body reads. */
interface Giver {
  readonly fn: object
  readonly body: readonly TsirStmt[] | TsirExpr
  readonly inits: () => Inits
}

/** The `return`s of a body, those of the functions inside it left out. */
function returnsOf(body: readonly TsirStmt[]): readonly (TsirExpr | null)[] {
  const out: (TsirExpr | null)[] = []
  const inner = new Set<object>()
  walkStmts(body, {
    stmt: (s) => {
      if (s.k === "return" && !inner.has(s)) out.push(s.value ?? null)
    },
    expr: (e) => {
      if (e.k === "lambda" && isBlock(e.body)) walkStmts(e.body, { stmt: (s) => void inner.add(s) })
    },
  })
  return out
}

/** The parts of a node that hold no expression. */
const NO_EXPRESSION: ReadonlySet<string> = new Set(["type", "to", "span", "params", "result", "throws", "effects", "ownership"])

/** Types what is known to be `undefined` in one program. */
class KnownVoids {
  readonly #decls: Decls
  readonly #sources = new Map<string, TsirFunction | TsirConst>()
  readonly #inits = new Map<string, Inits>()
  /** Whether each function of the program, and each function literal, gives `undefined` whenever it ends. */
  readonly #gives = new Map<object, boolean>()

  constructor(modules: readonly TsirModule[]) {
    this.#decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
    for (const m of modules) for (const d of [...m.functions, ...m.constants]) this.#sources.set(d.id as string, d)
  }

  #initsOf(source: TsirFunction | TsirConst): Inits {
    const id = String(source.id)
    let own = this.#inits.get(id)
    if (own === undefined) {
      const found = new Map<string, TsirExpr>()
      const visitor = { stmt: (s: TsirStmt) => void (s.k === "let" && !s.mutable && s.init !== null && s.init !== undefined && found.set(String(s.id), s.init)) }
      const body = bodyOf(source)
      if (isBlock(body)) walkStmts(body, visitor)
      else walkExpr(body, visitor)
      this.#inits.set(id, (own = found))
    }
    return own
  }

  /** The functions that must each give `undefined` for all of `asked` to be known: every value of type `void` to be `undefined`, and
   * every function to give it. `undefined`: one of them is not known, whatever the functions give. */
  #needs(asked: readonly Asked[]): readonly Giver[] | undefined {
    const givers: Giver[] = []
    const asks = new Map(asked.map((ask) => [ask.expr, ask]))
    const ask = (expr: TsirExpr, inits: Inits, gives: boolean): void => {
      if (!asks.has(expr)) asks.set(expr, { expr, inits, gives })
    }
    /** Asks for what `id` names, a function; false: the program does not say. */
    const askNamed = (id: string, inits: Inits): boolean => {
      const local = inits.get(id)
      const source = local === undefined ? this.#sources.get(id) : undefined
      if (local !== undefined) ask(local, inits, true)
      else if (source === undefined) return false
      else if ("params" in source) givers.push(this.#giver(source))
      else ask(source.value, this.#initsOf(source), true)
      return true
    }
    const askValue = (expr: TsirExpr, inits: Inits): boolean => {
      if (expr.k === "call") return askNamed(String(expr.callee), inits)
      // The one member of the library that gives nothing and that the front end lets a program read.
      if (expr.k === "libCall" || expr.k === "extCall") return builtinCallOf(expr)?.ref.member === "forEach"
      const init = expr.k === "var" ? inits.get(String(expr.ref)) : undefined
      if (init !== undefined) ask(init, inits, false)
      return init !== undefined
    }
    // A map gives what is added while it is walked.
    for (const { expr, inits, gives } of asks.values()) {
      const type = gives ? undefined : unaliased(expr.type, this.#decls).k
      if (type === "undef") continue
      if (type !== undefined && type !== "void") return undefined
      if (expr.k === "cond") {
        ask(expr.then, inits, gives)
        ask(expr.else, inits, gives)
      } else if (expr.k === "assumeCast") ask(expr.arg, inits, gives)
      else if (gives && expr.k === "lambda") givers.push({ fn: expr, body: expr.body, inits: () => inits })
      else if (gives ? expr.k !== "var" || !askNamed(String(expr.ref), inits) : !askValue(expr, inits)) return undefined
    }
    return givers
  }

  #giver(fn: TsirFunction): Giver {
    return { fn, body: fn.body, inits: () => this.#initsOf(fn) }
  }

  /** Does each of `needed` give `undefined` whenever it ends? `undefined`: no. What the functions of the program give is the greatest
   * answer that agrees with every `return`: one that gives what itself or another one gives adds no other value. A function is decided
   * once, together with all it can reach that has no answer yet, so functions that call each other need no order, and a chain no stack. */
  #allGive(needed: readonly Giver[] | undefined): boolean {
    if (needed === undefined) return false
    const reached: Giver[] = needed.filter((giver) => !this.#gives.has(giver.fn))
    const askers = new Map<object, object[]>()
    const failed: object[] = []
    for (const { fn, body, inits } of reached) {
      if (this.#gives.has(fn)) continue
      this.#gives.set(fn, true)
      const values = isBlock(body) ? returnsOf(body).filter((value) => value !== null) : [body as TsirExpr]
      const on = this.#needs(values.map((expr) => ({ expr, inits: inits(), gives: false })))
      if (on === undefined) failed.push(fn)
      else for (const giver of on) {
        if (this.#gives.get(giver.fn) === false) failed.push(fn)
        reached.push(giver)
        const by = askers.get(giver.fn)
        if (by === undefined) askers.set(giver.fn, [fn])
        else by.push(fn)
      }
    }
    for (let fn = failed.pop(); fn !== undefined; fn = failed.pop()) {
      if (this.#gives.get(fn) === false) continue
      this.#gives.set(fn, false)
      for (const asker of askers.get(fn) ?? []) failed.push(asker)
    }
    return needed.every((giver) => this.#gives.get(giver.fn))
  }

  /** Is the value of `expr`, of type `void`, known to be `undefined`? */
  #isUndefined(expr: TsirExpr, inits: Inits): boolean {
    return this.#allGive(this.#needs([{ expr, inits, gives: false }]))
  }

  /** Is `expr` a function known to give `undefined`: a literal, or a name of one? */
  #isClosed(expr: TsirExpr, inits: Inits): boolean {
    return this.#allGive(this.#needs([{ expr, inits, gives: true }]))
  }

  /** `type`, the type of `expr`, with `undefined` for a `void` it is, or gives as a function, that is known to be `undefined`. */
  #known(type: TsirType, expr: TsirExpr, inits: Inits): TsirType {
    const own = unaliased(type, this.#decls)
    if (own.k === "void") return this.#isUndefined(expr, inits) ? { k: "undef" } : type
    if (own.k !== "fn" || unaliased(own.result, this.#decls).k !== "void" || !this.#isClosed(expr, inits)) return type
    return { ...own, result: { k: "undef" } }
  }

  /** `expr`, of a type that {@link #known} changed to `type`. Each function literal it may be gives `undefined` too, and keeps its own
   * parameters: it may take fewer than its place says, or wider ones, and the flow into the place converts it. */
  #retyped(expr: TsirExpr, type: TsirType): TsirExpr {
    if (expr.type === type) return expr
    if (expr.k === "lambda") {
      const own = unaliased(expr.type, this.#decls)
      return (own.k === "fn" ? { ...expr, type: { ...own, result: { k: "undef" } } } : expr) as TsirExpr
    }
    if (expr.k === "cond") return { ...expr, type, then: this.#retyped(expr.then, type), else: this.#retyped(expr.else, type) }
    if (expr.k === "assumeCast") return { ...expr, type, to: type, arg: this.#retyped(expr.arg, type) }
    return expr
  }

  /** `node` with each expression in it, and each immutable local, typed by what is known. A function literal that
   * neither a name nor the library holds keeps the type of its place: it is a function of result `void` there. */
  #typed<T>(node: T, inits: Inits): T {
    if (node === null || typeof node !== "object") return node
    if (Array.isArray(node)) {
      const items = node.map((item: unknown) => this.#typed(item, inits))
      return items.every((item, i) => item === node[i]) ? node : (items as T)
    }
    return this.#retypedAt(withChildren(node, NO_EXPRESSION, (child) => this.#typed(child, inits)) as unknown as TsirExpr | TsirStmt, inits) as unknown as T
  }

  /** `at`, whose parts are typed, with its own type. */
  #retypedAt(at: TsirExpr | TsirStmt, inits: Inits): TsirExpr | TsirStmt {
    switch (at.k) {
      case "let": {
        if (at.mutable || at.init === null || at.init === undefined) return at
        const type = this.#known(at.type, at.init, inits)
        return type === at.type ? at : { ...at, type, init: this.#retyped(at.init, type) }
      }
      case "var": case "call": {
        const type = this.#known(at.type, at, inits)
        return type === at.type ? at : { ...at, type }
      }
      case "libCall": case "extCall": {
        const type = this.#known(at.type, at, inits)
        // The library reads what a function it is given answers (`xs.some(() => noop())`).
        const args = at.args.map((arg) => this.#retyped(arg, this.#known(arg.type, arg, inits)))
        return type === at.type && args.every((arg, i) => arg === at.args[i]) ? at : { ...at, type, args }
      }
      case "cond": case "assumeCast":
        return this.#retyped(at, this.#known(at.type, at, inits))
      default:
        return at
    }
  }

  fn(fn: TsirFunction): TsirFunction {
    const body = this.#typed(fn.body, this.#initsOf(fn))
    const known = unaliased(fn.result, this.#decls).k === "void" && this.#allGive([this.#giver(fn)])
    return known ? { ...fn, body, result: { k: "undef" } } : body === fn.body ? fn : { ...fn, body }
  }

  constant(constant: TsirConst): TsirConst {
    const inits = this.#initsOf(constant)
    const type = this.#known(constant.type, constant.value, inits)
    const value = this.#typed(constant.value, inits)
    return value === constant.value && type === constant.type ? constant : { ...constant, value, type }
  }
}

/** `modules`, one program, with `undefined` as the type of each `void` that is known to be `undefined`. */
export function atKnownVoids(modules: readonly TsirModule[]): readonly TsirModule[] {
  const known = new KnownVoids(modules)
  return modules.map((module) => {
    const [functions, constants] = [module.functions.map((fn) => known.fn(fn)), module.constants.map((c) => known.constant(c))]
    const same = functions.every((fn, i) => fn === module.functions[i]) && constants.every((c, i) => c === module.constants[i])
    return same ? module : { ...module, functions, constants }
  })
}

/** Is there a `void` in a value of type `type`? */
export function holdsVoid(type: TsirType, decls: Decls): boolean {
  const met = new Set<object | string>()
  // What waits is in a list, so a chain of declarations may be as long as the program is.
  const open = [type]
  for (let at = open.pop(); at !== undefined; at = open.pop()) {
    if (metAgain(at, met)) continue
    if (at.k === "void") return true
    if (at.k === "array" || at.k === "set") open.push(at.elem)
    else if (at.k === "tuple") pushAll(open, at.elems)
    else if (at.k === "option") open.push(at.some)
    else if (at.k === "map") open.push(at.value)
    if (at.k !== "ref" || met.has(at.decl)) continue
    met.add(at.decl)
    const resolved = typeTable(decls).resolve(at)
    if (resolved.k === "type") open.push(resolved.ty)
    if (resolved.k !== "decl") continue
    const { decl } = resolved
    if (decl.k === "record") pushAll(open, decl.fields.map((f) => f.type))
    else if (decl.k === "typeofUnion") pushAll(open, decl.members)
    else if (decl.k === "union") pushAll(open, decl.variants.map((v): TsirType => ({ k: "ref", decl: v.record })))
  }
  return false
}

/** What is wrong with the read of a `void`, for a refusal. */
export const VOID_READ = "a value of type `void` is read, and it may be any value: a function that gives one may stand where a function of result `void` is asked for. Drop it, or give the function the type of what it gives (`undefined` for nothing)"

/** Refuses `source` where an operator reads a `void`. */
export function refuseVoidReads(source: TsirFunction | TsirConst, decls: Decls): void {
  const types = typeTable(decls)
  const refuseAt = (e: TsirExpr): never => refuse("TSL-E500", `at ${e.span.line}:${e.span.column}: ${VOID_READ}`)
  const isVoid = (type: TsirType): boolean => unaliased(type, decls).k === "void"
  const read = (e: TsirExpr | null | undefined): void => {
    // A node the translator synthesises carries no recorded type.
    if (e !== null && e !== undefined && (e as { readonly type?: TsirType }).type !== undefined && isVoid(e.type)) refuseAt(e)
  }
  const visitor = {
    expr: (e: TsirExpr): void => {
      switch (e.k) {
        case "cond":
          return read(e.test)
        case "logic":
          return read(e.l)
        // What these hold lands somewhere: a flow site converts it.
        case "call": case "object": case "spreadUpdate": case "spreadMerge": case "array": case "lambda": case "assumeCast": case "yieldStar":
          return
        case "libCall": case "extCall":
          return readsVoid(e, types) ? refuseAt(e) : undefined
        default:
          for (const part of exprParts(e)) if (!isBlock(part)) read(part as TsirExpr)
      }
    },
  }
  const body = bodyOf(source)
  if (isBlock(body)) walkStmts(body, visitor)
  else walkExpr(body, visitor)
}
