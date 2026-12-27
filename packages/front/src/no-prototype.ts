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
 * Whoever adds that conversion must let a record hold such an object here. */
import { exprParts, programTypeTable, stmtParts, type Place, type SourceSpan, type TsirExpr, type TsirFunction, type TsirParam, type TsirProgram, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import { builtinCallOf, canonicalModelId } from "@ts-lean/tsir/builtins"
import type { LateRefusal } from "./lower/module.ts"
import { writeCallOf } from "./value-sources.ts"

/** `k in v` of an `unknown` value (`lowerInOfUnknown`): the object is the first operand. */
const REFLECT_HAS = canonicalModelId({ owner: "Reflect", member: "has", placement: "static" })

type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>

/** A place a value can be in, and the places it can go to from there. */
class Node {
  readonly to = new Set<Node>()
  /** The `in` that asks this value. */
  asked: SourceSpan | undefined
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

interface Made {
  readonly decl: string
  readonly span: SourceSpan
  readonly by: string
  readonly node: Node
}

const baseOf = (place: Place): string => (place.k === "local" ? place.local : baseOf(place.base))

/** The name whose value `e` is, or is a part of. */
const rootOf = (e: TsirExpr): string | undefined =>
  e.k === "var" ? e.ref : e.k === "field" ? rootOf(e.obj) : e.k === "index" ? rootOf(e.arr) : e.k === "assumeCast" ? rootOf(e.arg) : undefined

class Ways {
  readonly made: Made[] = []
  readonly #types: ReturnType<typeof programTypeTable>
  readonly #functions = new Map<string, TsirFunction>()
  readonly #places = new Map<string, Node>()
  readonly #carries = new WeakMap<TsirType, boolean>()
  readonly #seen = new Map<TsirExpr, Node>()
  /** What a call that shows no body is given and answers: libraries, and functions the program holds as values. */
  readonly #anywhere = new Node()
  readonly #thrown = new Node()

  constructor(program: TsirProgram) {
    this.#types = programTypeTable(program.modules)
    for (const module of program.modules) for (const fn of module.functions) this.#functions.set(fn.id, fn)
    for (const module of program.modules) {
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

  /** Can a value of `type` be, or hold, a plain object with string keys or an `unknown` value? */
  #canHold(type: TsirType, met: Set<string>): boolean {
    const holds = (t: TsirType): boolean => this.#canHold(t, met)
    switch (type.k) {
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
        return false
      case "array":
      case "set":
        return holds(type.elem)
      case "tuple":
        return type.elems.some(holds)
      case "option":
        return holds(type.some)
      case "map":
        return type.plain === true || holds(type.key) || holds(type.value)
      case "ref": {
        if (met.has(type.decl)) return false
        met.add(type.decl)
        const resolved = this.#types.resolve(type)
        if (resolved.k !== "decl") return resolved.k === "unresolved" || holds(resolved.ty)
        const { decl } = resolved
        if (decl.k === "record") return decl.fields.some((field) => holds(field.type))
        if (decl.k === "union") return decl.variants.some((variant) => holds({ k: "ref", decl: variant.record }))
        return decl.k === "typeofUnion" && decl.members.some(holds)
      }
      default:
        return true
    }
  }
  #holds(type: TsirType): boolean {
    let known = this.#carries.get(type)
    if (known === undefined) this.#carries.set(type, (known = this.#canHold(type, new Set())))
    return known
  }

  #runs(owner: string, params: readonly TsirParam[], answer: Node): Runs {
    return { params: params.map((param) => this.#place(owner, param.id)), answer }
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
      case "lambda":
        this.#open(this.#lambda(e, within))
        return node
      case "call": {
        const args = e.args.map((arg) => this.#visit(arg, within))
        const fn = this.#functions.get(e.callee)
        if (fn === undefined) {
          for (const arg of args) arg.to.add(this.#anywhere)
          from(this.#anywhere)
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
      default:
        for (const part of exprParts(e)) from(this.#visit(part as TsirExpr, within))
        if (e.k === "yieldStar") from(this.#anywhere)
        return node
    }
  }

  #library(e: LibraryCall, node: Node, from: (part: Node) => void, within: Within): void {
    const builtin = builtinCallOf(e)
    // What a built-in is given stays in the call: its result, its callbacks and the value it writes.
    const inside = builtin === undefined ? this.#anywhere : new Node()
    // A function that the call only runs is run with what it is given there, and by nobody else. Any other function is kept for all the
    // catalogue says (`fs.push(f)`, `m.set("a", f)`, the seed of a `reduce`): it is a function used as a value.
    const called = new Set((builtin?.row.facts.onlyCalls ?? []).map((place) => e.args[place]))
    for (const part of exprParts(e) as readonly TsirExpr[]) {
      const fn = part.k === "var" ? this.#functions.get(part.ref) : undefined
      const runs = !called.has(part) ? undefined : part.k === "lambda" ? this.#lambda(part, within) : fn === undefined ? undefined : this.#runs(fn.id, fn.params, this.#place(fn.id, ""))
      if (runs !== undefined) {
        for (const param of runs.params) inside.to.add(param)
        runs.answer.to.add(inside)
        continue
      }
      this.#visit(part, within).to.add(inside)
      if (part.type.k === "fn") {
        inside.to.add(this.#anywhere)
        this.#anywhere.to.add(inside)
      }
    }
    from(inside)
    if (builtin === undefined) return
    const written = writeCallOf(e)?.operand
    const root = written === undefined || written === null ? undefined : rootOf(written)
    if (root !== undefined) inside.to.add(this.#place(within.owner, root))
    if (builtin.row.facts.nullPrototype) {
      this.made.push({ decl: within.owner, span: e.span, by: `${builtin.ref.owner}.${builtin.ref.member}`, node })
    }
    if (e.k === "libCall" && e.model === REFLECT_HAS && e.args[0] !== undefined) {
      const asked = new Node()
      asked.asked = e.span
      this.#visit(e.args[0], within).to.add(asked)
    }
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

  /** An `in` that a value in `from` can get to. */
  asked(from: Node): SourceSpan | undefined {
    const met = new Set([from])
    for (const node of met) {
      if (node.asked !== undefined) return node.asked
      for (const next of node.to) met.add(next)
    }
    return undefined
  }
}

/** The declarations of `program` that make an object without a prototype which an `in` of an `unknown` value can be asked about. */
export function noPrototypeRefusals(program: TsirProgram): readonly LateRefusal[] {
  const ways = new Ways(program)
  return ways.made.flatMap(({ decl, span, by, node }) => {
    const asked = ways.asked(node)
    if (asked === undefined) return []
    const message = `line ${span.line}: the object \`${by}\` makes has no prototype, and it can get to the \`in\` at ${asked.file}:${asked.line}, which the model answers for an object with \`Object.prototype\` (\`"toString" in v\` is \`true\`; Node says \`false\`). Ask with \`Object.hasOwn\`, or copy it first: \`Object.fromEntries(Object.entries(groups))\`.`
    return [{ decl, code: "TSL-E214" as const, message, span }]
  })
}
