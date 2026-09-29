import type { LeanDoc } from "./leandoc.ts"
import { leanDo, raw } from "./leandoc.ts"
import { print } from "./print.ts"
import type { EmitContext } from "./expr.ts"
import { coerceTo, emitExpr, emitIndex, indentBlock, tyOf } from "./expr.ts"
import { isNilType, isOptionType, leanName, localName } from "./types.ts"
import type { Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"

const NUM: TsirType = { k: "num" }
const SPAN_LOCAL = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }

/** Statement emission: TsirStmt → `do`-block lines (T-P2-05, ADR-EL-010).
 *
 * Every element of `lines` is one physical line, indented relative to the
 * block it belongs to (multi-line expression bindings are split here), so a
 * parent block can re-indent a child block uniformly with `indentBlock`.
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
  /** `do`-block lines (already rendered text, LeanDoc-ready). */
  readonly lines: readonly string[]
}

/** Can control reach the end of this statement list? Conservative: `true`
 * unless the list ends in a `return`/`throw`, or an `if` whose branches both
 * cannot complete. */
export function completesNormally(stmts: readonly TsirStmt[]): boolean {
  const last = stmts[stmts.length - 1]
  if (last === undefined) return true
  if (last.k === "return" || last.k === "throw") return false
  if (last.k === "if") return completesNormally(last.then) || completesNormally(last.else)
  return true
}

/** The terminal element of a value-returning body whose end control flow can
 * reach: TypeScript accepted the program, so a function whose result type has
 * no `undefined` cannot fall off its end (an exhaustive `if`/`switch` chain
 * over a union has no final `else`); Lean's `do` still needs a term of the
 * result type there. It is unreachable, and a model failure if it is ever
 * reached (never a wrong value). Empty for void/undefined-carrying results
 * and for bodies that always leave through `return`/`throw`. */
export function unreachableEnd(stmts: readonly TsirStmt[], result: TsirType | undefined): readonly string[] {
  if (result === undefined || !completesNormally(stmts)) return []
  if (isNilType(result) || isOptionType(result)) return []
  return ["TsLean.failModel TsLean.ModelError.unsupported"]
}

export function renderDoc(doc: LeanDoc): string {
  return print(doc)
}

/** Split multi-line strings into physical lines. */
const flat = (lines: readonly string[]): readonly string[] => lines.flatMap((l) => l.split("\n"))

/** A nested block's lines; an empty block is `pure ()` (a `do` needs an item). */
function block(lines: readonly string[], by = 2): readonly string[] {
  return indentBlock(lines.length === 0 ? ["pure ()"] : lines, by)
}

/** Render one assignment place: locals as names, field chains as `.field`,
 * index places through the array set operation. */
export function placeText(place: Place, ctx: EmitContext): string {
  switch (place.k) {
    case "local":
      return leanName(localName(String(place.local)))
    case "field":
      return `${placeText(place.base, ctx)}.${leanName(place.name)}`
    case "index": {
      const base = placeText(place.base, ctx)
      const idx = renderDoc(emitExpr(place.index, ctx).doc)
      return `TsLean.List.set ${base} ${idx}`
    }
  }
}

/** The root local of a place. */
function placeRoot(place: Place): string {
  return place.k === "local" ? leanName(localName(String(place.local))) : placeRoot(place.base)
}

/** `a.b.c := v` as a whole-value update of the root local:
 * `a := { a with b := { a.b with c := v } }`. */
function assignPlace(place: Place, value: string, ctx: EmitContext): string {
  if (place.k === "local") return `${placeText(place, ctx)} := ${value}`
  if (place.k === "index") return `${placeRoot(place)} := ${placeText(place, ctx)} ${value}`
  const update = (p: Place, v: string): string =>
    p.k === "field" ? update(p.base, `{ ${placeText(p.base, ctx)} with ${leanName(p.name)} := ${v} }`) : v
  return `${placeRoot(place)} := ${update(place, value)}`
}

/** Emit a statement list to `do` lines. Early exits inside `forOf` (Lean's
 * `for`) are allowed at depth 1; a loop-helper's own `break`/`continue` is
 * `loops.ts`'s state-recurse/return contract. */
export function emitStmts(stmts: readonly TsirStmt[], ctx: EmitContext, loopDepth = 0): StmtEmission {
  const lines: string[] = []
  for (const stmt of stmts) lines.push(...flat(emitStmt(stmt, ctx, loopDepth)))
  return { lines }
}

function emitStmt(stmt: TsirStmt, ctx: EmitContext, loopDepth: number): readonly string[] {
  switch (stmt.k) {
    case "let": {
      const name = localName(String(stmt.id)) || stmt.name
      const lean = leanName(name)
      const keyword = stmt.mutable ? "let mut" : "let"
      if (stmt.init === null) {
        ctx.locals?.set(name, stmt.type)
        return [`let mut ${lean} : ${tyOf(stmt.type, ctx)} := ${isOptionType(stmt.type) ? "none" : isNilType(stmt.type) ? "()" : "TsLean.TslValue.undef"}`]
      }
      // The initialiser is emitted BEFORE the local enters scope (`let x = x + 1` shadows).
      // `const x = a[i]` keeps the option `atIndex` returns; later uses narrow it.
      const keepsOption = stmt.init.k === "index" && !isOptionType(stmt.init.type) && !isNilType(stmt.init.type)
      const e = keepsOption ? emitIndex(stmt.init as Extract<TsirExpr, { readonly k: "index" }>, ctx, false) : coerceTo(emitExpr(stmt.init, ctx), stmt.init.type, stmt.type, ctx)
      ctx.locals?.set(name, keepsOption ? { k: "option", some: stmt.type, none: "undef" } : stmt.type)
      return [...e.bindings, `${keyword} ${lean} := ${renderDoc(e.doc)}`]
    }
    case "assign": {
      const e = emitExpr(stmt.value, ctx)
      return [...e.bindings, assignPlace(stmt.target, renderDoc(e.doc), ctx)]
    }
    case "expr": {
      // A discarded value: only its (fallible) bindings have an effect.
      return emitExpr(stmt.expr, ctx).bindings
    }
    case "if": {
      const cond = emitExpr(stmt.cond, ctx)
      const thenLines = emitStmts(stmt.then, ctx, loopDepth).lines
      const elseLines = stmt.else.length === 0 ? [] : emitStmts(stmt.else, ctx, loopDepth).lines
      return [
        ...cond.bindings,
        `if ${renderDoc(cond.doc)} then`,
        ...block(thenLines),
        ...(stmt.else.length === 0 ? [] : ["else", ...block(elseLines)]),
      ]
    }
    case "switch": {
      // SwitchCase matches are literal (CaseMatch k: literal) — Lean's match
      // needs constructor patterns, so the chain is if/else.
      const subject = emitExpr(stmt.scrutinee, ctx)
      const lines: string[] = [...subject.bindings]
      const arms = stmt.cases.map((c) => {
        const tests = c.match.values.map((v) =>
          emitExpr({ k: "eq", strict: true, negate: false, l: stmt.scrutinee, r: { k: "lit", value: v, type: NUM, span: SPAN_LOCAL } } as unknown as TsirExpr, ctx),
        )
        return {
          // A test may bind (an optional number compares through `JsNum.strictEq`,
          // T-P0-35): its bindings run before the `if` that reads it, inside the
          // `else` of the previous arm.
          bindings: tests.flatMap((t) => t.bindings),
          joined: tests.map((t) => renderDoc(t.doc)).join(" || "),
          body: block(emitStmts(c.body, ctx, loopDepth).lines),
        }
      })
      // The first arm's bindings go before the chain; a later arm with bindings
      // opens a nested `else` block so they are only run when reached.
      let depth = 0
      const pad = (ls: readonly string[]): string[] => ls.map((l) => "  ".repeat(depth) + l)
      arms.forEach((arm, i) => {
        if (i === 0) lines.push(...arm.bindings, `if ${arm.joined} then`)
        else if (arm.bindings.length === 0) lines.push(...pad([`else if ${arm.joined} then`]))
        else {
          lines.push(...pad(["else"]))
          depth += 1
          lines.push(...pad([...arm.bindings, `if ${arm.joined} then`]))
        }
        lines.push(...pad(arm.body))
      })
      if (stmt.default !== null) {
        lines.push(...pad(["else"]))
        lines.push(...pad(block(emitStmts(stmt.default, ctx, loopDepth).lines)))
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
      if (stmt.value === null) return ["return ()"]
      const e = coerceTo(emitExpr(stmt.value, ctx), stmt.value.type, ctx.resultType, ctx)
      return [...e.bindings, `return ${renderDoc(e.doc)}`]
    }
    case "throw": {
      const e = emitExpr(stmt.value, ctx)
      return [...e.bindings, `throwJs ${renderDoc(e.doc).startsWith("(") ? renderDoc(e.doc) : `(${renderDoc(e.doc)})`}`]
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
      const binding = stmt.catchBinding === null ? "e" : leanName(localName(String(stmt.catchBinding)))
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
  const name = localName(String(binding))
  if (ctx.locals !== undefined && iterable.type.k === "array") ctx.locals.set(name, iterable.type.elem)
  // Lean's `for` supports early return at depth 1; nested early exit is
  // refused (ADR-EL-010).
  const iter = renderDoc(iterableEmission.doc)
  return [
    ...iterableEmission.bindings,
    `for ${leanName(name)} in ${/^[\w.«»']+$/.test(iter) || iter.startsWith("(") ? iter : `(${iter})`} do`,
    ...block(emitStmts(body, ctx, loopDepth + 1).lines),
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
