import { idName, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { SourceSpan, TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { builtinRef } from "@ts-lean/tsir/builtins"
import { render } from "./emission.ts"
import type { Emission } from "./emission.ts"

/* Which operations the Lean text of each expression adds (T-P6-429, EL-COMP-013 §2.2). `ts-lean verify` reads from the built definition
 * which of them the model may stop in; the expression says where that is in the TypeScript source. The names are read from the emitted
 * term, so no table of operations is kept here beside the emission, and a narrowing that an emitter inserts has its place too. */

export interface SourceOperation {
  /** The operator, the built-in or the read, as TypeScript has it. */
  readonly operation: string
  readonly span: SourceSpan
  /** The qualified Lean names that the text of this expression has and the text of the expressions inside it has not, sorted. */
  readonly names: readonly string[]
  /** The expression calls a function value that the declaration does not write itself: a parameter, a field of one, an operation of a
   * service, what a call returned. `operation` is its name. */
  readonly calls?: "given"
}

/** The body of a function, or the value of a constant. */
type DeclarationPart = readonly TsirStmt[] | TsirExpr

type Counts = ReadonlyMap<string, number>

const OPERATORS: Readonly<Record<string, string>> = {
  add: "+", sub: "-", mul: "*", div: "/", mod: "%", neg: "-", floorDiv: "floor(/)", lt: "<", le: "<=", gt: ">", ge: ">=", eq: "===", ne: "!==",
  and: "&&", or: "||", nullish: "??",
}

/** A member of a built-in with its owner (`Array.push`); anything else has the name its id spells. */
function calleeName(id: string): string {
  const ref = builtinRef(id)
  return ref === undefined ? idName(id) : `${ref.owner}.${ref.member}`
}

const PORT_OPERATION = "pkg:effect/Context#Service.op"
/** A call of an operation of a service (`db.findUser(id)`): its receiver is the function. */
const serviceFunction = (expr: TsirExpr): TsirExpr | null => (expr.k === "libCall" && expr.model === PORT_OPERATION ? expr.receiver : null)

/** The locals of `node` that hold a function written there and are never assigned again. */
export function ownFunctions(node: DeclarationPart): ReadonlySet<string> {
  const found = new Set<string>()
  const visitor = { stmt: (s: TsirStmt): void => void (s.k === "let" && !s.mutable && s.init?.k === "lambda" && found.add(s.id)) }
  if (Array.isArray(node)) walkStmts(node as readonly TsirStmt[], visitor)
  else walkExpr(node as TsirExpr, visitor)
  return found
}

/** A name for `expr` that a reader finds on its line. */
export function operationName(expr: TsirExpr): string {
  switch (expr.k) {
    case "num":
    case "rel":
    case "logic":
      return OPERATORS[expr.op]!
    case "eq":
      return expr.negate ? "!==" : "==="
    case "libCall": {
      const fn = serviceFunction(expr)
      if (fn !== null) return operationName(fn)
      return expr.form === null ? calleeName(expr.model) : expr.form.replace(/^globalThis\.|:.*$/g, "")
    }
    case "extCall":
      return calleeName(expr.ext)
    case "call":
      return idName(expr.callee)
    case "var":
      return idName(expr.ref)
    case "field":
      return `${operationName(expr.obj)}.${expr.name}`
    case "index":
      return `${operationName(expr.arr)}[…]`
    case "assumeCast":
      return operationName(expr.arg)
    case "strConcat":
      return "string concatenation"
    case "cond":
      return "? :"
    case "not":
      return "!"
    case "typeTest":
      return expr.op
    default:
      return expr.k
  }
}

/** A qualified name of a term: `TsLean.JsNum.add`. A read of a field (`x.name`) matches too, and names no constant. */
const QUALIFIED = /[^\s()[\]{},;⟨⟩@!]+\.[^\s()[\]{},;⟨⟩]+/g

function namesOf(emission: Emission): Counts {
  const counts = new Map<string, number>()
  for (const text of [...emission.bindings, render(emission.doc)]) {
    for (const [name] of text.matchAll(QUALIFIED)) counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return counts
}

/** One expression that was emitted, with the ones emitted inside it: an expression emitted twice is there once, as it was last. */
interface Emitted {
  readonly emission: Emission
  readonly inside: ReadonlyMap<TsirExpr, Emitted>
}

/** The expressions of one declaration, kept while they are emitted: what each adds is known when all are. */
export class OperationLog {
  #inside = new Map<TsirExpr, Emitted>()

  /** Emits `expr` and keeps the emission. An expression that the translator made has no span: what it adds is of the expression
   * around it. */
  emitted(expr: TsirExpr, emit: () => Emission): Emission {
    if ((expr as { readonly span?: SourceSpan }).span === undefined) return emit()
    const outer = this.#inside
    const inside = new Map<TsirExpr, Emitted>()
    this.#inside = inside
    try {
      const emission = emit()
      outer.set(expr, { emission, inside })
      return emission
    } finally {
      this.#inside = outer
    }
  }

  /** Notes what a later `emit` emits as inside the expression that is emitted now. For a text that this expression writes itself, although
   * one inside it asks for it: noted there, its operations would be this expression's too. */
  here(): <T>(emit: () => T) => T {
    const place = this.#inside
    return (emit) => {
      const outer = this.#inside
      this.#inside = place
      try {
        return emit()
      } finally {
        this.#inside = outer
      }
    }
  }

  /** Those of the declaration whose body or value is `node`, in the order of the source: by the end of the expression, so what runs
   * first comes first. */
  operations(node: DeclarationPart): readonly SourceOperation[] {
    const found = new Map<string, { readonly operation: string; readonly span: SourceSpan; readonly names: Set<string>; readonly given: boolean }>()
    const own = ownFunctions(node)
    const visit = (expr: TsirExpr, { emission, inside }: Emitted): Counts => {
      const inner = [...inside].map(([e, emitted]) => visit(e, emitted))
      const all = namesOf(emission)
      const added = [...all].filter(([name, n]) => n > inner.reduce((sum, counts) => sum + (counts.get(name) ?? 0), 0))
      const given = serviceFunction(expr) !== null || (expr.k === "call" && expr.callee.startsWith("l:") && !own.has(expr.callee))
      if (added.length === 0 && !given) return all
      const operation = operationName(expr)
      const key = `${expr.span.file}:${expr.span.start}:${expr.span.end}:${operation}`
      const known = found.get(key) ?? { operation, span: expr.span, names: new Set<string>(), given }
      for (const [name] of added) known.names.add(name)
      found.set(key, known)
      return all
    }
    for (const [expr, emitted] of this.#inside) visit(expr, emitted)
    return [...found.values()].sort((a, b) => a.span.end - b.span.end || b.span.start - a.span.start).map((o) => ({ operation: o.operation, span: o.span, names: [...o.names].sort(), ...(o.given ? { calls: "given" as const } : {}) }))
  }
}
