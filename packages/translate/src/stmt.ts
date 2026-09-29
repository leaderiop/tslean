import type { LeanDoc } from "./leandoc.ts"
import { leanDo, raw } from "./leandoc.ts"
import { print } from "./print.ts"
import type { EmitContext } from "./expr.ts"
import { coerceTo, emitExpr, emitIndex, indentBlock, tyOf } from "./expr.ts"
import { isNilType, isOptionType, leanName, localName } from "./types.ts"
import { assignedOuterLocals } from "./loops.ts"
import { assertNever, refuse } from "./refusal.ts"
import type { Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"

const NUM: TsirType = { k: "num" }
const SPAN_LOCAL = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }

/** Statement emission: TsirStmt → `do`-block lines (T-P2-05, ADR-EL-010).
 *
 * Every element of `lines` is one physical line, indented relative to the
 * block it belongs to (multi-line expression bindings are split here), so a
 * parent block can re-indent a child block uniformly with `indentBlock`.
 *
 * `forOf` over an array becomes Lean's `for x in xs do`. Every construct this
 * emitter cannot translate exactly is a registered refusal (`refusal.ts`,
 * `TSL-E5NN`) of the whole declaration — never a comment in place of the
 * statement, which would compile and compute as if it were absent (T-P2-32):
 * `while`/`for (;;)`/`do … while` loops, `break`/`continue` naming a loop
 * other than the innermost one, a `break` that leaves a `switch` case early,
 * `return`/`break`/`continue` out of a `try` block (its body is a separate
 * `do` term), `try … finally`, and a `try` that assigns an enclosing local. */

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
    case "index":
      // The front-end refuses an interior index write (TSL-E314); a TSIR that
      // carries one anyway has no facade operation to emit.
      return refuse("TSL-E500", "an assignment to an array element (`xs[i] = v`) has no emission")
    default:
      return assertNever(place, "assignment place")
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

/** Where a statement sits: the enclosing Lean `for` loops (translated
 * `for…of`, label per loop, innermost last), whether the innermost statement an
 * unlabeled `break` leaves is a `switch`, and whether it is inside a `try`
 * body or handler (a separate `do` term: `return` would leave only that term). */
interface Scope {
  readonly labels: readonly (string | null)[]
  readonly loopsInTry: number
  readonly inSwitch: boolean
  readonly inTry: boolean
}

const ROOT: Scope = { labels: [], loopsInTry: 0, inSwitch: false, inTry: false }

/** Emit a statement list to `do` lines (a function or lambda body). */
export function emitStmts(stmts: readonly TsirStmt[], ctx: EmitContext): StmtEmission {
  return emitIn(stmts, ctx, ROOT)
}

function emitIn(stmts: readonly TsirStmt[], ctx: EmitContext, scope: Scope): StmtEmission {
  const lines: string[] = []
  for (const stmt of stmts) lines.push(...flat(emitStmt(stmt, ctx, scope)))
  return { lines }
}

/** A `break`/`continue` must leave exactly the innermost Lean `for` (Lean's
 * own `break`/`continue`), from the same `do` block. */
function jump(kind: "break" | "continue", label: string | null, scope: Scope): readonly string[] {
  if (kind === "break" && label === null && scope.inSwitch) {
    return refuse("TSL-E506", "a `break` leaves a `switch` case before its end")
  }
  const innermost = scope.labels[scope.labels.length - 1]
  if (innermost === undefined) return refuse("TSL-E500", `\`${kind}\` outside a translated loop has no emission`)
  if (label !== null && innermost !== label) {
    return refuse("TSL-E500", `\`${kind} ${label}\` leaves a loop other than the innermost one`)
  }
  if (scope.inTry && scope.loopsInTry === 0) {
    return refuse("TSL-E500", `\`${kind}\` out of a \`try\` block has no emission`)
  }
  return [kind]
}

/** A case body without its closing `break` (the `switch`'s own exit, a no-op
 * at the end of the case). */
function withoutClosingBreak(body: readonly TsirStmt[]): readonly TsirStmt[] {
  const last = body[body.length - 1]
  return last !== undefined && last.k === "break" && last.label === null ? body.slice(0, -1) : body
}

function emitStmt(stmt: TsirStmt, ctx: EmitContext, scope: Scope): readonly string[] {
  switch (stmt.k) {
    case "let": {
      const name = localName(String(stmt.id)) || stmt.name
      const lean = leanName(name)
      const keyword = stmt.mutable ? "let mut" : "let"
      if (stmt.init === null) {
        if (!isOptionType(stmt.type) && !isNilType(stmt.type)) {
          return refuse("TSL-E508", `\`let ${stmt.name}\` has no initialiser and its type has no \`undefined\` to start from`)
        }
        ctx.locals?.set(name, stmt.type)
        return [`let mut ${lean} : ${tyOf(stmt.type, ctx)} := ${isOptionType(stmt.type) ? "none" : "()"}`]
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
      const thenLines = emitIn(stmt.then, ctx, scope).lines
      const elseLines = stmt.else.length === 0 ? [] : emitIn(stmt.else, ctx, scope).lines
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
      const caseScope: Scope = { ...scope, inSwitch: true }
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
          body: block(emitIn(withoutClosingBreak(c.body), ctx, caseScope).lines),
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
        lines.push(...pad(block(emitIn(withoutClosingBreak(stmt.default), ctx, caseScope).lines)))
      }
      return lines
    }
    case "forOf":
      return emitForOf(stmt.binding, stmt.iterable, stmt.body, stmt.label, ctx, scope)
    case "loop":
      return refuse("TSL-E500", `a \`${stmt.kind === "doWhile" ? "do … while" : stmt.kind === "for" ? "for (;;)" : "while"}\` loop has no emission yet (T-P2-32)`)
    case "break":
    case "continue":
      return jump(stmt.k, stmt.label, scope)
    case "return": {
      if (scope.inTry) return refuse("TSL-E500", "`return` out of a `try` block has no emission")
      if (stmt.value === null) return ["return ()"]
      const e = coerceTo(emitExpr(stmt.value, ctx), stmt.value.type, ctx.resultType, ctx)
      return [...e.bindings, `return ${renderDoc(e.doc)}`]
    }
    case "throw": {
      const e = emitExpr(stmt.value, ctx)
      return [...e.bindings, `throwJs ${renderDoc(e.doc).startsWith("(") ? renderDoc(e.doc) : `(${renderDoc(e.doc)})`}`]
    }
    case "try": {
      // The body and the handler are separate `do` terms: an assignment to an
      // enclosing local inside them cannot reach the enclosing block (and on
      // the throw path the post-state would be lost), a `return` would leave
      // only the term. `finally` must run on the throw path too, which a
      // sequenced finalizer does not.
      const writes = assignedOuterLocals([stmt])
      if (writes.length > 0) return refuse("TSL-E505", `the \`try\` statement assigns ${writes.map((w) => `\`${w}\``).join(", ")}, declared outside it`)
      if (stmt.finalizer !== null) return refuse("TSL-E500", "`try … finally` has no emission yet (the finalizer must also run on the throw path)")
      const inner: Scope = { ...scope, loopsInTry: 0, inTry: true, inSwitch: false }
      const bodyLines = emitIn(stmt.body, ctx, inner).lines
      if (stmt.handler === null) return bodyLines
      const handlerLines = emitIn(stmt.handler, ctx, inner).lines
      const binding = stmt.catchBinding === null ? "e" : leanName(localName(String(stmt.catchBinding)))
      return [
        "TsLean.tryCatch",
        "  (do",
        ...indentBlock([...bodyLines, "pure ()"], 4),
        "  )",
        `  (fun ${binding} => do`,
        ...indentBlock([...handlerLines, "pure ()"], 4),
        "  )",
      ]
    }
    case "genBlock":
      return refuse("TSL-E500", `a generator block (\`${stmt.lib}\`) has no emission (library adapters, P5)`)
    default:
      return assertNever(stmt, "TSIR statement")
  }
}

function emitForOf(binding: string, iterable: TsirExpr, body: readonly TsirStmt[], label: string | null, ctx: EmitContext, scope: Scope): readonly string[] {
  if (iterable.type.k !== "array") return refuse("TSL-E500", `\`for…of\` over a ${iterable.type.k} value has no emission (only arrays)`)
  const iterableEmission = emitExpr(iterable, ctx)
  const name = localName(String(binding))
  if (ctx.locals !== undefined) ctx.locals.set(name, iterable.type.elem)
  const iter = renderDoc(iterableEmission.doc)
  const inner: Scope = { ...scope, labels: [...scope.labels, label], loopsInTry: scope.loopsInTry + 1, inSwitch: false }
  return [
    ...iterableEmission.bindings,
    `for ${leanName(name)} in ${/^[\w.«»']+$/.test(iter) || iter.startsWith("(") ? iter : `(${iter})`} do`,
    ...block(emitIn(body, ctx, inner).lines),
  ]
}

/** Emit a statement list as a complete LeanDoc `do` block. */
export function emitStmtsDo(stmts: readonly TsirStmt[], ctx: EmitContext): LeanDoc {
  return leanDo(emitStmts(stmts, ctx).lines.map((l) => raw(l)))
}
