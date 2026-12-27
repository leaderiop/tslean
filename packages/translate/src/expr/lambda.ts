import { pushAll } from "@ts-lean/tsir"
import type { Place, TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { writeBacksOf } from "../backward-mode.ts"
import { rebindStatements } from "../builders.ts"
import { raw } from "../leandoc.ts"
import { assignedOuterLocals } from "../loops.ts"
import { mangleIdent } from "../names.ts"
import { refuse } from "../refusal.ts"
import type { DeclarationScope } from "../scope.ts"
import { emitStmts, unreachableEnd } from "../stmt.ts"
import { arg, indentBlock, pure, tyOf } from "./emission.ts"
import type { Emission } from "./emission.ts"
import { emitExpr } from "./emit.ts"

/** A function expression. */
export function emitLambda(expr: Extract<TsirExpr, { readonly k: "lambda" }>, ctx: DeclarationScope): Emission {
  // Every lambda is emitted in `JsResult ε`: its Lean shape is
  // `A → … → TsLean.JsResult ε R`, the shape the signature-keyed
  // externals (`externalSignature`) and `TsLean.Array.*M` expect.
  const names = expr.params.map((p) => ctx.lean.local(String(p.id)) || p.name)
  const params = expr.params.map((p, i) => `(${mangleIdent(names[i]!)} : ${tyOf(p.type, ctx)})`)
  const locals = new Map(ctx.locals)
  expr.params.forEach((p) => locals.set(String(p.id), p.type))
  const result = expr.type.k === "fn" ? expr.type.result : undefined
  // A lambda's `return` is its own; its `throw` still carries the post-state its enclosing backward function has.
  const inner: DeclarationScope = { ...ctx, carrying: false, locals, resultType: result ?? ctx.resultType, backward: ctx.backward === null ? null : { ...ctx.backward, returns: false } }
  const lines: string[] = []
  if (Array.isArray(expr.body)) {
    // A parameter the body reassigns is a mutable local (a Lean
    // parameter is not); the front-end refuses it today (TSL-E230).
    const body = expr.body as readonly TsirStmt[]
    const writeBacks = (call: Extract<TsirExpr, { readonly k: "call" }>): readonly (Place | null)[] => writeBacksOf(call, ctx.program)
    const reassigned = new Set(assignedOuterLocals(body, ctx.lean.local, writeBacks))
    // A call of a backward function inside a lambda would write back to a local of the enclosing scope (a Lean
    // closure cannot assign it), or to a parameter of the lambda (its caller's object is updated in JavaScript; the
    // lambda's copy is all Lean updates): outside the emission.
    const plain = new Set(assignedOuterLocals(body, ctx.lean.local))
    const captured = [...reassigned].filter((n) => !plain.has(n))
    if (captured.length > 0) {
      refuse("TSL-E500", `a call of a backward function inside a lambda writes back to ${captured.map((n) => `\`${n}\``).join(", ")}, a local of the enclosing scope or a parameter of the lambda (a closure cannot assign the first; the update to the second would not reach the lambda's caller)`)
    }
    pushAll(lines, names.filter((n) => reassigned.has(n)).map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`))
    // An owned builder the lambda body declares is rebound in that body (T-P2-140, `localBuilderRebindings`).
    pushAll(lines, emitStmts(rebindStatements(body, ctx.rebindings), inner).lines)
    pushAll(lines, unreachableEnd(body, result))
  } else {
    const body = expr.body as TsirExpr
    const e = emitExpr(body, inner)
    pushAll(lines, e.bindings)
    lines.push(`pure ${arg(e.doc)}`)
  }
  if (lines.length === 0) lines.push("pure ()")
  return pure(raw(`(fun ${params.length === 0 ? "()" : params.join(" ")} => do\n${indentBlock(lines, 4).join("\n")})`))
}
