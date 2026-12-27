/** Which objects of a program code outside it can reach (T-P6-302; EL-COMP-007 §9).
 *
 * An object is KEPT only when every use of it is a use that provably keeps it: a read of a property or an element whose value cannot be
 * written, a test, a comparison, an argument whose parameter is kept, or an operand of a modelled built-in that neither returns nor
 * calls anything with it. Any other use leads somewhere: into a local, into what a body answers, into the value the expression around
 * it makes, or to {@link OUT}, code the program does not show. An expression that no rule names hands every part on, and a call that no
 * rule names gives its operands to `OUT`, so a use forgotten here is an entry too many and never one too few.
 *
 * The uses are edges between places, and an object is given away exactly when a way leads from its place to `OUT`. What a parameter of a
 * function can reach is found once ({@link Reach.#ends}) and used at each call of it; a function that calls itself adds nothing that no
 * other way gives, so the search is run until nothing is added. */
import { exprParts, placeExprs, type Place, type TsirConst, type TsirExpr, type TsirFunction, type TsirParam, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { calledOperands, type Body, type FunctionSources, type LibraryApplications, type Scope, type Source } from "./external-reads.ts"
import { valueShape, writeCallOf } from "./value-sources.ts"

type Decl = TsirFunction | TsirConst
type Call = Extract<TsirExpr, { readonly k: "call" }>
type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

/** What the search asks of the types: whether a value of one is, or holds, an object that can be written, or a function. */
export interface Carriers {
  readonly carries: (type: TsirType) => boolean
  /** Whether an object of the type can hold such a value. */
  readonly holds: (type: TsirType) => boolean
}

interface Edge {
  readonly to: Node
  /** The body the use is in; `null` for one a function of the program makes after the call that gives it the object. */
  readonly body: Body | null
  /** How the object gets out, on an edge to {@link OUT}. */
  readonly how?: string
}
/** A place an object can be in. */
class Node {
  readonly out: Edge[] = []
  readonly in: Node[] = []
  readonly #to = new Map<Node, Set<Body | null>>()
  /** Another name of the object is outside: a parameter, a module constant, or a value code outside made. */
  readonly foreign: boolean
  constructor(foreign = false) {
    this.foreign = foreign
  }
  /** Whether the edge is new. */
  add(edge: Edge): boolean {
    const bodies = this.#to.get(edge.to) ?? new Set()
    if (bodies.has(edge.body)) return false
    this.#to.set(edge.to, bodies.add(edge.body))
    this.out.push(edge)
    edge.to.in.push(this)
    return true
  }
}

/** Where a way from a parameter ends, for the calls of the function. `late`: on a way through a body that runs after the call. */
interface End {
  readonly to: Node
  readonly late: boolean
  readonly how?: string
}
/** The operand a function gives to its own parameter `of`, at the position `at` (`null`: at any). */
interface HandOver {
  readonly decl: string
  readonly of: number
  readonly at: number | null
}
interface Within {
  readonly decl: Decl
  readonly scope: Scope
  readonly body: Body
}

const gives = (decl: Decl): string => `\`${decl.name}\` gives it to code outside the program`

/** How an object that a declaration built gets out: handed over by the body that built it or answered as that body ends (`own`), or by
 * another body, which can run at any later time (`late`). */
export type Given = "own" | "late"

export class Reach {
  readonly #library: LibraryApplications
  readonly #origins: FunctionSources
  readonly #types: Carriers
  readonly #decls: ReadonlyMap<string, Decl>
  readonly #out = new Node()
  /** An object code outside made. */
  readonly #foreign = new Node(true)
  readonly #places = new Map<string, Node>()
  readonly #answers = new Map<Body, Node>()
  readonly #handOvers = new Map<string, Node>()
  readonly #handOverOf = new Map<Node, HandOver>()
  /** The functions code no call shows can call. */
  readonly #open = new Set<string>()
  readonly #params = new Map<Body, { readonly nodes: readonly Node[]; readonly params: readonly TsirParam[] }>()
  readonly #declOf = new Map<Body, string>()
  /** The uses whose edges depend on what a parameter reaches: each adds the edges it can, and says whether one was new. */
  readonly #calls: (() => boolean)[] = []
  #known = new Map<Node, readonly End[]>()

  /** `byName`: the declarations code outside reaches by their name. */
  constructor(decls: ReadonlyMap<string, Decl>, byName: Iterable<string>, origins: FunctionSources, library: LibraryApplications, types: Carriers) {
    this.#decls = decls
    this.#origins = origins
    this.#library = library
    this.#types = types
    for (const decl of decls.values()) if ("body" in decl) {
      this.#declOf.set(decl.body, decl.id)
      this.#params.set(decl.body, { params: decl.params, nodes: decl.params.map((p) => this.#place(decl.id, p.id, true)) })
    }
    for (const decl of decls.values()) {
      const scope = origins.scopeOf(decl)
      if ("body" in decl) this.#stmts(decl.body, { decl, scope, body: decl.body })
      else this.#visit(decl.value, this.#constant(decl.id), { decl, scope, body: decl.value })
    }
    for (const id of byName) {
      const decl = decls.get(id)!
      if ("body" in decl) this.#anyone(decl, this.#out)
      else this.#constant(id).add({ to: this.#out, body: null, how: gives(decl) })
    }
    // Each round goes the other way: a chain of calls is known after two of them, whichever end of it is written first.
    for (let grown = true; grown; this.#calls.reverse()) {
      this.#known = new Map()
      grown = false
      for (const call of this.#calls) if (call()) grown = true
    }
  }

  /** How code outside gets the object of a module constant, or `undefined` when nothing gives it away. */
  constant(id: string): string | undefined {
    return this.#ends(this.#constant(id)).find((end) => end.to === this.#out)?.how
  }

  /** How the object of a local that `body` built gets out, or `undefined`. */
  local(owner: string, id: string, body: Body): Given | undefined {
    const ends = this.#ends(this.#place(owner, id), body)
    return ends.length === 0 ? undefined : ends.some((end) => end.late) ? "late" : "own"
  }

  /* ---------------- places ---------------- */

  #place(owner: string, id: string, foreign = false): Node {
    const key = `${owner} ${id}`
    const known = this.#places.get(key)
    if (known !== undefined) return known
    const node = new Node(foreign)
    this.#places.set(key, node)
    return node
  }
  #constant(id: string): Node {
    return this.#place("", id, true)
  }
  #answer(body: Body): Node {
    const known = this.#answers.get(body)
    if (known !== undefined) return known
    const node = new Node()
    this.#answers.set(body, node)
    return node
  }
  #handOver(over: HandOver): Node {
    const key = `${over.decl} ${over.of} ${over.at}`
    const known = this.#handOvers.get(key)
    if (known !== undefined) return known
    const node = new Node()
    this.#handOvers.set(key, node)
    this.#handOverOf.set(node, over)
    if (this.#open.has(over.decl)) this.#toAnyone(node, over.decl)
    return node
  }

  /** The ways that lead from `start`, up to code outside and, for an object of `body`, to what it answers and to a function that a
   * declaration is given, which each call of it knows. */
  #ends(start: Node, body?: Body): readonly End[] {
    const known = this.#known.get(start)
    if (known !== undefined) return known
    const answer = body === undefined ? undefined : this.#answer(body)
    const ends: End[] = []
    const seen = [new Set<Node>(), new Set<Node>()]
    const next: { readonly node: Node; readonly late: boolean }[] = [{ node: start, late: false }]
    seen[0]!.add(start)
    for (const { node, late } of next) for (const edge of node.out) {
      const after = late || edge.body !== body
      if (seen[Number(after)]!.has(edge.to)) continue
      seen[Number(after)]!.add(edge.to)
      if (edge.to === this.#out) ends.push({ to: edge.to, late: after, how: edge.how! })
      else if (edge.to === answer || (body !== undefined && this.#handOverOf.has(edge.to))) ends.push({ to: edge.to, late: after })
      else next.push({ node: edge.to, late: after })
    }
    this.#known.set(start, ends)
    return ends
  }

  /* ---------------- uses ---------------- */

  #giveOut(from: Node, does: string, { decl, body }: Within): boolean {
    return from.add({ to: this.#out, body, how: `\`${decl.name}\` ${does}` })
  }

  /** Code no call in the program shows can call `decl`, and has what `to` has. */
  #anyone(decl: TsirFunction, to: Node): void {
    this.#answer(decl.body).add({ to, body: null, ...(to === this.#out ? { how: gives(decl) } : {}) })
    // Its function parameters are any function: what it hands to one, at any position, leaves.
    this.#open.add(decl.id)
    for (const [node, over] of this.#handOverOf) if (over.decl === decl.id) this.#toAnyone(node, decl.id)
  }
  #toAnyone(node: Node, decl: string): void {
    node.add({ to: this.#out, body: null, how: `\`${this.#decls.get(decl)!.name}\` ${HANDS}` })
  }

  /** `value` is written into the object `into` holds, or into one that holds it: every name of that object holds it now. */
  #store(value: Node, into: Node, at: Within): void {
    this.#calls.push(() => {
      let grown = false
      const seen = new Set([into])
      for (const node of seen) {
        if (node.foreign) grown = this.#giveOut(value, "writes it into an object that another name can reach", at) || grown
        else grown = value.add({ to: node, body: at.body }) || grown
        for (const from of node.in) if (from !== value) seen.add(from)
      }
      return grown
    })
  }

  /** The parameters of `source` that the operand at `at` becomes. */
  #becomes(source: Exclude<Source, "unknown">, at: number | null): readonly Node[] {
    const { nodes, params } = this.#params.get(source.body) ?? { nodes: [], params: [] }
    if (at === null) return nodes
    const last = params.length - 1
    return at < last || params[last]?.rest !== true ? nodes.slice(at, at + 1) : nodes.slice(last)
  }

  /** `value` is the operand at `at` of a call of `source`, whose result is in `result`. `args`: the operands of the call. */
  #enter(value: Node, source: Source, at: number | null, result: Node | null, args: readonly TsirExpr[] | null, within: Within): boolean {
    if (source === "unknown") return this.#giveOut(value, HANDS, within)
    let grown = false
    const add = (end: End): void => {
      const body = end.late ? null : within.body
      if (end.to === this.#answers.get(source.body)) {
        if (result !== null) grown = value.add({ to: result, body }) || grown
        return
      }
      const over = this.#handOverOf.get(end.to)
      if (args !== null && over !== undefined && over.decl === this.#declOf.get(source.body)) grown = this.#handTo(value, over, args, within) || grown
      else grown = value.add({ to: end.to, body, ...(end.how === undefined ? {} : { how: end.how }) }) || grown
    }
    for (const param of this.#becomes(source, at)) this.#ends(param, source.body).forEach(add)
    return grown
  }
  /** A call with the operands `args` gives `value` to the function it hands over at `over.of`. What that one answers is in the call. */
  #handTo(value: Node, over: HandOver, args: readonly TsirExpr[], within: Within): boolean {
    const fn = args[over.of]
    const param = fn === undefined ? undefined : this.#paramOf(fn, within)
    if (param !== undefined) return value.add({ to: this.#handOver({ decl: within.decl.id, of: param, at: over.at }), body: within.body })
    return (fn === undefined ? orUnknown([]) : this.#sources(fn, within)).map((source) => this.#enter(value, source, over.at, null, null, within)).includes(true)
  }
  #sources(fn: TsirExpr, { scope }: Within): readonly Source[] {
    return orUnknown(this.#origins.of(fn, scope))
  }
  /** The parameter of its declaration a function value is. */
  #paramOf(value: TsirExpr, within: Within): number | undefined {
    return value.k === "var" ? this.#paramNamed(value.ref, within) : undefined
  }
  #paramNamed(ref: string, { decl, scope }: Within): number | undefined {
    const i = !("body" in decl) || scope.bindings.has(ref) ? -1 : decl.params.findIndex((p) => p.id === ref)
    return i < 0 ? undefined : i
  }

  #stmts(statements: readonly TsirStmt[], at: Within): void {
    for (const s of statements) this.#stmt(s, at)
  }
  #stmt(s: TsirStmt, at: Within): void {
    const local = (id: string): Node => this.#place(at.decl.id, id)
    switch (s.k) {
      case "let":
        if (s.init !== null) this.#visit(s.init, local(s.id), at)
        return
      case "assign": {
        for (const index of placeExprs(s.target)) this.#visit(index, null, at)
        const base = baseOfPlace(s.target)
        if (s.target.k === "local") return this.#visit(s.value, local(base), at)
        const value = new Node()
        this.#visit(s.value, value, at)
        return this.#store(value, local(base), at)
      }
      case "expr":
        return this.#visit(s.expr, null, at)
      case "if":
        this.#visit(s.cond, null, at)
        this.#stmts(s.then, at)
        return this.#stmts(s.else, at)
      case "switch":
        this.#visit(s.scrutinee, null, at)
        for (const one of s.cases) this.#stmts(one.body, at)
        return this.#stmts(s.default ?? [], at)
      case "forOf":
        this.#visit(s.iterable, local(s.binding), at)
        return this.#stmts(s.body, at)
      case "loop":
        this.#stmts(s.init, at)
        if (s.cond !== null) this.#visit(s.cond, null, at)
        this.#stmts(s.update, at)
        return this.#stmts(s.body, at)
      case "return":
        if (s.value !== null) this.#visit(s.value, this.#answer(at.body), at)
        return
      case "throw": {
        const thrown = new Node()
        this.#visit(s.value, thrown, at)
        this.#giveOut(thrown, "throws it", at)
        return
      }
      case "break":
      case "continue":
        return
      case "try":
        this.#stmts(s.body, at)
        if (s.catchBinding !== null) this.#foreign.add({ to: local(s.catchBinding), body: at.body })
        this.#stmts(s.handler ?? [], at)
        return this.#stmts(s.finalizer ?? [], at)
      case "genBlock":
        return this.#stmts(s.body, at)
    }
  }

  /** `expr` is evaluated in `at`, and its value goes to `sink`; `null`: it is only looked at. */
  #visit(expr: TsirExpr, sink: Node | null, at: Within): void {
    const to = sink !== null && this.#types.carries(expr.type) ? sink : null
    const edge = (from: Node): void => void (to !== null && from.add({ to, body: at.body }))
    const look = (parts: readonly TsirExpr[]): void => parts.forEach((part) => this.#visit(part, null, at))
    const keep = (parts: readonly TsirExpr[]): void => parts.forEach((part) => this.#visit(part, to, at))
    switch (expr.k) {
      case "lit":
        return
      case "libConst":
        return edge(this.#foreign)
      case "var": {
        const decl = this.#decls.get(expr.ref)
        if (decl === undefined) return edge(this.#place(at.decl.id, expr.ref))
        if (!("body" in decl)) return edge(this.#constant(decl.id))
        if (to !== null) this.#anyone(decl, to)
        return
      }
      case "field":
        return keep([expr.obj])
      case "index":
        look([expr.index])
        return keep([expr.arr])
      case "num":
        return look(expr.args)
      case "strConcat":
        return look(expr.parts)
      case "eq":
      case "rel":
        return look([expr.l, expr.r])
      case "not":
      case "typeTest":
        return look([expr.arg])
      case "logic":
        return keep([expr.l, expr.r])
      case "cond":
        look([expr.test])
        return keep([expr.then, expr.else])
      case "assumeCast":
        return this.#visit(expr.arg, sink, at)
      case "object":
        return keep(expr.fields.map((field) => field.value))
      case "spreadUpdate":
      case "spreadMerge":
      case "array":
        // A copy of a list or a record of primitives shares nothing with it.
        return (this.#types.holds(expr.type) ? keep : look)(exprParts(expr) as readonly TsirExpr[])
      case "lambda": {
        this.#params.set(expr.body, { params: expr.params, nodes: expr.params.map((p) => this.#place(at.decl.id, p.id, true)) })
        const inside = { ...at, body: expr.body }
        if (Array.isArray(expr.body)) this.#stmts(expr.body as readonly TsirStmt[], inside)
        else this.#visit(expr.body as TsirExpr, this.#answer(expr.body), inside)
        if (sink !== null) this.#answer(expr.body).add({ to: sink, body: at.body })
        return
      }
      case "yieldStar":
        edge(this.#foreign)
        return keep([expr.arg])
      case "call":
        return this.#call(expr, to, at)
      case "libCall":
      case "extCall":
        return this.#libraryCall(expr, to, at)
    }
  }

  #operands(operands: readonly TsirExpr[], at: Within): readonly Node[] {
    return operands.map((operand) => {
      const node = new Node()
      this.#visit(operand, node, at)
      return node
    })
  }

  #call(expr: Call, to: Node | null, at: Within): void {
    const args = this.#operands(expr.args, at)
    const result = (from: Node): void => void (to !== null && from.add({ to, body: at.body }))
    const callee = this.#decls.get(expr.callee)
    // What a function value answers is in the value.
    if (callee === undefined) result(this.#place(at.decl.id, expr.callee))
    else result("body" in callee ? this.#answer(callee.body) : this.#constant(callee.id))
    const param = this.#paramNamed(expr.callee, at)
    if (param !== undefined) {
      return args.forEach((arg, i) => {
        result(arg)
        arg.add({ to: this.#handOver({ decl: at.decl.id, of: param, at: i }), body: at.body })
      })
    }
    for (const source of orUnknown(this.#origins.ofName(expr.callee, at.scope))) {
      if (source === "unknown") result(this.#foreign)
      else this.#hands(source, expr.args, at)
      args.forEach((arg, i) => void this.#calls.push(() => this.#enter(arg, source, i, to, expr.args, at)))
    }
  }
  /** A call of a function of the program hands over functions: what the callee gives to its parameter, it gives to them. */
  #hands(source: Exclude<Source, "unknown">, args: readonly TsirExpr[], at: Within): void {
    const decl = this.#declOf.get(source.body)
    if (decl === undefined) return
    this.#calls.push(() => {
      let grown = false
      for (const [node, over] of [...this.#handOverOf]) if (over.decl === decl) grown = this.#handTo(node, over, args, at) || grown
      return grown
    })
  }

  #libraryCall(expr: LibraryCall, to: Node | null, at: Within): void {
    const operands = [...(expr.receiver === undefined || expr.receiver === null ? [] : [expr.receiver]), ...expr.args]
    const nodes = this.#operands(operands, at)
    const builtin = builtinCallOf(expr)
    const adapted = expr.k === "libCall" ? this.#library.applied(expr) : undefined
    if (builtin === undefined && (adapted === undefined || "handler" in adapted)) nodes.forEach((node) => void this.#giveOut(node, "hands it to code the program does not show", at))
    // A new object that holds none of its operands, or cannot hold an object, shares nothing with them.
    const shape = valueShape(expr)
    const shares = !shape.allocates || (shape.sources.length > 0 && this.#types.holds(expr.type))
    const result = to !== null && shares ? to : null
    if (result !== null) nodes.forEach((node) => void node.add({ to: result, body: at.body }))
    if (to !== null && builtin === undefined) this.#foreign.add({ to, body: at.body })

    const written = writeCallOf(expr)?.operand
    const into = written === undefined || written === null ? -1 : operands.indexOf(written)
    if (into >= 0) nodes.forEach((node, i) => void (i !== into && this.#store(node, nodes[into]!, at)))

    // What a callback answers is in the callback, an operand. A member hands what it is given, and what its callbacks answer, to its callbacks, in any position.
    const called = calledOperands(expr, this.#origins).operands
    if (called.length === 0) return
    const handed = new Node()
    nodes.forEach((node) => void node.add({ to: handed, body: at.body }))
    for (const fn of called) {
      const param = this.#paramOf(fn, at)
      if (param !== undefined) handed.add({ to: this.#handOver({ decl: at.decl.id, of: param, at: null }), body: at.body })
      else for (const source of this.#sources(fn, at)) this.#calls.push(() => this.#enter(handed, source, null, null, null, at))
    }
  }
}

const HANDS = "hands it to a function the program does not show"
/** A function value with no source is one the program does not show. */
const orUnknown = (sources: readonly Source[]): readonly Source[] => (sources.length === 0 ? ["unknown"] : sources)
/** The local a place is in. */
export const baseOfPlace = (place: Place): string => (place.k === "local" ? place.local : baseOfPlace(place.base))
