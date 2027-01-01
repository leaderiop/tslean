/** Objects without a prototype that the program makes, and `k in v` of an `unknown` value (T-P6-421; EL-COMP-007 §10).
 *
 * `TsLean.Unknown.obj` is an ordinary object whose prototype is `Object.prototype`, so `"toString" in v` is `true` of every one. Node
 * answers `false` for what `Object.groupBy` makes. The declaration that calls such a built-in is refused where the object can get to an
 * `in` of an `unknown` value; read by key or through `Object.entries` it is as good as any other.
 *
 * The built-ins are the ones the catalogue marks (`facts.nullPrototype`), never a name written here. The way of the object is
 * over-approximated: an expression has what any part of it has, what is stored in a value is in all of it, and a call that shows no body
 * hands its operands to every function used as a value and to every other such call. Only a TYPE stops it, one that can hold neither a
 * plain object with string keys nor an `unknown` value. A group by a union of names (`"a" | "b"`) is a record, which stops the way too:
 * no record becomes one of the two again, since the translator has no conversion (TSL-E512; `no-prototype-record.test.ts` in `translate`).
 * Whoever adds that conversion must let a record hold such an object here.
 *
 * What comes from OUTSIDE is not refused but assumed: a parameter of any function, and what a call answers that
 * shows no body. Each one that can get to such an `in` is a located `external` assumption, `a:prototype.<declaration>.<n>`.
 *
 * A dictionary is read by key in its own keys (`JsMap.ownGetM`), where Node goes on to the prototype (T-P6-432): `d["x"]` of
 * `Object.create({ x: 1 })` is `1`. So a read by key counts beside the `in`, in the same entry. An object WITHOUT a prototype is read
 * right, so the ones the program makes are not refused for it. */
import { exprParts, isUnknownType, metAgain, pushAll, programTypeTable, stmtParts, type Assumption, type Place, type SourceSpan, type TsirExpr, type TsirFunction, type TsirParam, type TsirProgram, type TsirStmt, type TsirType, walkStmts } from "@ts-lean/tsir"
import { builtinCallOf, canonicalModelId, isDateValueType } from "@ts-lean/tsir/builtins"
import type { LateRefusal } from "./diagnostics.ts"
import { effectOnlyCalls } from "./registry/effect.ts"
import { partsDeclared, partsWithin } from "./unknown-holders.ts"
import { writeCallOf } from "./value-sources.ts"

/** A question about the keys of a value: `k in v`, a read by key, `Object.keys(v)`, `Object.values(v)`, `Object.hasOwn(v, k)`. */
type Question = "in" | "key" | "keys" | "values" | "hasOwn"
const QUESTIONS: readonly Question[] = ["in", "key", "keys", "values", "hasOwn"]

/** What is followed: plain objects, or lists. Either can be in an `unknown`. */
type Followed = "objects" | "lists"

/** `k in v` of an `unknown` value (`lowerInOfUnknown`): the object is the first operand. */
const REFLECT_HAS = canonicalModelId({ owner: "Reflect", member: "has", placement: "static" })

/** Whether `e` is `Object.entries(…)`, `Object.keys(…)`, ... */
const isObjectMember = (e: LibraryCall, member: "entries" | "keys" | "values" | "hasOwn"): boolean => {
  const ref = builtinCallOf(e)?.ref
  return ref?.owner === "Object" && ref.member === member && ref.placement === "static"
}

/** The flags of a regular expression that is written at its use; `undefined`: another one. */
const flagsOf = (e: TsirExpr | null | undefined): string | undefined => {
  if (e?.k !== "libCall" || e.form !== "RegExp.literal") return undefined
  const flags = e.args[1]
  return flags?.k === "lit" && typeof flags.value === "string" ? flags.value : undefined
}

/** Whether `e` makes a list with the further own keys `index`, `input` and `groups`, or a list of such lists: `exec`, `matchAll`, and a `match`
 * unless its regular expression is written there with `g` (RegExpBuiltinExec, ECMA-262 §22.2.7.2, steps 23 to 33). */
const makesListWithKeys = (e: LibraryCall): boolean => {
  const ref = builtinCallOf(e)?.ref
  if (ref?.placement !== "instance") return false
  if (ref.owner === "RegExp") return ref.member === "exec"
  return ref.owner === "String" && (ref.member === "matchAll" || (ref.member === "match" && flagsOf(e.args[0])?.includes("g") !== true))
}

/** Does the call hand the function it is given first an element of its receiver, first? */
const handsElementFirst = (e: LibraryCall): boolean =>
  builtinCallOf(e)?.row.facts.callbacks.some(({ arg, params }) => arg === 0 && params[0] === "element") === true

const EFFECT = "pkg:effect/Effect#Effect"
const NEVER = "lib:ts/never#type"

/** The id prefix of the entry of a value from outside that an `in` or a read by key can ask. */
export const PROTOTYPE_PREFIX = "a:prototype."

type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

/** A place a value can be in, and the places it can go to from there. */
class Node {
  readonly to = new Set<Node>()
  /** What asks this value. */
  asked: { readonly by: Question; readonly span: SourceSpan } | undefined
}

/** What a call can run: the places of its parameters, and of what it answers. */
interface Runs {
  readonly params: readonly Node[]
  readonly answer: Node
}

interface Within {
  readonly owner: string
  /** What the function around answers. */
  readonly answer: Node
}

/** The places of the questions a value can get to, in source order. */
type Asked = Readonly<Record<Question, readonly string[]>>

/** Where a value comes into a declaration: `what` it is, and the place it is in. */
interface Entry {
  readonly decl: string
  readonly span: SourceSpan
  readonly what: string
  readonly node: Node
}

const baseOf = (place: Place): string => (place.k === "local" ? place.local : baseOf(place.base))

/** The name whose value `e` is, or is a part of. */
const rootOf = (e: TsirExpr): string | undefined =>
  e.k === "var" ? e.ref : e.k === "field" ? rootOf(e.obj) : e.k === "index" ? rootOf(e.arr) : e.k === "assumeCast" ? rootOf(e.arg) : undefined

/** The name `d` of `Object.entries(d)` or of `Object.keys(d)`. */
const listedOf = (e: TsirExpr | null, member: "entries" | "keys"): string | undefined => {
  if (e === null || e.k !== "libCall" || !isObjectMember(e, member)) return undefined
  const of = e.args[0]
  return of?.k === "var" ? of.ref : undefined
}

/** The reads `d[k]` of `fn` where `k` is a key of `d` itself: the key of an entry of `Object.entries(d)` or an element of `Object.keys(d)`,
 * in a `for…of` over it or in the callback of an array method on it. None of the names may be given another value; an id names one place of its declaration. */
function ownKeyReads(fn: TsirFunction): readonly TsirExpr[] {
  const changed = new Set<string>()
  /** The names of an entry of a dictionary, and those of a key of one, each with the dictionary. */
  const entry = new Map<string, string>()
  const ownKey = new Map<string, string>()
  const element = (id: string, list: TsirExpr | null): void => {
    const paired = listedOf(list, "entries")
    if (paired !== undefined) entry.set(id, paired)
    const named = listedOf(list, "keys")
    if (named !== undefined) ownKey.set(id, named)
  }
  const key = new Map<string, TsirExpr>()
  const reads: (TsirExpr & { readonly k: "index" })[] = []
  walkStmts(fn.body, {
    stmt: (s) => {
      if (s.k === "assign") changed.add(baseOf(s.target))
      if (s.k === "let" && s.init !== null) key.set(s.id, s.init)
      if (s.k === "forOf") element(s.binding, s.iterable)
    },
    expr: (e) => {
      if (e.k === "index") reads.push(e)
      if (e.k !== "libCall" || !handsElementFirst(e)) return
      const callback = e.args[0]
      if (callback?.k === "lambda" && callback.params[0] !== undefined) element(callback.params[0].id, e.receiver)
    },
  })
  const keyOf = (e: TsirExpr): string | undefined => {
    if (e.k === "var") {
      if (changed.has(e.ref)) return undefined
      const init = key.get(e.ref)
      return init !== undefined && init.k === "index" ? keyOf(init) : ownKey.get(e.ref)
    }
    const isKey = e.k === "index" && e.arr.k === "var" && e.index.k === "lit" && e.index.value === 0
    return isKey && !changed.has(e.arr.ref) ? entry.get(e.arr.ref) : undefined
  }
  return reads.filter((read) => read.arr.k === "var" && !changed.has(read.arr.ref) && keyOf(read.index) === read.arr.ref)
}

/** Where the objects of a program can go, or its lists ({@link Followed}). A list goes another way than an object: a text in a list cannot be the
 * list, and `[...xs]` is another one. So each of the two is followed by itself. */
export class Ways {
  /** What the program makes that the model holds with other keys than Node: the objects without a prototype, or the lists with further own keys. */
  readonly made: Entry[] = []
  /** The values from outside. */
  readonly outside: Entry[] = []
  readonly #types: ReturnType<typeof programTypeTable>
  readonly #followed: Followed
  readonly #functions = new Map<string, TsirFunction>()
  readonly #places = new Map<string, Node>()
  readonly #carries = new WeakMap<TsirType, boolean>()
  /** The declarations of which nothing was found by {@link #canHold}. */
  readonly #free = new Set<string>()
  readonly #seen = new Map<TsirExpr, Node>()
  /** What a call that shows no body is given and answers: libraries, and functions the program holds as values. */
  readonly #anywhere = new Node()
  readonly #thrown = new Node()
  /** The reads by key that ask nothing of a prototype. */
  readonly #own = new Set<TsirExpr>()

  /** `isGiven`: whether the parameters of every function have a value from outside. A theorem can be about a function that nobody outside reaches, and it
   * speaks of every value of the type. */
  constructor(program: TsirProgram, followed: Followed, isGiven = false) {
    this.#followed = followed
    this.#types = programTypeTable(program.modules)
    for (const module of program.modules) for (const fn of module.functions) this.#functions.set(fn.id, fn)
    for (const module of program.modules) {
      for (const fn of module.functions) for (const read of ownKeyReads(fn)) this.#own.add(read)
      if (isGiven) for (const fn of module.functions) this.#given(fn.id, fn.span, fn.params)
      for (const fn of module.functions) this.#stmts(fn.body, { owner: fn.id, answer: this.#place(fn.id, "") })
      for (const constant of module.constants) {
        const node = this.#place("", constant.id)
        this.#visit(constant.value, { owner: constant.id, answer: node }).to.add(node)
      }
    }
  }

  #place(owner: string, id: string): Node {
    const key = id.startsWith("v:") ? id : `${owner} ${id}`
    let node = this.#places.get(key)
    if (node === undefined) this.#places.set(key, (node = new Node()))
    return node
  }

  /** Can a value of `type` be, or hold, what is followed (a plain object with string keys, or a list) or an `unknown` value? A part that several paths lead to
   * is asked about once (T-P6-382): a first `true` ends the walk. */
  #canHold(type: TsirType): boolean {
    const met = new Set<string | object>()
    const named: string[] = []
    // What waits is in a list, so a chain of declarations may be as long as the program is.
    const open = [type]
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      if (metAgain(at, met)) continue
      switch (at.k) {
        case "num":
        case "bigint":
        case "str":
        case "bool":
        case "undef":
        case "null":
        case "void":
        case "lit":
        // A function: what it answers is in the answers of the calls of it.
        case "fn":
          break
        case "array":
        case "tuple":
          if (this.#followed === "lists") return true
          pushAll(open, partsWithin(at))
          break
        case "set":
        case "option":
          pushAll(open, partsWithin(at))
          break
        case "map":
          if (at.plain === true && this.#followed === "objects") return true
          pushAll(open, partsWithin(at))
          break
        case "ref": {
          if (met.has(at.decl) || this.#free.has(at.decl)) break
          met.add(at.decl)
          named.push(at.decl)
          const resolved = this.#types.resolve(at)
          if (resolved.k === "unresolved") return true
          pushAll(open, resolved.k === "decl" ? partsDeclared(resolved.decl) : [resolved.ty])
          break
        }
        case "lib":
          // A computation holds what it gives and what it fails with; what it needs is given to it by whoever runs it.
          if (at.model === EFFECT) pushAll(open, at.args.slice(0, 2))
          else if (at.model !== NEVER) return true
          break
        default:
          // A library value of unknown make holds anything; a `Date` holds one number.
          if (!isDateValueType(at)) return true
      }
    }
    // Read to its end, so nothing they lead to is one either: no later walk goes there again (T-P6-484).
    for (const id of named) this.#free.add(id)
    return false
  }
  #holds(type: TsirType): boolean {
    let known = this.#carries.get(type)
    if (known === undefined) this.#carries.set(type, (known = this.#canHold(type)))
    return known
  }

  #runs(owner: string, params: readonly TsirParam[], answer: Node): Runs {
    return { params: params.map((param) => this.#place(owner, param.id)), answer }
  }
  /** Code outside can call the function: what it hands to a parameter comes from outside. */
  #given(decl: string, span: SourceSpan, params: readonly TsirParam[]): void {
    for (const { id, name, type } of params) this.#from(decl, span, `the parameter \`${name}\``, type, this.#place(decl, id))
  }
  #from(decl: string, span: SourceSpan, what: string, type: TsirType, node: Node): void {
    if (this.#holds(type)) this.outside.push({ decl, span, what, node })
  }
  /** A function used as a value: any call that shows no body can be a call of it. */
  #open(runs: Runs): void {
    for (const param of runs.params) this.#anywhere.to.add(param)
    runs.answer.to.add(this.#anywhere)
  }
  #lambda(e: Extract<TsirExpr, { readonly k: "lambda" }>, within: Within): Runs {
    const answer = new Node()
    const inside = { owner: within.owner, answer }
    if (Array.isArray(e.body)) this.#stmts(e.body as readonly TsirStmt[], inside)
    else this.#visit(e.body as TsirExpr, inside).to.add(answer)
    return this.#runs(within.owner, e.params, answer)
  }

  /** The value of `e`, with the ways out of every part of it. */
  #visit(e: TsirExpr, within: Within): Node {
    const known = this.#seen.get(e)
    if (known !== undefined) return known
    const node = new Node()
    this.#seen.set(e, node)
    const from = (part: Node): void => {
      if (this.#holds(e.type)) part.to.add(node)
    }
    switch (e.k) {
      case "var": {
        const fn = this.#functions.get(e.ref)
        if (fn !== undefined) this.#open(this.#runs(fn.id, fn.params, this.#place(fn.id, "")))
        else from(this.#place(within.owner, e.ref))
        return node
      }
      case "libConst":
        this.#from(within.owner, e.span, "a constant of a library", e.type, node)
        return node
      case "lambda":
        this.#given(within.owner, e.span, e.params)
        this.#open(this.#lambda(e, within))
        return node
      case "call": {
        const args = e.args.map((arg) => this.#visit(arg, within))
        const fn = this.#functions.get(e.callee)
        if (fn === undefined) {
          for (const arg of args) arg.to.add(this.#anywhere)
          from(this.#anywhere)
          this.#from(within.owner, e.span, "what a function that the program does not show answers", e.type, node)
          return node
        }
        const runs = this.#runs(fn.id, fn.params, this.#place(fn.id, ""))
        args.forEach((arg, i) => {
          const param = runs.params[Math.min(i, runs.params.length - 1)]
          if (param !== undefined) arg.to.add(param)
        })
        from(runs.answer)
        return node
      }
      case "libCall":
      case "extCall":
        this.#library(e, node, from, within)
        return node
      case "array":
        for (const { k, value } of e.items) {
          const part = this.#visit(value, within)
          // `[...xs]` is a new list: of `xs` it has the elements alone.
          if (k === "item" || value.type.k !== "array" || this.#holds(value.type.elem)) from(part)
        }
        return node
      default:
        this.#readByKey(e, within)
        for (const part of exprParts(e)) from(this.#visit(part as TsirExpr, within))
        if (e.k === "yieldStar") this.#yielded(e.arg, e, node, from, within)
        return node
    }
  }

  /** `yield* arg`: a computation holds what it gives, and where that comes from outside its own maker has the entry. What it fails with is
   * what the block around it fails with. */
  #yielded(arg: TsirExpr, e: TsirExpr, node: Node, from: (part: Node) => void, within: Within): void {
    if (arg.type.k === "lib" && arg.type.model === EFFECT) {
      this.#visit(arg, within).to.add(within.answer)
      return
    }
    from(this.#anywhere)
    this.#from(within.owner, e.span, "what a computation gives", e.type, node)
  }
  /** `d[k]` and `d.x` of a dictionary. The model stops at a name of `Object.prototype` that is no own key, so a read of one proves nothing
   * (`d.toString` is refused, TSL-E214). */
  #readByKey(e: TsirExpr, within: Within): void {
    if (this.#followed !== "objects" || (e.k !== "index" && e.k !== "field") || this.#own.has(e)) return
    const of = e.k === "index" ? e.arr : e.obj
    if (!this.#isDictionary(of.type)) return
    if (e.k === "index" && e.index.k === "lit" && typeof e.index.value === "string" && Object.hasOwn(Object.prototype, e.index.value)) return
    this.#ask(of, "key", e.span, within)
  }
  #isDictionary(type: TsirType): boolean {
    if (type.k === "option") return this.#isDictionary(type.some)
    if (type.k === "map") return type.plain === true
    if (type.k !== "ref") return false
    const resolved = this.#types.resolve(type)
    return resolved.k === "type" && this.#isDictionary(resolved.ty)
  }
  #ask(e: TsirExpr, by: Question, span: SourceSpan, within: Within): void {
    const asked = new Node()
    asked.asked = { by, span }
    this.#visit(e, within).to.add(asked)
  }

  #library(e: LibraryCall, node: Node, from: (part: Node) => void, within: Within): void {
    const builtin = builtinCallOf(e)
    // What a built-in is given stays in the call: its result, its callbacks and the value it writes. So it does in a call of Effect that
    // has a model (`Effect.map`, never a port): the computation it answers is made of its operands and nothing else.
    const onlyCalls = builtin !== undefined ? builtin.row.facts.onlyCalls : e.k === "libCall" ? effectOnlyCalls(e.model) : undefined
    const inside = onlyCalls === undefined ? this.#anywhere : new Node()
    let shown = onlyCalls !== undefined
    // A function that the call only runs is run with what it is given there, and by nobody else. Any other function is kept for all that is
    // known (`fs.push(f)`, `m.set("a", f)`, the seed of a `reduce`, `Effect.succeed(f)`): it is a function used as a value.
    const called = new Set((onlyCalls ?? []).map((place) => e.args[place]))
    for (const part of exprParts(e) as readonly TsirExpr[]) {
      const fn = part.k === "var" ? this.#functions.get(part.ref) : undefined
      const runs = !called.has(part) ? undefined : part.k === "lambda" ? this.#lambda(part, within) : fn === undefined ? undefined : this.#runs(fn.id, fn.params, this.#place(fn.id, ""))
      if (runs !== undefined) {
        // What a package hands to such a function comes from outside and has no entry here: `external-reads.ts` refuses every call of a
        // package with a function in it (TSL-E214). Whoever admits one must give these parameters their entry (`#given`).
        for (const param of runs.params) inside.to.add(param)
        runs.answer.to.add(inside)
        continue
      }
      this.#visit(part, within).to.add(inside)
      if (part.type.k === "fn") {
        // The answers of a function that is written here come from where its body says.
        if (part.k !== "lambda" && fn === undefined) shown = false
        inside.to.add(this.#anywhere)
        this.#anywhere.to.add(inside)
      }
    }
    from(inside)
    if (!shown) this.#from(within.owner, e.span, "what a library function answers", e.type, node)
    if (builtin === undefined) return
    const written = writeCallOf(e)?.operand
    const root = written === undefined || written === null ? undefined : rootOf(written)
    if (root !== undefined) inside.to.add(this.#place(within.owner, root))
    if (this.#followed === "objects" ? builtin.row.facts.nullPrototype : makesListWithKeys(e)) {
      this.made.push({ decl: within.owner, span: e.span, what: `\`${builtin.ref.owner}.${builtin.ref.member}\``, node })
    }
    const [of] = e.args
    if (of === undefined) return
    // The model stops at `k in v` of a list, so nothing is proven of it.
    if (this.#followed === "objects" && e.k === "libCall" && e.model === REFLECT_HAS) this.#ask(of, "in", e.span, within)
    // Of a dictionary they are answered as Node does: a hidden key is in neither list, and `Object.hasOwn` of one is refused.
    if (!isUnknownType(of.type)) return
    if (isObjectMember(e, "hasOwn")) this.#ask(of, "hasOwn", e.span, within)
    if (this.#followed === "objects") return
    if (isObjectMember(e, "keys")) this.#ask(of, "keys", e.span, within)
    if (isObjectMember(e, "values")) this.#ask(of, "values", e.span, within)
  }

  #stmts(statements: readonly TsirStmt[], within: Within): void {
    for (const s of statements) {
      const values: Node[] = []
      for (const part of stmtParts(s)) {
        if (Array.isArray(part)) this.#stmts(part as readonly TsirStmt[], within)
        else values.push(this.#visit(part as TsirExpr, within))
      }
      const into = this.#target(s, within)
      if (into !== undefined) for (const value of values) value.to.add(into)
      if (s.k === "try" && s.catchBinding !== null) this.#thrown.to.add(this.#place(within.owner, s.catchBinding))
    }
  }
  /** Where the values of a statement go. */
  #target(s: TsirStmt, within: Within): Node | undefined {
    if (s.k === "let") return this.#place(within.owner, s.id)
    if (s.k === "assign") return this.#place(within.owner, baseOf(s.target))
    if (s.k === "forOf") return this.#place(within.owner, s.binding)
    if (s.k === "return") return within.answer
    return s.k === "throw" ? this.#thrown : undefined
  }

  /** The questions that a value in `from` can get to. */
  asked(from: Node): Asked {
    const met = new Set([from])
    for (const node of met) for (const next of node.to) met.add(next)
    const asked = [...met].flatMap((node) => (node.asked === undefined ? [] : [node.asked]))
    asked.sort(({ span: a }, { span: b }) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.start - b.start))
    const places = (by: Question): readonly string[] => [...new Set(asked.filter((one) => one.by === by).map(({ span }) => `${span.file}:${span.line}`))]
    return Object.fromEntries(QUESTIONS.map((by) => [by, places(by)])) as unknown as Asked
  }
}

/** What no plain object in the value may have: the model knows the keys of an object that `Object.keys` gives, and no other. `by`: what asks. */
export const hidden = (by: string): string =>
  `no own key of it is hidden (not enumerable): \`Object.defineProperty({}, "k", { value: 2 })\` has the key \`k\`, which the model does not hold, and breaks every claim that rests on that ${by}`

/** What the entry of a value says: the questions it can get to, and what each needs of the prototype. An `in` needs `Object.prototype`
 * itself; a read by key needs only that no key comes from the prototype. */
function noteOf(what: string, asked: Asked): string {
  const gets = [...(asked.in.length > 0 ? [`the \`in\` at ${asked.in.join(", ")}`] : []), ...(asked.key.length > 0 ? [`the read by key at ${asked.key.join(", ")}`] : [])]
  const needs = [
    ...(asked.in.length > 0
      ? ["every plain object in it, however deep, is assumed to have exactly `Object.prototype` as its prototype, and `Object.prototype` to have its standard members only; `Object.create(null)` and `Object.create({ x: 1 })` break every claim that rests on that `in`", `it is also assumed that ${hidden("`in`")}`]
      : []),
    ...(asked.key.length > 0
      ? ["every plain object in it, however deep, is assumed to get no key from its prototype: `Object.create({ x: 1 })`, whose prototype has the key `x`, breaks every claim that rests on that read, and so does a key added to `Object.prototype`; an object with no prototype at all, `Object.create(null)`, does not break that read", ...(asked.in.length > 0 ? [] : [`it is also assumed that ${hidden("read")}`])]
      : []),
  ]
  return `prototype of a value from outside (EL-COMP-007 §10, ASSUMED): ${what} can get to ${gets.join(" and to ")}; ${needs.join("; ")}`
}

/** The declarations of `program` that make an object without a prototype which an `in` of an `unknown` value can be asked about. */
export function noPrototypeRefusals(program: TsirProgram): readonly LateRefusal[] {
  const ways = new Ways(program, "objects")
  return ways.made.flatMap(({ decl, span, what, node }) => {
    const [asked] = ways.asked(node).in
    if (asked === undefined) return []
    const message = `line ${span.line}: the object ${what} makes has no prototype, and it can get to the \`in\` at ${asked}, which the model answers for an object with \`Object.prototype\` (\`"toString" in v\` is \`true\`; Node says \`false\`). Ask with \`Object.hasOwn\`, or copy it first: \`Object.fromEntries(Object.entries(groups))\`.`
    return [{ decl, code: "TSL-E214" as const, message, span }]
  })
}

/** The assumptions of `program` about the prototype of what comes from outside it, by module path. */
export function prototypeAssumptions(program: TsirProgram): ReadonlyMap<string, readonly Assumption[]> {
  const ways = new Ways(program, "objects", true)
  return entriesOf(program, PROTOTYPE_PREFIX, ways.outside.flatMap(({ decl, span, what, node }) => {
    const asked = ways.asked(node)
    return asked.in.length === 0 && asked.key.length === 0 ? [] : [{ decl, span, note: noteOf(what, asked) }]
  }))
}

interface Note {
  readonly decl: string
  readonly span: SourceSpan
  readonly note: string
}

/** The entries `<prefix><declaration>.<n>` of `found`, by module path: those of a declaration in source order, each once. */
export function entriesOf(program: TsirProgram, prefix: `a:${string}.`, found: readonly Note[]): ReadonlyMap<string, readonly Assumption[]> {
  const notes = new Map<string, Note[]>()
  for (const one of found) {
    const { decl, span, note } = one
    const known = notes.get(decl) ?? []
    if (!known.some((one) => one.note === note && one.span.start === span.start)) notes.set(decl, [...known, one])
  }
  const out = new Map<string, readonly Assumption[]>()
  for (const module of program.modules) {
    const entries: Assumption[] = []
    for (const decl of [...module.functions, ...module.constants]) {
      const own = (notes.get(decl.id) ?? []).sort((a, b) => a.span.start - b.span.start)
      pushAll(entries, own.map(({ span, note }, i): Assumption => ({ id: `${prefix}${decl.name}.${i + 1}`, k: "external", span, note })))
    }
    if (entries.length > 0) out.set(module.path, entries)
  }
  return out
}
