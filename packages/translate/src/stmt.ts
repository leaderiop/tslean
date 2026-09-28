import type { LeanDoc } from "./leandoc.ts"
import { ident, leanDo, leanIf, leanMatch, raw } from "./leandoc.ts"
import { print } from "./print.ts"
import type { EmitContext } from "./expr.ts"

const NUM: TsirType = { k: "num" }
const SPAN_LOCAL = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }
import { emitExpr, isMonadic } from "./expr.ts"
import type { Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"

/** Statement emission: TsirStmt → `do`-block lines (T-P2-05, ADR-EL-010).
 *
 * Loops live in `loops.ts` (`while`/`for`/`doWhile` become a local
 * `partial_fixpoint` helper whose parameters are the loop-carried mutable
 * locals; `forOf` becomes Lean's `for x in xs do`).
 *
 * `finally` semantics (the pitfall): the block runs on normal completion,
 * on `throw` and on `return`; a `return`/`throw` inside `finally` overrides
 * — that override is a v0 refusal, so the sequencing emitted here is plain:
 * run the body, run the finalizer, propagate the outcome. */

export interface StmtEmission {
  /** `do`-block lines (already rendered text, LeanDo-ready). */
  readonly lines: readonly string[]
}

export function renderDoc(doc: LeanDoc): string {
  return print(doc)
}

/** Render one assignment place: locals as names, field chains as `.field`,
 * index places through the array set operation. */
export function placeText(place: Place, ctx: EmitContext): string {
  switch (place.k) {
    case "local":
      return String(place.local).replace(/^l:/, "").replace(/^.*[/#]/, "")
    case "field":
      return `${placeText(place.base, ctx)}.${place.name}`
    case "index": {
      const base = placeText(place.base, ctx)
      const idx = renderDoc(emitExpr(place.index, ctx).doc)
      return `TsLean.List.set ${base} ${idx}`
    }
  }
}

/** Emit a statement list to `do` lines. Early exits inside `forOf` (Lean's
 * `for`) are allowed at depth 1; a loop-helper's own `break`/`continue` is
 * `loops.ts`'s state-recurse/return contract. */
export function emitStmts(stmts: readonly TsirStmt[], ctx: EmitContext, loopDepth = 0): StmtEmission {
  const lines: string[] = []
  for (const stmt of stmts) lines.push(...emitStmt(stmt, ctx, loopDepth))
  return { lines }
}

function emitStmt(stmt: TsirStmt, ctx: EmitContext, loopDepth: number): readonly string[] {
  switch (stmt.k) {
    case "let": {
      const name = String(stmt.id).replace(/^l:/, "").replace(/^.*[/#]/, "") || stmt.name
      if (stmt.init === null) return [`${name} := TsLean.Value.undef`]
      const e = emitExpr(stmt.init, ctx)
      const bind = isMonadic(stmt.init) ? "←" : ":="
      return [...e.bindings, `let ${name} ${bind} ${renderDoc(e.doc)}`]
    }
    case "assign": {
      const e = emitExpr(stmt.value, ctx)
      const target = placeText(stmt.target, ctx)
      const bind = isMonadic(stmt.value) ? "←" : ":="
      return [...e.bindings, `${target} ${bind} ${renderDoc(e.doc)}`]
    }
    case "expr": {
      const e = emitExpr(stmt.expr, ctx)
      const rendered = renderDoc(e.doc)
      return [...e.bindings, rendered.startsWith("(") ? rendered : `let _ ← ${rendered}`]
    }
    case "if": {
      const cond = emitExpr(stmt.cond, ctx)
      const thenLines = emitStmts(stmt.then, ctx, loopDepth).lines.map((l) => `  ${l}`)
      const elseLines = stmt.else.length === 0 ? [] : emitStmts(stmt.else, ctx, loopDepth).lines.map((l) => `  ${l}`)
      return [
        ...cond.bindings,
        `if ${renderDoc(cond.doc)} then`,
        ...thenLines,
        ...(stmt.else.length === 0 ? [] : ["else", ...elseLines]),
      ]
    }
    case "switch": {
      // SwitchCase matches are literal (CaseMatch k: literal) — Lean's match
      // needs constructor patterns, so the chain is if/else.
      const subject = emitExpr(stmt.scrutinee, ctx)
      const lines: string[] = [...subject.bindings]
      stmt.cases.forEach((c, i) => {
        const values = c.match.values
        const tests = values.map((v) =>
          emitExpr({ k: "eq", strict: true, negate: false, l: stmt.scrutinee, r: { k: "lit", value: v, type: NUM, span: SPAN_LOCAL } } as unknown as TsirExpr, ctx),
        )
        const body = emitStmts(c.body, ctx, loopDepth).lines.map((l) => `  ${l}`)
        const joined = tests.map((t) => renderDoc(t.doc)).join(" || ")
        if (i === 0) {
          lines.push(`if ${joined} then`)
        } else {
          lines.push(`else if ${joined} then`)
        }
        lines.push(...body)
      })
      if (stmt.default !== null) {
        lines.push("else")
        lines.push(...emitStmts(stmt.default, ctx, loopDepth).lines.map((l) => `  ${l}`))
      }
      return lines
    }
    case "forOf":
      return emitForOf(stmt.binding, stmt.iterable, stmt.body, ctx, loopDepth)
    case "loop":
      return [`-- loop: emitted by loops.ts (partial_fixpoint helper)`]
    case "break": {
      if (loopDepth > 1) {
        return [`-- TSL-E5xx: early exit across nested loops is refused (ADR-EL-010)`]
      }
      return ["break"]
    }
    case "continue": {
      if (loopDepth > 1) {
        return [`-- TSL-E5xx: continue across nested loops is refused (ADR-EL-010)`]
      }
      return ["continue"]
    }
    case "return": {
      if (stmt.value === null) return ["return"]
      const e = emitExpr(stmt.value, ctx)
      return [...e.bindings, `return ${renderDoc(e.doc)}`]
    }
    case "throw": {
      const e = emitExpr(stmt.value, ctx)
      return [...e.bindings, `throwJs ${renderDoc(e.doc)}`]
    }
    case "try": {
      if (stmt.finalizer !== null) {
        const finalizerReturns = containsEarlyExit(stmt.finalizer)
        if (finalizerReturns) {
          return [`-- TSL-E5xx: return/throw inside finally is refused (v0: the override semantics are not modeled)`]
        }
      }
      const bodyLines = emitStmts(stmt.body, ctx, loopDepth).lines
      if (stmt.handler === null) {
        // try/finally only: sequence the finalizer after the body.
        return [...bodyLines, ...emitStmts(stmt.finalizer ?? [], ctx, loopDepth).lines]
      }
      const handlerLines = emitStmts(stmt.handler, ctx, loopDepth).lines.map((l) => `  ${l}`)
      const binding = stmt.catchBinding === null ? "e" : String(stmt.catchBinding).replace(/^l:/, "").replace(/^.*[/#]/, "")
      return [
        "TsLean.tryCatch",
        "  (do",
        ...bodyLines.map((l) => `    ${l}`),
        "  )",
        `  (fun ${binding} =>`,
        ...handlerLines.map((l) => `  ${l}`),
        "  )",
        ...(stmt.finalizer === null ? [] : emitStmts(stmt.finalizer, ctx, loopDepth).lines),
      ]
    }
    case "genBlock":
      return [`-- genBlock ${stmt.lib}: the block-owner lowering (T-P0-09) supplies the body`]
  }
}

function emitForOf(binding: string, iterable: TsirExpr, body: readonly TsirStmt[], ctx: EmitContext, loopDepth: number): readonly string[] {
  const iterableEmission = emitExpr(iterable, ctx)
  const name = String(binding).replace(/^l:/, "").replace(/^.*[/#]/, "")
  // Lean's `for` supports early return at depth 1; nested early exit is
  // refused (ADR-EL-010).
  return [
    ...iterableEmission.bindings,
    `for ${name} in ${renderDoc(iterableEmission.doc)} do`,
    ...emitStmts(body, ctx, loopDepth + 1).lines.map((l) => `  ${l}`),
  ]
}

/** Does this statement list contain a `return` or `throw` (the finally
 * override refusal)? */
export function containsEarlyExit(stmts: readonly TsirStmt[]): boolean {
  for (const stmt of stmts) {
    if (stmt.k === "return" || stmt.k === "throw") return true
    if (stmt.k === "if" && (containsEarlyExit(stmt.then) || containsEarlyExit(stmt.else))) return true
    if (stmt.k === "switch") {
      if (stmt.cases.some((c) => containsEarlyExit(c.body))) return true
      if (stmt.default !== null && containsEarlyExit(stmt.default)) return true
    }
    if (stmt.k === "try") {
      if (containsEarlyExit(stmt.body)) return true
      if (stmt.handler !== null && containsEarlyExit(stmt.handler)) return true
      if (stmt.finalizer !== null && containsEarlyExit(stmt.finalizer)) return true
    }
  }
  return false
}

/** Emit a statement list as a complete LeanDoc `do` block. */
export function emitStmtsDo(stmts: readonly TsirStmt[], ctx: EmitContext): LeanDoc {
  return leanDo(emitStmts(stmts, ctx).lines.map((l) => raw(l)))
}
