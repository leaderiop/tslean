import { exprParts, typeTable, unaliased, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { TsirConst, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { builtinCallOf, readsVoid } from "@ts-lean/tsir/builtins"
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
  /** Whether each function of the program, and each function literal, gives `undefined` whenever it ends. One being decided gives it: a call of
   * itself adds no other value. */
  readonly #closed = new Map<unknown, boolean>()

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

  /** Is the value of `expr`, of type `void`, known to be `undefined`? */
  #isUndefined(expr: TsirExpr, inits: Inits): boolean {
    const type = unaliased(expr.type, this.#decls)
    if (type.k !== "void") return type.k === "undef"
    switch (expr.k) {
      case "var": {
        const init = inits.get(String(expr.ref))
        return init !== undefined && this.#isUndefined(init, inits)
      }
      case "call":
        return this.#givesUndefined(String(expr.callee), inits)
      case "libCall":
      case "extCall":
        // The one member of the library that gives nothing and that the front end lets a program read.
        return builtinCallOf(expr)?.ref.member === "forEach"
      case "cond":
        return this.#isUndefined(expr.then, inits) && this.#isUndefined(expr.else, inits)
      case "assumeCast":
        return this.#isUndefined(expr.arg, inits)
      default:
        return false
    }
  }

  /** Does the function that `id` names give `undefined` whenever it ends? */
  #givesUndefined(id: string, inits: Inits): boolean {
    const local = inits.get(id)
    if (local !== undefined) return this.#isClosed(local, inits)
    const source = this.#sources.get(id)
    if (source === undefined) return false
    if (!("params" in source)) return this.#isClosed(source.value, this.#initsOf(source))
    return this.#decide(id, () => returnsOf(source.body).every((value) => value === null || this.#isUndefined(value, this.#initsOf(source))))
  }

  #decide(key: unknown, decide: () => boolean): boolean {
    const known = this.#closed.get(key)
    if (known !== undefined) return known
    this.#closed.set(key, true)
    const decided = this.#closed.size
    const closed = decide()
    // What was decided meanwhile may have taken this one for closed.
    if (!closed) for (const [other, was] of [...this.#closed].slice(decided)) if (was) this.#closed.delete(other)
    this.#closed.set(key, closed)
    return closed
  }

  /** Is `expr` a function known to give `undefined`: a literal, or a name of one? */
  #isClosed(expr: TsirExpr, inits: Inits): boolean {
    if (expr.k === "var") return this.#givesUndefined(String(expr.ref), inits)
    if (expr.k === "cond") return this.#isClosed(expr.then, inits) && this.#isClosed(expr.else, inits)
    if (expr.k === "assumeCast") return this.#isClosed(expr.arg, inits)
    if (expr.k !== "lambda") return false
    const { body } = expr
    return this.#decide(expr, () => (isBlock(body) ? returnsOf(body).every((value) => value === null || this.#isUndefined(value, inits)) : this.#isUndefined(body as TsirExpr, inits)))
  }

  /** `type`, the type of `expr`, with `undefined` for a `void` it is, or gives as a function, that is known to be `undefined`. */
  #known(type: TsirType, expr: TsirExpr, inits: Inits): TsirType {
    const own = unaliased(type, this.#decls)
    if (own.k === "void") return this.#isUndefined(expr, inits) ? { k: "undef" } : type
    if (own.k !== "fn" || unaliased(own.result, this.#decls).k !== "void" || !this.#isClosed(expr, inits)) return type
    return { ...own, result: { k: "undef" } }
  }

  /** `expr`, of a type that {@link #known} changed to `type`, with that type for each function literal it may be. */
  #retyped(expr: TsirExpr, type: TsirType): TsirExpr {
    if (expr.type === type) return expr
    if (expr.k === "lambda") return { ...expr, type } as TsirExpr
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
    const changed: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(node)) {
      if (NO_EXPRESSION.has(key)) continue
      const own = this.#typed(value as unknown, inits)
      if (own !== value) changed[key] = own
    }
    const at = { ...node, ...changed } as unknown as TsirExpr | TsirStmt
    switch (at.k) {
      case "let": {
        if (at.mutable || at.init === null || at.init === undefined) break
        const type = this.#known(at.type, at.init, inits)
        if (type !== at.type) Object.assign(changed, { type, init: this.#retyped(at.init, type) })
        break
      }
      case "var": case "call": {
        const type = this.#known(at.type, at, inits)
        if (type !== at.type) changed.type = type
        break
      }
      case "libCall": case "extCall": {
        const type = this.#known(at.type, at, inits)
        if (type !== at.type) changed.type = type
        // The library reads what a function it is given answers (`xs.some(() => noop())`).
        const args = at.args.map((arg) => this.#retyped(arg, this.#known(arg.type, arg, inits)))
        if (args.some((arg, i) => arg !== at.args[i])) changed.args = args
        break
      }
      case "cond": case "assumeCast": {
        const type = this.#known(at.type, at, inits)
        if (type !== at.type) return this.#retyped(at, type) as unknown as T
        break
      }
    }
    return Object.keys(changed).length === 0 ? node : { ...node, ...changed }
  }

  fn(fn: TsirFunction): TsirFunction {
    const body = this.#typed(fn.body, this.#initsOf(fn))
    const known = unaliased(fn.result, this.#decls).k === "void" && this.#givesUndefined(String(fn.id), new Map())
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
export function holdsVoid(type: TsirType, decls: Decls, seen: Set<string> = new Set()): boolean {
  const inside = (t: TsirType): boolean => holdsVoid(t, decls, seen)
  switch (type.k) {
    case "void":
      return true
    case "array": case "set":
      return inside(type.elem)
    case "tuple":
      return type.elems.some(inside)
    case "option":
      return inside(type.some)
    case "map":
      return inside(type.value)
    case "ref": {
      if (seen.has(type.decl)) return false
      seen.add(type.decl)
      const resolved = typeTable(decls).resolve(type)
      if (resolved.k === "type") return inside(resolved.ty)
      if (resolved.k !== "decl") return false
      const { decl } = resolved
      if (decl.k === "record") return decl.fields.some((f) => inside(f.type))
      if (decl.k === "typeofUnion") return decl.members.some(inside)
      return decl.k === "union" && decl.variants.some((v) => inside({ k: "ref", decl: v.record }))
    }
    default:
      return false
  }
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
