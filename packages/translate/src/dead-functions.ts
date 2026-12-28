import { addReaching, exprParts, placeExprs, pushAll, stmtParts, unaliased, walkExpr, walkStmts } from "@ts-lean/tsir"
import { constantBySpelling, formById } from "@ts-lean/tsir/builtins"
import type { TsirExpr, TsirFunction, TsirPart, TsirStmt, TsirType } from "@ts-lean/tsir"
import { backwardModeOf } from "./backward-mode.ts"
import { sameType } from "./held-types.ts"
import { withBlocks } from "./program.ts"
import type { EmitGroup, ProgramIndex } from "./program.ts"

/** The functions a body holds and never uses (T-P6-358).
 *
 * Lean defines a recursive function only where every use of it ends in a call, and a use is one in the emitted text. A local that
 * holds a function and is given another one before anything reads it is no use of the first in JavaScript, but the text would name
 * it: `let mut g := f`, the state a loop or a `try` hands on. So such a value is taken out of the body before the body is emitted,
 * and before `monotone.ts` reads it: the text has what the body has, and nothing predicts it.
 *
 * What a value does when it is made stays, in its place: `g = n > 1 ? pick(n) : f` leaves `if (n > 1) pick(n)`. A local that is
 * still named, because it holds another value later, starts at a function that does nothing ({@link inert}). Only values that can
 * reach a recursive function are taken out: any other is as good in Lean unused as used, and the text of a program stays close to its
 * source. */

type Live = ReadonlySet<string>
type Let = Extract<TsirStmt, { readonly k: "let" }>

const NONE: Live = new Set()
const NOTHING: ReadonlySet<TsirExpr> = new Set()

function union(sets: readonly Live[]): Live {
  const filled = sets.filter((s) => s.size > 0)
  return filled.length < 2 ? (filled[0] ?? NONE) : new Set(filled.flatMap((s) => [...s]))
}
function without(set: Live, id: string | null): Live {
  return id === null || !set.has(id) ? set : new Set([...set].filter((other) => other !== id))
}

/** The local an assignment writes to, or into. */
export function rootOf(s: Extract<TsirStmt, { readonly k: "assign" }>): string {
  let place = s.target
  while (place.k !== "local") place = place.base
  return String(place.local)
}

/** Whether `part` has the local `id`: a read or a call of it. (An assignment that stays has one behind it.) */
function names(part: TsirPart, id: string): boolean {
  if (Array.isArray(part)) return (part as readonly TsirStmt[]).some((s) => stmtParts(s).some((inner) => names(inner, id)))
  const e = part as TsirExpr
  return (e.k === "var" && String(e.ref) === id) || (e.k === "call" && String(e.callee) === id) || exprParts(e).some((inner) => names(inner, id))
}

/** Every name `e` reads or calls. */
function namedIn(e: TsirExpr): ReadonlySet<string> {
  const found = new Set<string>()
  walkExpr(e, {
    expr: (inner) => {
      if (inner.k === "var") found.add(String(inner.ref))
      else if (inner.k === "call") found.add(String(inner.callee))
    },
  })
  return found
}

/** Where control goes from a statement, by what is read there. */
interface Exits {
  readonly targets: readonly { readonly label: string | null; readonly loop: boolean; readonly after: Live; readonly next: Live }[]
  readonly returned: Live
  readonly thrown: Live
}

/** What a type written out holds, not looking into a declaration it names: a function, and the declarations. (Not in a map: what makes one is
 * a call, which is given the function and is not taken out.) */
function heldIn(types: readonly TsirType[]): { readonly fn: boolean; readonly decls: ReadonlySet<string> } {
  const met = new Set<TsirType>()
  const decls = new Set<string>()
  const open = [...types]
  for (let t = open.pop(); t !== undefined; t = open.pop()) {
    if (met.has(t)) continue
    met.add(t)
    if (t.k === "fn") return { fn: true, decls }
    if (t.k === "ref") decls.add(t.decl)
    else if (t.k === "option") open.push(t.some)
    else if (t.k === "array" || t.k === "set") open.push(t.elem)
    else if (t.k === "tuple") pushAll(open, t.elems)
  }
  return { fn: false, decls }
}

const groupsOf = new WeakMap<readonly EmitGroup[], ReadonlyMap<string, readonly string[]>>()

/** The members of the recursive group of each function of a module that is in one. */
function recursiveGroups(program: ProgramIndex, module: string): ReadonlyMap<string, readonly string[]> {
  const order = program.emitOrder(module)
  let known = groupsOf.get(order)
  if (known === undefined) groupsOf.set(order, (known = new Map(order.filter((g) => g.recursive).flatMap((g) => g.members.map((id) => [id, g.members] as const)))))
  return known
}

const holdingDecls = new WeakMap<ProgramIndex, ReadonlySet<string>>()

/** The declarations of the program a value of which can hold a function, found once: each parameter and each local asks (T-P6-484). */
function declsWithFunctions(program: ProgramIndex): ReadonlySet<string> {
  let known = holdingDecls.get(program)
  if (known === undefined) {
    const held = new Map([...program.facts.types].map(([id, decl]) => [String(id), heldIn(
      decl.k === "record" ? decl.fields.map((f) => f.type)
      : decl.k === "union" ? decl.variants.map((v): TsirType => ({ k: "ref", decl: v.record }))
      : decl.k === "alias" ? [decl.target] : [],
    )] as const))
    known = addReaching(new Set([...held].filter(([, { fn }]) => fn).map(([id]) => id)), held.keys(), (id) => held.get(id)!.decls)
    holdingDecls.set(program, known)
  }
  return known
}

/** Whether a value of the type can hold a function, in a record or a union too. */
function holdsFunction(type: TsirType, program: ProgramIndex): boolean {
  const { fn, decls } = heldIn([type])
  return fn || !decls.isDisjointFrom(declsWithFunctions(program))
}

class DeadFunctions {
  readonly #program: ProgramIndex
  /** The operands whose value the text does not have (`DeclarationScope.unread`). */
  readonly #unread: ReadonlySet<TsirExpr>
  /** The locals that can hold a function Lean asks about ({@link #keepReached}), with their types. */
  readonly #holders = new Map<string, TsirType>()
  /** The locals that are given only values that are there ({@link #isThere}). */
  readonly #there = new Set<string>()
  /** The statements that give a local a value something reads. */
  readonly #read = new Set<TsirStmt>()

  constructor(program: ProgramIndex, unread: ReadonlySet<TsirExpr>) {
    this.#program = program
    this.#unread = unread
  }

  run(fn: TsirFunction): TsirFunction {
    // A backward function returns the parameters it writes to with every result.
    const mode = backwardModeOf(fn)
    const kept: Live = new Set(mode.k === "backward" ? mode.mutated : [])
    for (const p of fn.params) this.#declare(String(p.id), p.type)
    this.#declareIn(fn.body)
    this.#keepReached(fn)
    if (this.#holders.size === 0) return fn
    this.#fillThere(fn)
    this.#block(fn.body, kept, { targets: [], returned: kept, thrown: kept })
    const body = this.#rewritten(fn.body)
    return body === fn.body ? fn : { ...fn, body }
  }

  /** Only a value that reaches a function Lean asks about matters: `fn` itself with its group, where it is recursive, and a function it is
   * given, which may be one. Of the holders, those that are given such a value stay; any other local keeps its text. */
  #keepReached(fn: TsirFunction): void {
    const group = recursiveGroups(this.#program, this.#program.declaration(String(fn.id))!.module).get(String(fn.id)) ?? []
    const reached = new Set([...group, ...fn.params.map((p) => String(p.id)).filter((id) => this.#holders.has(id))])
    const given = new Map([...this.#holders.keys()].map((id) => [id, [] as string[]] as const))
    walkStmts(fn.body, {
      stmt: (s) => {
        if (s.k === "let" && s.init !== null) pushAll(given.get(String(s.id)) ?? [], [...namedIn(s.init)])
        else if (s.k === "assign") pushAll(given.get(rootOf(s)) ?? [], [...namedIn(s.value)])
      },
    })
    addReaching(reached, given.keys(), (id) => given.get(id)!)
    for (const id of this.#holders.keys()) if (!reached.has(id)) this.#holders.delete(id)
  }

  #declare(id: string, type: TsirType): void {
    if (holdsFunction(type, this.#program)) this.#holders.set(id, type)
  }

  #declareIn(part: TsirPart): void {
    if (!Array.isArray(part)) return exprParts(part as TsirExpr).forEach((inner) => this.#declareIn(inner))
    for (const s of part as readonly TsirStmt[]) {
      if (s.k === "let") this.#declare(String(s.id), s.type)
      stmtParts(s).forEach((inner) => this.#declareIn(inner))
    }
  }

  /** Fills {@link #there}. */
  #fillThere(fn: TsirFunction): void {
    const given: (readonly [string, TsirExpr | null])[] = []
    walkStmts(fn.body, {
      stmt: (s) => {
        if (s.k === "let") {
          this.#there.add(String(s.id))
          given.push([String(s.id), s.init])
        } else if (s.k === "assign") given.push([rootOf(s), s.value])
      },
    })
    const names = new Map([...this.#there].map((id) => [id, [] as string[]] as const))
    for (const [id, value] of given) if (value?.k === "var") names.get(id)?.push(String(value.ref))
    // What is given a value that is not there, and what is given one of those.
    const missing = new Set(given.filter(([, value]) => value === null || !this.#isThere(value)).map(([id]) => id))
    for (const id of addReaching(missing, names.keys(), (local) => names.get(local)!)) this.#there.delete(id)
  }

  /** Whether the value of `e` is a list or a record in Node, whatever its type claims, so that a member can be read of it. Only what is
   * listed is. Any other read stays, which is always right. */
  #isThere(e: TsirExpr): boolean {
    switch (e.k) {
      case "array":
      case "object":
        return true
      case "var":
        return this.#there.has(String(e.ref))
      default:
        return false
    }
  }

  /** What stays of a value that nothing uses: what it does when it is made. The forms listed do nothing but what is in them. A read
   * out of a value (a field, an element) throws where that value is not there, so it is one of them only for one that is ({@link #isThere}). */
  #steps(e: TsirExpr): readonly TsirStmt[] {
    const all = (parts: readonly TsirExpr[]): readonly TsirStmt[] => parts.flatMap((part) => this.#steps(part))
    const whole: readonly TsirStmt[] = [{ k: "expr", expr: e }]
    switch (e.k) {
      case "var":
      case "lit":
      case "libConst":
      case "lambda":
        return []
      case "assumeCast":
        return this.#steps(e.arg)
      case "object":
        return all(exprParts(e) as readonly TsirExpr[])
      case "array":
        return e.items.every((item) => item.k === "item") ? all(e.items.map((item) => item.value)) : whole
      case "field":
        return this.#isThere(e.obj) ? this.#steps(e.obj) : whole
      case "index":
        return this.#isThere(e.arr) ? all([e.arr, e.index]) : whole
      case "cond": {
        const [then, otherwise] = [this.#steps(e.then), this.#steps(e.else)]
        return then.length + otherwise.length === 0 ? this.#steps(e.test) : [{ k: "if", cond: e.test, then, else: otherwise }]
      }
      default:
        return whole
    }
  }

  // --- which values are read --------------------------------------------------

  /** What is read from the start of `statements` on, where `after` is read behind them. */
  #block(statements: readonly TsirStmt[], after: Live, exits: Exits): Live {
    return statements.reduceRight((live, s) => this.#statement(s, live, exits), after)
  }

  #statement(s: TsirStmt, after: Live, exits: Exits): Live {
    switch (s.k) {
      case "let": {
        const id = String(s.id)
        return s.init === null ? without(after, id) : union([without(after, id), this.#given(s, id, [s.init], after, exits)])
      }
      case "assign": {
        const id = rootOf(s)
        // A write into a record or a list keeps the rest of it.
        return union([s.target.k === "local" ? without(after, id) : after, this.#given(s, id, [...placeExprs(s.target), s.value], after, exits)])
      }
      case "if":
        return union([this.#run(s.cond, exits), this.#block(s.then, after, exits), this.#block(s.else, after, exits)])
      case "switch": {
        const inner = { ...exits, targets: [...exits.targets, { label: null, loop: false, after, next: after }] }
        return union([this.#run(s.scrutinee, exits), ...s.cases.map((c) => this.#block(c.body, after, inner)), s.default === null ? after : this.#block(s.default, after, inner)])
      }
      case "forOf": {
        const turn = this.#turns((head) => union([after, without(this.#block(s.body, head, this.#inLoop(exits, s.label, after, head)), String(s.binding))]))
        return union([this.#run(s.iterable, exits), turn])
      }
      case "loop": {
        const asked = s.cond === null ? NONE : union([this.#run(s.cond, exits), after])
        const first = this.#turns((head) => {
          const next = s.kind === "doWhile" ? union([asked, head]) : this.#block(s.update, head, exits)
          const body = this.#block(s.body, next, this.#inLoop(exits, s.label, after, next))
          return s.kind === "doWhile" ? body : union([asked, body])
        })
        return this.#block(s.init, first, exits)
      }
      case "break":
      case "continue": {
        const target = exits.targets.findLast((t) => (s.label === null ? t.loop || s.k === "break" : t.loop && t.label === s.label))
        return target === undefined ? NONE : s.k === "break" ? target.after : target.next
      }
      case "return":
        return union([exits.returned, s.value === null ? NONE : this.#run(s.value, exits)])
      case "throw":
        return union([exits.thrown, this.#run(s.value, exits)])
      case "try": {
        // Every way out goes through the finalizer, and on from there where it was going.
        const through = (way: Live): Live => (s.finalizer === null ? way : this.#block(s.finalizer, way, exits))
        const end = through(after)
        const out = { targets: exits.targets.map((t) => ({ ...t, after: through(t.after), next: through(t.next) })), returned: through(exits.returned), thrown: through(exits.thrown) }
        const caught = s.handler === null ? out.thrown : without(this.#block(s.handler, end, out), s.catchBinding === null ? null : String(s.catchBinding))
        return this.#block(s.body, end, { ...out, thrown: caught })
      }
      case "expr":
        return union([after, this.#run(s.expr, exits)])
      case "genBlock":
        return union([after, this.#block(s.body, NONE, { targets: [], returned: NONE, thrown: NONE })])
    }
  }

  #inLoop(exits: Exits, label: string | null, after: Live, next: Live): Exits {
    return { ...exits, targets: [...exits.targets, { label, loop: true, after, next }] }
  }

  /** What is read at the start of a turn, which the end of the turn before leads to. */
  #turns(turn: (head: Live) => Live): Live {
    let head = NONE
    for (;;) {
      const grown = union([head, turn(head)])
      if (grown.size === head.size) return grown
      head = grown
    }
  }

  /** What the statement `s` reads to give `values` to the local `id`: where nothing reads the local after it, what their steps read. */
  #given(s: TsirStmt, id: string, values: readonly TsirExpr[], after: Live, exits: Exits): Live {
    if (after.has(id) || !this.#holders.has(id)) {
      this.#read.add(s)
      return union(values.map((value) => this.#run(value, exits)))
    }
    return values.reduceRight((live, value) => this.#block(this.#steps(value), live, exits), NONE)
  }

  /** What `e` reads, and what is read where it throws to. */
  #run(e: TsirExpr, exits: Exits): Live {
    return union([this.#reads(e), exits.thrown.size > 0 && this.#canThrow(e) ? exits.thrown : NONE])
  }

  #reads(e: TsirExpr): Live {
    if (this.#unread.has(e) && e.k === "var" && !this.#isUnwrapped(e)) return NONE
    if (e.k === "lambda") {
      const body = Array.isArray(e.body) ? this.#block(e.body as readonly TsirStmt[], NONE, { targets: [], returned: NONE, thrown: NONE }) : this.#reads(e.body as TsirExpr)
      return e.params.reduce((live, p) => without(live, String(p.id)), body)
    }
    const own = e.k === "var" ? String(e.ref) : e.k === "call" ? String(e.callee) : null
    return union([own !== null && this.#holders.has(own) ? new Set([own]) : NONE, ...(exprParts(e) as readonly TsirExpr[]).map((inner) => this.#reads(inner))])
  }

  /** Whether a step gives the local first: one that is read at another type than it is declared with (an option, narrowed) is unwrapped
   * (`let f ← g.getDM …`). */
  #isUnwrapped(e: Extract<TsirExpr, { readonly k: "var" }>): boolean {
    const held = this.#holders.get(String(e.ref))
    return held !== undefined && !sameType(held, e.type, this.#program.facts.types)
  }

  #canThrow(e: TsirExpr): boolean {
    if (e.k === "lambda") return false
    if (e.k === "call") {
      const callee = this.#program.declaration(String(e.callee))
      if (callee?.kind !== "function" || callee.node.throws !== null) return true
    }
    if (e.k === "libCall" && e.form !== null && formById(e.form).throws !== undefined) return true
    if ((e.k === "call" || e.k === "libCall") && e.args.some((arg) => holdsFunction(arg.type, this.#program))) return true
    return (exprParts(e) as readonly TsirExpr[]).some((inner) => this.#canThrow(inner))
  }

  // --- the body without the others --------------------------------------------

  /** `scope`: what else is in the scope of `statements`, behind them. */
  #rewritten(statements: readonly TsirStmt[], scope: readonly TsirPart[] = []): readonly TsirStmt[] {
    let out: readonly TsirStmt[] = []
    let same = true
    for (const s of statements.toReversed()) {
      const now = this.#kept(s, [out, ...scope])
      same &&= now.length === 1 && now[0] === s
      out = [...now, ...out]
    }
    return same ? statements : out
  }

  /** What becomes of `s` where `rest` follows it. */
  #kept(s: TsirStmt, rest: readonly TsirPart[]): readonly TsirStmt[] {
    if (s.k === "let" && this.#holders.has(String(s.id)) && !this.#read.has(s)) {
      const done = s.init === null ? [] : this.#rewritten(this.#steps(s.init))
      if (!rest.some((part) => names(part, String(s.id)))) return done
      const start = s.init === null ? undefined : inert(s.type, s.init.span, this.#program)
      if (start !== undefined) return [...done, { ...s, init: start } satisfies Let]
    }
    if (s.k === "assign" && this.#holders.has(rootOf(s)) && !this.#read.has(s)) return this.#rewritten([...placeExprs(s.target), s.value].flatMap((e) => this.#steps(e)))
    if (s.k !== "loop") return [this.#mapped(s)]
    // What the head of a `for` declares is in scope in all of it.
    const now = this.#mapped({ ...s, init: [] })
    const init = this.#rewritten(s.init, [...(now.cond === null ? [] : [now.cond]), now.body, now.update])
    return [init === s.init && now.cond === s.cond && now.body === s.body && now.update === s.update ? s : { ...now, init }]
  }

  /** `node` with every block in it rewritten. */
  #mapped<T>(node: T): T {
    return withBlocks(node, (block) => this.#rewritten(block))
  }
}

/** A value of the type that holds no function of the program, for a local that is given another before anything reads it, or
 * `undefined` for a type that has none here (a map, a union, a bigint). */
function inert(type: TsirType, span: TsirExpr["span"], program: ProgramIndex, depth = 0): TsirExpr | undefined {
  const t = unaliased(type, { resolve: (id) => program.facts.types.get(id) })
  const lit = (value: unknown): TsirExpr => ({ k: "lit", value, type, span }) as TsirExpr
  switch (t.k) {
    case "fn":
      return { k: "lambda", params: t.params.map((param) => ({ id: "l:x", name: "x", type: param })), body: [], captures: [], type: t, span } as unknown as TsirExpr
    case "num":
      return lit(0)
    case "str":
      return lit("")
    case "bool":
      return lit(false)
    case "lit":
      return lit(t.value)
    case "option":
      return { k: "libConst", model: constantBySpelling("undefined")!.id, type: { k: "undef" }, span } as unknown as TsirExpr
    case "array":
      return { k: "array", items: [], type, span } as TsirExpr
    case "tuple": {
      const items = t.elems.map((elem) => ({ k: "item", value: inert(elem, span, program, depth + 1) }))
      return items.some((item) => item.value === undefined) ? undefined : ({ k: "array", items, type, span } as TsirExpr)
    }
    case "ref": {
      const decl = program.facts.types.get(String(t.decl))
      if (decl?.k !== "record" || depth > 4) return undefined
      const fields = decl.fields.filter((f) => !f.optional).map((f) => ({ name: f.name, value: inert(f.type, span, program, depth + 1) }))
      return fields.some((f) => f.value === undefined) ? undefined : ({ k: "object", decl: t.decl, fields, type, span } as unknown as TsirExpr)
    }
    default:
      return undefined
  }
}

/** `fn` without the functions it holds and never uses. `unread`: the operands whose value the text does not have. */
export function withoutDeadFunctions(fn: TsirFunction, program: ProgramIndex, unread: ReadonlySet<TsirExpr> = NOTHING): TsirFunction {
  return new DeadFunctions(program, unread).run(fn)
}

/** Whether a function could go from `fn` if every local that is read by name, and not called, were one that the text does not have. */
export function asksHolder(fn: TsirFunction, program: ProgramIndex): boolean {
  const named = new Set<TsirExpr>()
  walkStmts(fn.body, {
    expr: (e) => {
      if (e.k === "var") named.add(e)
    },
  })
  return withoutDeadFunctions(fn, program, named) !== fn
}
