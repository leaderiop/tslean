import type { LeanDoc } from "./leandoc.ts"
import { app, binop, ident, lambda, leanDo, leanIf, lit, paren, proj, raw } from "./leandoc.ts"
import { print } from "./print.ts"
import type { TsirExpr, TsirStmt } from "@ts-lean/tsir"

/** Expression emission: TsirExpr → Lean terms in the `JsResult` carrier via
 * `do` (T-P2-04, ADR-EL-007/008).
 *
 * Fallibility table (pure stays pure — R-6 keeps proofs small):
 *   monadic  num (checked JsNum ops), index, field (optional chain), call,
 *            libCall, extCall, lambda whose effect summary is effectful
 *   pure     lit, libConst, var, strConcat, eq, logic, not, cond, object,
 *            spreadUpdate, array, typeTest, assumeCast, pure lambdas
 *
 * ANF: fallible sub-terms are bound `let x ← e` in LEFT-TO-RIGHT JS
 * evaluation order — even where the Lean term could legally reorder pure
 * parts, the emitted order mirrors the source so replayed diagnostics and
 * proofs line up with the JS program. */

/** `TsirExpr["num"]["op"]` → `TsLean.Num` function (1:1 by design; the
 * coverage test asserts every NumOp has a row). */
export const NUM_OP_TABLE: Readonly<Record<string, string>> = {
  add: "TsLean.Num.add",
  sub: "TsLean.Num.sub",
  mul: "TsLean.Num.mul",
  div: "TsLean.Num.div",
  mod: "TsLean.Num.mod",
  neg: "TsLean.Num.neg",
  floorDiv: "TsLean.Num.floorDiv",
  truncDiv: "TsLean.Num.truncDiv",
  lt: "TsLean.Num.lt",
  le: "TsLean.Num.le",
  gt: "TsLean.Num.gt",
  ge: "TsLean.Num.ge",
  eq: "TsLean.Num.eq",
  ne: "TsLean.Num.ne",
}

export const NUM_OPS: readonly string[] = Object.keys(NUM_OP_TABLE)

/** Every NumOp in the TSIR schema must have a table row. */
export function allNumOpsCovered(schemaOps: readonly string[]): boolean {
  return schemaOps.every((op) => NUM_OP_TABLE[op] !== undefined)
}

/** The operations whose lowering is fallible (bind with `←`). */
export function isMonadic(expr: TsirExpr): boolean {
  switch (expr.k) {
    case "num":
    case "index":
    case "call":
    case "libCall":
    case "extCall":
      return true
    case "field":
      return expr.optionalChain
    case "lambda":
      return expr.captures.length > 0
    default:
      return false
  }
}

export interface Emission {
  /** Bindings preceding the value, in evaluation order (`let x ← e`). */
  readonly bindings: readonly string[]
  /** The final term. */
  readonly doc: LeanDoc
}

export interface EmitContext {
  fresh: (base: string) => string
  /** Name of the result binding inside specs (`__result`). */
  readonly resultName?: string
}

export function emitExpr(expr: TsirExpr, ctx: EmitContext): Emission {
  switch (expr.k) {
    case "lit": {
      if (expr.value === null) return { bindings: [], doc: ident("JsNum.nan") }
      if (typeof expr.value === "object" && "bigint" in expr.value) {
        return { bindings: [], doc: app(ident("TsLean.Num.ofBigInt"), paren(lit(expr.value.bigint))) }
      }
      if (typeof expr.value === "number") {
        return { bindings: [], doc: app(ident("TsLean.Num.ofInt"), lit(String(expr.value))) }
      }
      if (typeof expr.value === "boolean") {
        return { bindings: [], doc: ident(expr.value ? "true" : "false") }
      }
      return { bindings: [], doc: app(ident("TsLean.JsString.ofUtf16"), lit(expr.value)) }
    }
    case "libConst":
      return { bindings: [], doc: ident(expr.model.replace(/^lib:/, "TsLean.").replaceAll(/[^a-zA-Z0-9.]/g, "_")) }
    case "var": {
      const name = String(expr.ref).replace(/^l:/, "").replace(/^v:[^#]*#/, "").replace(/^.*[/#]/, "")
      return { bindings: [], doc: ident(name === "__result" ? (ctx.resultName ?? "__result") : name) }
    }
    case "num": {
      const fn = NUM_OP_TABLE[expr.op]
      if (fn === undefined) throw new Error(`emitExpr: NumOp ${expr.op} has no TsLean.Num mapping`)
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      return {
        bindings,
        doc: app(ident(fn), ...argDocs.map((d) => paren(d))),
      }
    }
    case "strConcat": {
      const { bindings, argDocs } = emitArgs(expr.parts, ctx)
      const parts = argDocs.map((d) => paren(app(ident("TsLean.JsString.ofUtf16"), paren(d))))
      const combined = parts.length === 0 ? ident("\"\"") : parts.reduce((l, r) => paren(binop("++", l, r)))
      return { bindings, doc: combined }
    }
    case "eq": {
      const l = emitExpr(expr.l, ctx)
      const r = emitExpr(expr.r, ctx)
      const doc = expr.negate
        ? app(ident("!"), paren(binop("==", l.doc, r.doc)))
        : binop("==", l.doc, r.doc)
      return { bindings: [...l.bindings, ...r.bindings], doc }
    }
    case "not": {
      const inner = emitExpr(expr.arg, ctx)
      return { bindings: inner.bindings, doc: app(ident("!"), paren(inner.doc)) }
    }
    case "logic": {
      // Short-circuit keeps the right side as a thunk under the Lean match —
      // emitted textually as `&&`/`||` over the JsResult-pure operands; the
      // `??` case binds only when the left is null/undefined.
      const l = emitExpr(expr.l, ctx)
      if (expr.op === "nullish") {
        const r = emitExpr(expr.r, ctx)
        return {
          bindings: [...l.bindings, ...r.bindings],
          doc: paren(app(ident("TsLean.Logic.nullish"), paren(l.doc), lambda([], r.doc))),
        }
      }
      const r = emitExpr(expr.r, ctx)
      const op = expr.op === "and" ? "&&" : "||"
      return { bindings: [...l.bindings, ...r.bindings], doc: paren(binop(op, l.doc, r.doc)) }
    }
    case "cond": {
      const t = emitExpr(expr.test, ctx)
      const a = emitExpr(expr.then, ctx)
      const b = emitExpr(expr.else, ctx)
      return {
        bindings: [...t.bindings, ...a.bindings, ...b.bindings],
        doc: paren(leanIf(t.doc, a.doc, b.doc)),
      }
    }
    case "field": {
      const obj = emitExpr(expr.obj, ctx)
      if (expr.optionalChain) {
        const binding = ctx.fresh("opt")
        return {
          bindings: [...obj.bindings, `let ${binding} ← TsLean.Option.chain ${render(obj.doc)}`],
          doc: ident(binding),
        }
      }
      return { bindings: obj.bindings, doc: proj(obj.doc, expr.name) }
    }
    case "index": {
      const arr = emitExpr(expr.arr, ctx)
      const idx = emitExpr(expr.index, ctx)
      const binding = ctx.fresh("idx")
      return {
        bindings: [...arr.bindings, ...idx.bindings, `let ${binding} ← TsLean.Array.atIndex ${render(arr.doc)} ${render(paren(idx.doc))}`],
        doc: ident(binding),
      }
    }
    case "call": {
      const calleeName = String(expr.callee).replace(/^l:/, "").replace(/^v:[^#]*#/, "").replace(/^.*[/#]/, "")
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      const binding = ctx.fresh(calleeName)
      return {
        bindings: [...bindings, `let ${binding} ← ${calleeName} ${argDocs.map((d) => render(paren(d))).join(" ")}`],
        doc: ident(binding),
      }
    }
    case "libCall": {
      const model = expr.model.replace(/^lib:/, "TsLean.").replaceAll(/[^a-zA-Z0-9.]/g, "_")
      const receiver = expr.receiver === null ? [] : [emitExpr(expr.receiver, ctx)]
      const receiverBindings = receiver.flatMap((r) => r.bindings)
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      const binding = ctx.fresh(model.split(".").pop() ?? "lib")
      const all = [...receiverBindings, ...bindings]
      const applied = [receiver.length > 0 ? render(paren(receiver[0]!.doc)) : "", ...argDocs.map((d) => render(paren(d)))]
        .filter((s) => s !== "")
        .join(" ")
      return {
        bindings: [...all, `let ${binding} ← ${model} ${applied}`.trimEnd()],
        doc: ident(binding),
      }
    }
    case "extCall": {
      const ext = expr.ext.replace(/^x:/, "ext_").replaceAll(/[^a-zA-Z0-9_]/g, "_")
      const { bindings, argDocs } = emitArgs(expr.args, ctx)
      const binding = ctx.fresh(ext)
      return {
        bindings: [...bindings, `let ${binding} ← TsLeanCorpus.External.${ext} ${argDocs.map((d) => render(paren(d))).join(" ")}`],
        doc: ident(binding),
      }
    }
    case "object": {
      const fieldEmissions = expr.fields.map((f) => ({ name: f.name, emitted: emitExpr(f.value, ctx) }))
      const bindings = fieldEmissions.flatMap((f) => f.emitted.bindings)
      const ctor = `TsLeanCorpus.${expr.decl.replace(/^t:[^#]*#/, "")}.mk`
      return {
        bindings,
        doc: paren(app(ident(ctor), ...fieldEmissions.map((f) => paren(f.emitted.doc)))),
      }
    }
    case "spreadUpdate": {
      const base = emitExpr(expr.base, ctx)
      const fieldEmissions = expr.fields.map((f) => ({ name: f.name, emitted: emitExpr(f.value, ctx) }))
      const bindings = [...base.bindings, ...fieldEmissions.flatMap((f) => f.emitted.bindings)]
      const withFields = fieldEmissions.map((f) => `${f.name} := ${render(f.emitted.doc)}`).join(", ")
      return { bindings, doc: paren(app(ident("TsLean.Record.update"), paren(base.doc), raw(`{ ${withFields} }`))) }
    }
    case "array": {
      const itemEmissions = expr.items.map((item) => emitExpr(item.value, ctx))
      const bindings = itemEmissions.flatMap((e) => e.bindings)
      const items = itemEmissions.map((e) => render(paren(e.doc))).join(", ")
      return { bindings, doc: paren(app(ident("TsLean.List.ofArray"), raw(`[${items}]`))) }
    }
    case "lambda": {
      const paramNames = expr.params.map((p) => p.name)
      if (Array.isArray(expr.body)) {
        const stmts = expr.body as readonly TsirStmt[]
        const bodyDoc = stmts.length === 1 && (stmts[0] as { readonly k: string }).k === "return"
          ? emitExpr((stmts[0] as unknown as { readonly value: TsirExpr }).value, ctx).doc
          : lit("-- statement body: T-P2-05")
        return { bindings: [], doc: paren(lambda(paramNames, bodyDoc)) }
      }
      const inner = emitExpr(expr.body as TsirExpr, ctx)
      const doc = inner.bindings.length === 0
        ? paren(lambda(paramNames, inner.doc))
        : paren(lambda(paramNames, paren(leanDo([...inner.bindings.map((b) => raw(b)), inner.doc]))))
      return { bindings: [], doc }
    }
    case "typeTest": {
      const arg = emitExpr(expr.arg, ctx)
      const test = expr.op === "isUndef" || expr.op === "isNull"
        ? app(ident(expr.op === "isUndef" ? "TsLean.Value.isUndef" : "TsLean.Value.isNull"), paren(arg.doc))
        : expr.op === "isArray"
          ? app(ident("TsLean.Value.isArray"), paren(arg.doc))
          : expr.op === "typeof"
            ? app(ident("TsLean.Value.typeofEq"), paren(arg.doc), lit(String(expr.value ?? "")))
            : app(ident("TsLean.Value.tagEq"), paren(arg.doc), lit(String(expr.value ?? "")))
      return { bindings: arg.bindings, doc: test }
    }
    case "yieldStar": {
      // Generator delegation: the inner generator's yields re-emitted by the
      // outer one — monadic (the delegated generator can fail).
      const arg = emitExpr(expr.arg, ctx)
      const binding = ctx.fresh("delegated")
      return {
        bindings: [...arg.bindings, `let ${binding} ← TsLean.Generator.yieldStar ${render(paren(arg.doc))}`],
        doc: ident(binding),
      }
    }
    default: {
      const never: never = expr
      throw new Error(`emitExpr: unreachable kind ${String((never as { k: string }).k)}`)
    }
    case "assumeCast": {
      // The cast is an ASSUMED input-domain fact: emit the value unchanged
      // and carry the assumption id as a comment marker on the binding.
      const arg = emitExpr(expr.arg, ctx)
      return {
        bindings: [...arg.bindings, `-- assumeCast ${expr.assumption}`],
        doc: arg.doc,
      }
    }
  }
}

function emitArgs(args: readonly TsirExpr[], ctx: EmitContext): { readonly bindings: readonly string[]; readonly argDocs: readonly LeanDoc[] } {
  // Left-to-right binding order is the JS evaluation order (task
  // instruction 1): each argument's bindings land before the next
  // argument's, even when the final term could reorder them.
  const bindings: string[] = []
  const argDocs: LeanDoc[] = []
  for (const arg of args) {
    const emitted = emitExpr(arg, ctx)
    bindings.push(...emitted.bindings)
    argDocs.push(emitted.doc)
  }
  return { bindings, argDocs }
}

function render(doc: LeanDoc): string {
  return print(doc)
}

/** Emit one expression as a complete `do` block body (bindings + value). */
export function emitExprDo(expr: TsirExpr, ctx: EmitContext): string {
  const { bindings, doc } = emitExpr(expr, ctx)
  return [""].concat(bindings).concat([render(doc)]).join("\n").replace(/^\n/, "")
}
