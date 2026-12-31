import { addReaching, idName, stronglyConnected, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { SourceSpan, TsirExpr, TsirProgram, TsirStmt, TsirVisitor } from "@ts-lean/tsir"
import { REALM_ASSUMPTIONS } from "./ownership/realm.ts"
import type { DateReliance } from "./ownership/realm.ts"
import { completesNormally } from "./tsir-completion.ts"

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

/** Every `try` that can answer for a full stack, by declaration in source order. The stack can be full in its body where a call of the body leads
 * to a function that calls itself, or where the declaration itself runs inside such a function, at any depth: then any call can be the one too many.
 * A function that is only mentioned counts as called. A function of a body that calls itself is refused (TSL-E213, TSL-E214, TSL-E232), so only declarations can. */
export function caughtOverflows(program: TsirProgram): DateReliance[] {
  const decls = program.modules.flatMap((module) => [
    ...module.functions.map((fn) => ({ id: fn.id, walk: inBody(fn.body) })),
    ...module.constants.map((constant) => ({ id: constant.id, walk: inValue(constant.value) })),
  ])
  const mentions = new Map(decls.map(({ id, walk }): [string, ReadonlySet<string>] => [id, namesOf(walk)]))
  const next = (id: string): ReadonlySet<string> => mentions.get(id) ?? new Set()
  const recursive = new Set(stronglyConnected(mentions.keys(), next).filter((group) => group.length > 1 || next(group[0]!).has(group[0]!)).flat())
  const leads = addReaching(new Set(recursive), mentions.keys(), next)
  // A set is walked with what is added to it on the way.
  const inside = new Set(recursive)
  for (const id of inside) for (const called of next(id)) if (mentions.has(called)) inside.add(called)

  const out: DateReliance[] = []
  for (const { id, walk } of decls) {
    const found: { readonly span: SourceSpan; readonly what: string }[] = []
    walk({
      stmt: (s) => {
        if (s.k !== "try" || !swallows(s)) return
        let first: { readonly span: SourceSpan; readonly what: string } | undefined
        inBody(s.body)({
          expr: (e) => {
            const name = e.k === "call" ? e.callee : e.k === "var" ? e.ref : undefined
            const isRecursion = name !== undefined && leads.has(name)
            const isCall = e.k === "call" || e.k === "libCall" || e.k === "extCall"
            if (!isRecursion && !(isCall && inside.has(id))) return
            if (first !== undefined && first.span.start <= e.span.start) return
            first = { span: e.span, what: isRecursion ? `\`${idName(name as never)}\` ${recursive.has(name) ? "" : "leads to a function that "}can call itself without a bound that the program shows` : "it runs inside a function that calls itself, so any call can be the one too many" }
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
