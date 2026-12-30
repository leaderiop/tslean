import { UNKNOWN_TYPE, exprParts, iteratedElementOf, maxOf, pushAll, stmtParts, unaliased, walkExpr, walkStmts, typeKey } from "@ts-lean/tsir"
import { isEffectScope } from "./effect-types.ts"
import type { LeanDoc, LeanTest } from "./leandoc.ts"
import { decided, leanDo, paren, raw } from "./leandoc.ts"
import type { DeclarationScope } from "./scope.ts"
import { CodecRefused, codecView, leanEncoder, noCodecReason, thrownRefusal } from "./codec.ts"
import { FLAT_CHAIN_MIN, assignedTag, isVariantTag, someHolds, emitExpr, emitTest, flatChains, emitIndex, iterableList, namedType, namesCarrier, thunkList, tupleProjection, writesLocal } from "./expr.ts"
import { assertedBranchesOf, branchesOf, holdsFunction, libCallSources, onlyThrows, opensErrorType, presentBranchesOf, returnedBy, returnsOf } from "./open-functions.ts"
import { localWriteOf } from "./builders.ts"
import { isNilType, isOptionType, isUnitType } from "./types.ts"
import { declaredIndexKeepsOption, keptIndexConversion, siteOf } from "./convert.ts"
import { mangleIdent } from "./names.ts"
import { carrierGuard, readsNarrowed, withMatched } from "./unknown-match.ts"
import { assignedOuterLocals, declaredName } from "./loops.ts"
import { assertNever, inSource, refuse } from "./refusal.ts"
import { flatLadderFits } from "./elaboration.ts"
import { placeRootId, thrownErrName, withPost, writeBacksOf } from "./backward-mode.ts"
import type { TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { tyOf, declsOf, ifThen, indentBlock, renderDoc } from "./emission.ts"
import type { Emission, StmtEmission, TestEmission } from "./emission.ts"
import { completesNormally } from "./block-end.ts"
import { assignPlace } from "./place-text.ts"
import { VOID_READ, holdsVoid } from "./void-values.ts"

export { completesNormally, unreachableEnd } from "./block-end.ts"
export { assignPlace } from "./place-text.ts"

const NUM: TsirType = { k: "num" }
const SPAN_LOCAL = { file: "input.ts", start: 0, end: 0, line: 1, column: 1 }

/** Statement emission: TsirStmt → `do`-block lines (T-P2-05, ADR-EL-010,
 * T-P2-32).
 *
 * Every element of `lines` is one physical line, indented relative to the
 * block it belongs to (multi-line expression bindings are split here), so a
 * parent block can re-indent a child block uniformly with `indentBlock`.
 *
 * **Control flow.** A `do` block that is its own `return` scope is a FRAME:
 * the function (or lambda) body, the one-iteration body of a loop, a `try`
 * body/handler. Lean's `return` leaves only the innermost frame, and a frame
 * cannot assign the mutable locals of the enclosing one, so:
 *
 *  - `while`/`for (;;)`/`do … while` become `TsLean.Loop.run` (a
 *    `partial_fixpoint`, `lean/TsLean/Loop.lean`) over a lambda running ONE
 *    iteration on the loop state: the locals the loop assigns that are
 *    declared outside it, plus a `for` initialiser's own locals. The lambda
 *    rebinds them as `let mut`, runs the test, the body and the update, and
 *    ends with `Step.next state`; the call site rebinds the carried locals
 *    from the final state. A loop that never ends is `none` (divergence),
 *    never a value.
 *  - a jump out of a frame (`return v`, `break`/`continue` of an enclosing
 *    loop) ends the frame with that outcome (`Step.done (.ret v) state`,
 *    `Ctl.brk n`, …); after the loop or `try` the enclosing frame dispatches
 *    on it (`match ctl with | .ret r => return r | .brk n => break | …`),
 *    re-resolving the jump in its own frame. Loops are numbered per function.
 *  - `for…of` over an array or a set is Lean's `for x in xs do` (its `break`/
 *    `continue` are Lean's), unless a labelled jump from a nested loop leaves
 *    it: then it is a `TsLean.Loop.run` whose state also holds the rest of the
 *    list.
 *  - a `switch` is an `if` chain; a `break` that leaves a case early is
 *    removed by moving the rest of the case into the other branch of the `if`
 *    that holds it (`stripSwitchBreaks`); one that cannot be moved is
 *    `TSL-E506`.
 *  - `try`/`catch`/`finally` are `TsLean.tryCatch`/`TsLean.tryFinally` over
 *    `do` terms returning the jump outcome. A `try` that assigns locals
 *    declared outside it CARRIES them (T-P2-33, `lean/TsLean/Loop.lean`):
 *    its blocks are `do` terms at the error type `ε × σ` (`σ`: the tuple of
 *    those locals) that rebind them as `let mut` copies and complete with
 *    their values; after every statement that assigns one, a local instance
 *    `TsLean.Carry.tag` of the new values makes every fallible step that
 *    follows throw with them, and a `throw` of the block throws the pair; the
 *    handler (`TsLean.tryCatch` at `ε × σ`) and the finalizer
 *    (`TsLean.tryFinallyState`) start from the state at the throw; the
 *    enclosing frame rebinds the locals from the final state (`Carry.run`, or
 *    `Carry.nest` inside a block of an enclosing carrying `try`). A
 *    `Loop.run` loop in such a block runs at the same error type `ε × σ`
 *    and its iteration is a block of the `try` too (T-P2-61): it re-declares
 *    the lift at its start and after every assignment, so a throw from any
 *    iteration carries the values at the throw. What the state cannot carry
 *    stays `TSL-E505`: a call of a backward function inside the `try` (its
 *    write-back and its rethrow are emitted with the call), and any carrying
 *    `try` in a backward function. A jump out of a `finally` block is
 *    `TSL-E504`.
 *
 * JS evaluation order is kept: the loop test is evaluated before each
 * iteration of `while`/`for` (after the body for `do … while`, which runs once
 * first), the update after the body and on `continue`, short-circuit operands
 * only on the path that reaches them (`expr.ts`). Numeric tests go through the
 * checked `JsNum` relations: a `frac` operand fails `nonIntegral` instead of
 * guessing, NaN compares false. */

/** The value of a local that nothing has written yet, which is `undefined` in JavaScript: `none`, the `undefined` of
 * `T | null | undefined`, or `()` at a type that has it. No value at a type whose only nil is `null`: `none` and `()` are `null` there (T-P6-732). */
function unwrittenValue(type: TsirType): string | undefined {
  if (type.k === "option") return { undef: "none", null: undefined, both: "TsLean.Nilable.undef" }[type.none]
  return isUnitType(type) && type.k !== "null" ? "()" : undefined
}

/** A well-typed starting value for a local of `type` that is written before it is read (never observed): a number,
 * string, boolean, bigint or literal type takes a literal of it, an array the empty list, a `null` its one value. `undefined` for any other
 * type (a record, a union, a map, …), which keeps its `TSL-E508`. */
function placeholderOf(type: TsirType, ctx: DeclarationScope): string | undefined {
  const lit = (value: unknown, t: TsirType): string => renderDoc(emitExpr({ k: "lit", value, type: t, span: PLACEHOLDER_SPAN } as unknown as TsirExpr, ctx).doc)
  switch (type.k) {
    case "num": return lit(0, type)
    case "str": return lit("", type)
    case "bool": return lit(false, type)
    case "bigint": return lit({ bigint: "0" }, type)
    case "lit": return lit(type.value, type)
    case "array": return "[]"
    case "option": return "none"
    case "null": return "()"
    default: return undefined
  }
}
const PLACEHOLDER_SPAN = { file: "", start: 0, end: 0, line: 1, column: 1 }

/** Is the local `id`, declared without an initialiser, written on every path through `rest` (the statements after its
 * declaration in its block) before any read? Conservative: a statement that names `id` anywhere (a lambda included)
 * is a read, unless it is a plain write `id = e` whose `e` does not name it, or an `if` whose test does not name it
 * and whose branches each write it first or leave the block, or a `switch` with a `default` or a `try` of the same kind
 * (T-P6-732). A path that leaves (`return`, `throw`, `break`,
 * `continue`) never reads it; a block that ends without naming it leaves it unread. */
export function definitelyAssigned(id: string, rest: readonly TsirStmt[]): boolean {
  return written(id, rest) !== "read"
}

type Written = "written" | "leaves" | "open" | "read"

function written(id: string, stmts: readonly TsirStmt[]): Written {
  for (const stmt of stmts) {
    if (!mentionsLocal([stmt], id)) {
      if (!completesNormally([stmt])) return "leaves"
      continue
    }
    if (stmt.k === "assign" && stmt.target.k === "local" && String(stmt.target.local) === id && !mentionsLocal(stmt.value, id)) return "written"
    const paths = pathsOf(stmt, id)
    if (paths === undefined) return "read"
    const ends = paths.map((path) => written(id, path))
    if (ends.includes("read")) return "read"
    if (!ends.includes("open")) return ends.every((end) => end === "leaves") ? "leaves" : "written"
    // One path completes without writing it: it is unwritten there, so the walk goes on (a later write still writes it on
    // every path; a later read is a read).
  }
  return "open"
}

/** The lists of statements of which exactly one runs to its end where `stmt` completes, each from a state in which the local
 * `id` may be unwritten; `undefined` when `stmt` may read `id` outside them. A `try` that throws ends in its handler. */
function pathsOf(stmt: TsirStmt, id: string): readonly (readonly TsirStmt[])[] | undefined {
  switch (stmt.k) {
    case "if": return mentionsLocal(stmt.cond, id) ? undefined : [stmt.then, stmt.else]
    case "switch": {
      if (mentionsLocal(stmt.scrutinee, id)) return undefined
      const paths = [...stmt.cases.map((c) => c.body), stmt.default ?? []].map(stripSwitchBreaks)
      return paths.some(hasSwitchBreak) ? undefined : paths
    }
    case "try": return stmt.finalizer !== null && mentionsLocal(stmt.finalizer, id) ? undefined : [stmt.body, ...(stmt.handler === null ? [] : [stmt.handler])]
    default: return undefined
  }
}

/** Does `node` (a list of statements, or an expression; lambdas included) name the local `id` anywhere: a read, a call of it,
 * an assignment at or below it, a binder (`let`, `for...of`, `catch`, a lambda's parameter), a lambda's capture? The switch
 * has no default, so a new kind of statement does not compile until it says whether it holds a local's id. */
export function mentionsLocal(node: TsirExpr | readonly TsirStmt[], id: string): boolean {
  return namesOneOf(node, new Set([id]))
}

/** {@link mentionsLocal}, for any of `ids`: one walk whatever their number. */
function namesOneOf(node: TsirExpr | readonly TsirStmt[], ids: ReadonlySet<string>): boolean {
  if (Array.isArray(node)) return (node as readonly TsirStmt[]).some((s) => meet(localsOf(s), ids))
  let found = false
  walkExpr(node as TsirExpr, {
    stmt: (s) => { if (!found) found = stmtNames(s).some((id) => ids.has(id)) },
    expr: (e) => { if (!found) found = exprNames(e).some((id) => ids.has(id)) },
  })
  return found
}

function meet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  const [few, many] = a.size < b.size ? [a, b] : [b, a]
  for (const id of few) if (many.has(id)) return true
  return false
}

const localsMemo = new WeakMap<TsirStmt, ReadonlySet<string>>()
/** The ids `stmt` names at any depth, read off once: each local of a block asks each statement after it. */
function localsOf(stmt: TsirStmt): ReadonlySet<string> {
  const known = localsMemo.get(stmt)
  if (known !== undefined) return known
  const ids = new Set<string>()
  walkStmts([stmt], {
    stmt: (s) => stmtNames(s).forEach((id) => ids.add(id)),
    expr: (e) => exprNames(e).forEach((id) => ids.add(id)),
  })
  localsMemo.set(stmt, ids)
  return ids
}

/** The ids the statement itself names, outside its expressions and nested blocks (`mentionsLocal` walks those). */
function stmtNames(s: TsirStmt): readonly string[] {
  switch (s.k) {
    case "let": return [s.id]
    case "assign": return [placeRootId(s.target)]
    case "forOf": return [s.binding]
    case "try": return s.catchBinding === null ? [] : [s.catchBinding]
    case "expr": case "if": case "switch": case "loop": case "break": case "continue": case "return": case "throw": case "genBlock": return []
  }
}

/** The ids the expression itself names, outside its operands. */
function exprNames(e: TsirExpr): readonly string[] {
  switch (e.k) {
    case "var": return [e.ref]
    case "call": return [e.callee]
    case "lambda": return [...e.params.map((p) => p.id), ...e.captures]
    default: return []
  }
}

/** The bindings of an expression statement, whose value is discarded (T-P2-42). When the value is a name one of the
 * bindings binds (`let g_1 ← g n`, `let cond_3 ← if …`, `let try_4 : T ← …`) and nothing else reads it, that binder
 * becomes `_`: the binding still runs (its call and its throw are the statement's effect), but Lean's
 * `linter.unusedVariables` no longer warns about a name no one references. Any other value is left as it is. */
function discardedBindings(e: Emission): readonly string[] {
  const value = renderDoc(e.doc)
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) return e.bindings
  const head = new RegExp(`^let ${value}((?: : [^\\n]*?)? (?:←|:=) )`)
  const at = e.bindings.findIndex((b) => head.test(b))
  if (at < 0) return e.bindings
  const reads = e.bindings.join("\n").match(new RegExp(`(?<![A-Za-z0-9_'.])${value}(?![A-Za-z0-9_'])`, "g")) ?? []
  if (reads.length !== 1) return e.bindings
  return e.bindings.map((b, i) => (i === at ? b.replace(head, "let _$1") : b))
}

/** An expression statement: its value is dropped. One that a binding gives to a name is still one Lean value, whose branches are one
 * record ({@link namedType}, T-P6-223): `s ? s : a;` with a fallible arm. A discarded library call that gives functions back leaves their type open
 * (T-P6-190): its value is held at its type. */
function discarded(expr: TsirExpr, ctx: DeclarationScope): readonly string[] {
  const e = emitExpr(expr, ctx, { lands: false })
  if (e.doc.k === "ident") namedType(expr, expr.type, ctx)
  const open = e.bindings.length > 0 && holdsFunction(expr.type, ctx) && opensErrorType(expr, ctx) && presentBranchesOf(expr, ctx).some((value) => value.k !== "call")
  return open ? [...e.bindings, `let _ : ${tyOf(expr.type, ctx)} := ${renderDoc(e.doc)}`] : discardedBindings(e)
}

/** Split multi-line strings into physical lines. */
const flat = (lines: readonly string[]): readonly string[] => lines.flatMap((l) => l.split("\n"))

/** A nested block's lines; an empty block is `pure ()` (a `do` needs an item). */
function block(lines: readonly string[], by = 2): readonly string[] {
  return indentBlock(lines.length === 0 ? ["pure ()"] : lines, by)
}

/** The locals `stmts` assign or write back to (a call of a backward function) that are declared outside it. */
const outerWrites = (stmts: readonly TsirStmt[], ctx: DeclarationScope): readonly string[] => assignedOuterLocals(stmts, ctx.lean.local, (call) => writeBacksOf(call, ctx.program))

/* ------------------------------------------------------------------ *
 * Frames and jump targets
 * ------------------------------------------------------------------ */

/** A `do` block that is its own `return` scope. */
interface Frame {
  /** `inline`: a `for` initialiser or update (a `do` term with no jumps). */
  readonly kind: "fn" | "loop" | "try" | "finally" | "inline"
  /** `loop`: the loop this frame runs one iteration of. */
  readonly owner: Target | null
  /** `loop`: the current state tuple (the carried locals by name). */
  readonly state: string
  /** `loop`: the lines that end an iteration normally (the `for` update, the
   * `do … while` test) with the given keyword (`return` mid-block). */
  readonly tail: ((keyword: "return" | "pure") => readonly string[]) | null
  /** The jumps that leave this frame (`ret`, `brk:<n>`, `cont:<n>`), for the
   * dispatch after it. */
  readonly escapes: Set<string>
  /** A block of a carrying `try` (T-P2-33). `null` in every other frame. */
  readonly carry: Carried | null
}

/** The state of a carrying `try`'s blocks. */
interface Carried {
  /** The Lean names of the carried locals, in state order. */
  readonly names: readonly string[]
  /** The state tuple (`r`, `(r, q)`). */
  readonly state: string
  /** The line that declares the local instance lifting a fallible step with the locals' current values. */
  readonly tag: string
}

/** A statement a `break`/`continue` can target. `frame` is the frame the
 * statement itself is emitted in. */
interface Target {
  readonly id: number
  readonly label: string | null
  /** `for`: a Lean `for` (its body is in `frame`); `loop`: a `Loop.run`
   * (its body is its own frame); `switch`: a `break` target only. */
  readonly kind: "for" | "loop" | "switch"
  readonly frame: Frame
}

interface Flow {
  readonly frame: Frame
  /** Enclosing targets, innermost last. */
  readonly targets: readonly Target[]
  /** Per-function loop numbering. */
  readonly counter: { next: number }
  /** The `Ctl` payload type (the enclosing function's result type). */
  readonly retType: string
}

const newFrame = (kind: Frame["kind"], owner: Target | null = null, state = "()", tail: Frame["tail"] = null, carry: Carried | null = null): Frame =>
  ({ kind, owner, state, tail, escapes: new Set(), carry })

/** In a block of a carrying `try`, after `stmt`: the local instance of the carried locals' new values when `stmt`
 * assigns one (the instance declared in a nested block is scoped to it, so a compound statement re-declares it). */
function retag(stmt: TsirStmt, ctx: DeclarationScope, flow: Flow): readonly string[] {
  const carry = flow.frame.carry
  if (carry === null) return []
  return outerWrites([stmt], ctx).some((w) => carry.names.includes(mangleIdent(w))) ? [carry.tag] : []
}

/** Emit a statement list to `do` lines (a function or lambda body: a new
 * frame, loops numbered from 1). */
export function emitStmts(stmts: readonly TsirStmt[], ctx: DeclarationScope): StmtEmission {
  // A backward function completes with `(result, post)`: that pair is what a `return` leaves a frame with.
  const result = tyOf(ctx.resultType, ctx)
  const retType = ctx.backward?.returns === true ? `(${result} × ${ctx.backward.postType})` : result
  const flow: Flow = { frame: newFrame("fn"), targets: [], counter: { next: 1 }, retType }
  return emitIn(stmts, ctx, flow)
}

function emitIn(stmts: readonly TsirStmt[], ctx: DeclarationScope, flow: Flow): StmtEmission {
  const lines: string[] = []
  for (const [i, stmt] of stmts.entries()) {
    pushAll(lines, flat(emitStmt(stmt, ctx, flow, stmts.slice(i + 1))))
    pushAll(lines, retag(stmt, ctx, flow))
  }
  return { lines }
}

/** Run `emit` in a nested scope of the declared-type table (`ctx.locals`):
 * the bindings it declares are forgotten when it ends, so a later read never
 * finds the type of a binding whose block is over (T-P2-37; the ids of the
 * visible bindings are pairwise distinct, `scoped-names.ts`, but a binding in
 * a sibling scope reuses its id). */
function scoped<T>(ctx: DeclarationScope, emit: () => T): T {
  const locals = ctx.locals
  const saved = new Map(locals)
  try {
    return emit()
  } finally {
    locals.clear()
    for (const [id, type] of saved) locals.set(id, type)
  }
}

/** A nested statement list (a block of its own scope). */
const emitBlock = (stmts: readonly TsirStmt[], ctx: DeclarationScope, flow: Flow): StmtEmission => scoped(ctx, () => emitIn(stmts, ctx, flow))

/** `value` is the returned term as written after `return`; `arg` is the same
 * term as an application argument. */
type Jump = { readonly k: "ret"; readonly value: string; readonly arg: string } | { readonly k: "brk" | "cont"; readonly target: Target }

/** A block outcome `(value)`, paired with the carried locals' values in a carrying block. */
const withState = (value: string, frame: Frame): string => (frame.carry === null ? `(${value})` : `(${value}, ${frame.carry.state})`)

/** The lines that perform `jump` from the current frame. */
function jumpLines(jump: Jump, flow: Flow): readonly string[] {
  const frame = flow.frame
  if (jump.k === "ret") {
    switch (frame.kind) {
      case "fn":
        return [`return ${jump.value}`]
      case "loop":
        frame.escapes.add("ret")
        return [`return (TsLean.Loop.Step.done (.ret ${jump.arg}) ${frame.state})`]
      case "try":
        frame.escapes.add("ret")
        return [`return ${withState(`TsLean.Loop.Ctl.ret ${jump.arg}`, frame)}`]
      case "finally":
        return refuse("TSL-E504", "`return` inside a `finally` block")
      case "inline":
        throw new Error("ts-lean internal error: `return` inside a `for` initialiser or update")
      default:
        return assertNever(frame.kind, "frame")
    }
  }
  const target = jump.target
  const word = jump.k === "brk" ? "break" : "continue"
  if (target.kind === "switch") return refuse("TSL-E506", "a `break` leaves a `switch` case from a position that cannot be restructured")
  if (target.frame === frame && target.kind === "for") return [word]
  if (frame.kind === "loop" && frame.owner === target) {
    return jump.k === "brk" ? [`return (TsLean.Loop.Step.done .normal ${frame.state})`] : frame.tail!("return")
  }
  switch (frame.kind) {
    case "loop":
      frame.escapes.add(`${jump.k}:${target.id}`)
      return [`return (TsLean.Loop.Step.done (.${jump.k} ${target.id}) ${frame.state})`]
    case "try":
      frame.escapes.add(`${jump.k}:${target.id}`)
      return [`return ${withState(`TsLean.Loop.Ctl.${jump.k} ${target.id}`, frame)}`]
    case "finally":
      return refuse("TSL-E504", `\`${word}\` out of a \`finally\` block`)
    case "inline":
    case "fn":
      throw new Error(`ts-lean internal error: \`${word}\` to loop ${target.id} crosses no frame yet has no Lean jump`)
    default:
      return assertNever(frame.kind, "frame")
  }
}

/** After a child frame (a loop or a `try`) that ended with `ctl`: redo each
 * jump that left it in the current frame. Empty when none left it. */
function dispatch(ctl: string, escapes: ReadonlySet<string>, flow: Flow, targets: ReadonlyMap<number, Target>, ctx: DeclarationScope): readonly string[] {
  if (escapes.size === 0) return []
  const keys = [...escapes].sort((a, b) => order(a) - order(b) || (a < b ? -1 : a > b ? 1 : 0))
  const lines = [`match ${ctl} with`]
  for (const key of keys) {
    if (key === "ret") {
      const value = ctx.names.fresh("ret")
      lines.push(`| .ret ${value} =>`)
      pushAll(lines, indentBlock(jumpLines({ k: "ret", value, arg: value }, flow), 4))
      continue
    }
    const [kind, id] = key.split(":") as ["brk" | "cont", string]
    const target = targets.get(Number(id))
    if (target === undefined) throw new Error(`ts-lean internal error: jump to unknown loop ${id}`)
    lines.push(`| .${kind} ${id} =>`)
    pushAll(lines, indentBlock(jumpLines({ k: kind, target }, flow), 4))
  }
  lines.push("| _ => pure ()")
  return lines
}

const order = (key: string): number => (key === "ret" ? 0 : Number(key.split(":")[1]))

/** The target of `break`/`continue` (label, or the innermost breakable). */
function targetOf(kind: "break" | "continue", label: string | null, flow: Flow): Target {
  for (let i = flow.targets.length - 1; i >= 0; i--) {
    const t = flow.targets[i]!
    if (label !== null ? t.label === label && t.kind !== "switch" : kind === "break" || t.kind !== "switch") return t
  }
  return refuse("TSL-E500", `\`${kind}${label === null ? "" : ` ${label}`}\` has no enclosing loop`)
}

const targetMap = (flow: Flow): ReadonlyMap<number, Target> => new Map(flow.targets.map((t) => [t.id, t]))

/* ------------------------------------------------------------------ *
 * Statements
 * ------------------------------------------------------------------ */

/** Whether a value of type `from`, landed at `to` by its conversion (`convert.ts`), leaves a payload type of `to` to
 * unification: a nil becomes a bare `none` (or a nil of `TsLean.Nilable`), which names no payload, also inside an option,
 * an array or the result of a function. A record or a union names its own fields' types. (The front-end refuses an alias
 * that is recursive through these types alone, so the walk ends.) */
function opensPayload(from: TsirType, to: TsirType, ctx: DeclarationScope): boolean {
  const src = unaliased(from, declsOf(ctx))
  const dst = unaliased(to, declsOf(ctx))
  if (dst.k === "option") return isNilType(src) || opensPayload(src.k === "option" ? src.some : src, dst.some, ctx)
  if (src.k === "array" && dst.k === "array") return opensPayload(src.elem, dst.elem, ctx)
  return src.k === "fn" && dst.k === "fn" && opensPayload(src.result, dst.result, ctx)
}

/** Whether the emitted value of `expr`, landed at `to`, holds only nils where `to` has a payload type, so that nothing in it
 * names that type (T-P6-156, T-P6-163): a nil, an array whose every item is such a value, a conditional whose two branches
 * are, a function that returns nothing else. One value of a known type fixes them all. */
function holdsOnlyNils(expr: TsirExpr, to: TsirType, ctx: DeclarationScope): boolean {
  if (opensPayload(expr.type, to, ctx)) return true
  const type = unaliased(expr.type, declsOf(ctx))
  switch (expr.k) {
    case "array":
      // The members of a tuple each have a type of their own: one that is open leaves the tuple open.
      if (type.k === "tuple") return expr.items.some((item, i) => holdsOnlyNils(item.value, type.elems[i]!, ctx))
      // An empty literal carries its own type (T-BLT-35).
      return type.k === "array" && expr.items.length > 0 && expr.items.every((item) => holdsOnlyNils(item.value, item.k === "spread" ? type : type.elem, ctx))
    case "cond":
      return holdsOnlyNils(expr.then, type, ctx) && holdsOnlyNils(expr.else, type, ctx)
    case "assumeCast":
      return holdsOnlyNils(expr.arg, expr.to, ctx)
    case "lambda": {
      if (type.k !== "fn") return false
      const result = type.result
      if (!Array.isArray(expr.body)) return holdsOnlyNils(expr.body as TsirExpr, result, ctx)
      // A body with no `return` gives no value at an option: it only throws, or its result is `void`. The end of a body that
      // has one gives a bare nil there too ({@link unreachableEnd}).
      const returns = returnsOf(expr.body as readonly TsirStmt[])
      return returns.length > 0 && returns.every((s) => (s.value === null ? isOptionType(result) : holdsOnlyNils(s.value, result, ctx)))
    }
    default:
      return false
  }
}

/** Whether `from`, landed at `to`, holds a function that drops a parameter: `from` itself only when `inner`. */
function dropsInside(from: TsirType, to: TsirType, ctx: DeclarationScope, inner: boolean): boolean {
  const src = unaliased(from, declsOf(ctx))
  const dst = unaliased(to, declsOf(ctx))
  if (dst.k === "option") return dropsInside(src.k === "option" ? src.some : src, dst.some, ctx, inner)
  if (src.k === "fn" && dst.k === "fn") return (inner && src.params.length < dst.params.length) || dropsInside(src.result, dst.result, ctx, true)
  if (src.k === "array" && dst.k === "array") return dropsInside(src.elem, dst.elem, ctx, true)
  return src.k === "tuple" && dst.k === "tuple" && src.elems.some((elem, i) => dropsInside(elem, dst.elems[i]!, ctx, true))
}

/** Whether `expr`, landed at `to`, holds a function that a call would not type: one that only throws (its result), or that
 * drops a parameter. The parameters of `expr` itself count only when it is `inner`: those of a local function are read off
 * its calls ({@link namesDropped}). */
function opensInside(expr: TsirExpr, to: TsirType, ctx: DeclarationScope, inner = false): boolean {
  if (dropsInside(expr.type, to, ctx, inner)) return true
  const all = (values: readonly TsirExpr[], at?: TsirType): boolean => values.length > 0 && values.every((v) => opensInside(v, at ?? v.type, ctx, true))
  const holding = (values: readonly TsirExpr[]): readonly TsirExpr[] => values.filter((v) => holdsFunction(v.type, ctx))
  const type = unaliased(expr.type, declsOf(ctx))
  switch (expr.k) {
    case "cond":
    case "assumeCast":
      return all(presentBranchesOf(expr, ctx), type)
    case "lambda":
      return onlyThrows(expr, ctx) || (type.k === "fn" && all(holding(returnedBy(expr)), type.result))
    case "array":
      // A use is followed out of a tuple with one function only: no call types a tuple with several.
      return all(holding(expr.items.map((item) => item.value)))
    case "libCall":
      return all(libCallSources(expr, ctx))
    default:
      return false
  }
}

/** Whether a value of type `from` lands at `to` as it is, or inside an option: any other conversion may read the value
 * before Lean knows its type. */
function landsAsIs(from: TsirType, to: TsirType, ctx: DeclarationScope): boolean {
  const src = unaliased(from, declsOf(ctx))
  const dst = unaliased(to, declsOf(ctx))
  return typeKey(src) === typeKey(dst) || (dst.k === "option" && landsAsIs(src, dst.some, ctx))
}

/** What the uses of a local that holds functions say of their types. */
interface FunctionUses {
  /** A function it holds is handed on to a place with a type: an argument, a field, a local whose type does not come from it,
   * the declaration's own `return`. */
  readonly landed: boolean
  /** A function it holds is called, or is a callback, and gives no function back; or another local, judged at its own `let`,
   * takes the function a call gives. */
  readonly called: boolean
  /** The arguments of each call of the local itself; `null` for a callback, whose parameters all have types. */
  readonly calls: readonly (readonly TsirExpr[] | null)[]
  /** The error types it is used at, in source order: that of the declaration, that of a block of a carrying `try` (the types
   * of the locals it carries), or that of a closure another local holds. */
  readonly errorTypes: ReadonlySet<string>
  /** A `try` carries it, or a copy, before a use has given it the declared error type. */
  readonly carriedOpen: boolean
  /** It has the error type of a local judged by itself, which may be used at another one: one is stored into the other, or one
   * value holds both. Each of them has the declared one then, by its first use or by an ascription. */
  readonly joined: boolean
}

const DECLARED_ERROR = "declared"
/** That of a closure held by a local: the declared one, which Lean may learn only from a later use of that local. */
const CLOSURE_ERROR = "closure"
/** One that is not known at the use: that of a closure that lands beside another function, or in a local, whose type is open
 * itself, or that of a value which holds the function. */
const OPEN_ERROR = "open"

/** The error type of a block of a `try` that carries `names`. */
function carriedError(names: readonly string[], ctx: DeclarationScope): string {
  const types = new Map([...ctx.locals].map(([id, type]) => [mangleIdent(ctx.lean.local(id)), typeKey(type)]))
  return names.map((name) => types.get(name) ?? name).join()
}

interface Declared {
  readonly local: string
  readonly value: TsirExpr
}
const declaredMemo = new WeakMap<object, WeakMap<TsirStmt, readonly Declared[]>>()
/** The locals declared in `stmt` at any depth that take a value with functions, in the order of the run: a name can come again in
 * another block. */
function functionsDeclared(stmt: TsirStmt, ctx: DeclarationScope): readonly Declared[] {
  const types = declsOf(ctx)
  const memo = declaredMemo.get(types) ?? new WeakMap<TsirStmt, readonly Declared[]>()
  declaredMemo.set(types, memo)
  const known = memo.get(stmt)
  if (known !== undefined) return known
  const declared: Declared[] = []
  const declares = (local: string, value: TsirExpr): void => { if (holdsFunction(value.type, ctx)) declared.push({ local, value }) }
  const within = (parts: readonly (TsirExpr | readonly TsirStmt[])[]): void => {
    for (const part of parts) {
      if (Array.isArray(part)) (part as readonly TsirStmt[]).forEach(inside)
      else within(exprParts(part as TsirExpr))
    }
  }
  const inside = (s: TsirStmt): void => {
    if (s.k === "forOf") declares(String(s.binding), s.iterable)
    within(stmtParts(s))
    if (s.k === "let" && s.init !== null) declares(String(s.id), s.init)
  }
  inside(stmt)
  memo.set(stmt, declared)
  return declared
}

/** Test-only (`function-uses-skipped.test.ts`): with `skips` false {@link functionUses} walks each statement, those that name none of the locals in
 * question too, which must give the same; `heard` gets each answer. Never set outside tests. */
export const usesWalk: { skips: boolean; heard?: ((id: string, uses: FunctionUses) => void) | undefined } = { skips: true }

/** The uses of the local `id` in `rest`. Copies (`const g = f`), items (`fs[0]`, a `for…of`) and results of calls are
 * followed, except out of a tuple with several functions: a use of one says nothing of the others.
 *
 * A store into a local (`g = f`, `fs.push(f)`) says what that local's type says. One declared before `id` has its type already,
 * by its own `let` and uses. One declared after it is `open` where its type may be waiting too: its value reads `id` or another
 * open local, or is itself one that leaves its functions open. Two such locals stored into each other would each wait for the
 * other, so a store into one gives nothing (T-P6-270). */
function functionUses(id: string, rest: readonly TsirStmt[], ctx: DeclarationScope, flow: Flow): FunctionUses {
  const own = ownReturns(ctx)
  const copies = new Set([id])
  const parts = new Set([id])
  const open = new Set([id])
  // The locals that take the type of a function `id` holds: a use of one is no use of `id`, but it is at the same error type.
  const tied = new Set([id])
  const calls: (readonly TsirExpr[] | null)[] = []
  const errorTypes = new Set<string>()
  let landed = false
  let called = false
  let carriedOpen = false
  let joined = false
  const isCopy = (e: TsirExpr): boolean => assertedBranchesOf(e).some((v) => v.k === "var" && copies.has(String(v.ref)))
  // The tuple may be absent (`t?.[0]`, T-P6-216).
  const oneFunction = (type: TsirType): boolean => {
    const held = unaliased(type, declsOf(ctx))
    const t = held.k === "option" ? unaliased(held.some, declsOf(ctx)) : held
    return t.k !== "tuple" || t.elems.filter((elem) => holdsFunction(elem, ctx)).length === 1
  }
  const isPart = (e: TsirExpr): boolean => holdsFunction(e.type, ctx) && assertedBranchesOf(e).some((v) =>
    v.k === "var" ? parts.has(String(v.ref)) : v.k === "index" ? oneFunction(v.arr.type) && isPart(v.arr) : v.k === "logic" ? isPart(v.l) || isPart(v.r) : v.k === "call" && parts.has(String(v.callee)))
  const readsOne = (e: TsirExpr, locals: ReadonlySet<string>): boolean => holdsFunction(e.type, ctx) && namesOneOf(e, locals)
  const lands = (value: TsirExpr, at: string): void => {
    if (isPart(value)) landed = true
    // Lean may learn the type of what a longer value holds only after the uses that follow.
    if (readsOne(value, tied)) errorTypes.add(isPart(value) ? at : OPEN_ERROR)
  }
  // Whether `value`, bound to a local, gives the functions `id` holds and those of another name one type.
  const joins = (value: TsirExpr): boolean => {
    let other = false
    walkExpr(value, { expr: (e) => { if ((e.k === "var" && holdsFunction(e.type, ctx) && !tied.has(String(e.ref))) || (e.k === "call" && !tied.has(String(e.callee)))) other = true } })
    return other
  }
  // The type of the local may come from `value`.
  const takes = (local: string, value: TsirExpr): void => {
    if (readsOne(value, tied)) tied.add(local)
    opens(local, value)
  }
  const opens = (local: string, value: TsirExpr): void => {
    if ((holdsFunction(value.type, ctx) && opensErrorType(value, ctx)) || readsOpen(value)) open.add(local)
  }
  // The local is a name of what `value` is: its uses from here on are those of `value`.
  const names = (local: string, value: TsirExpr): void => {
    if (isCopy(value)) copies.add(local)
    if (isPart(value)) parts.add(local)
    takes(local, value)
  }
  const stores = (value: TsirExpr, local: string, whole: boolean): void => {
    if (readsOne(value, tied) || (tied.has(local) && holdsFunction(value.type, ctx))) joined = true
    if (!isOpen(local)) return lands(value, DECLARED_ERROR)
    ;(whole ? names : takes)(local, value)
  }
  // Every local of `tied` is `open`, so a statement that names none says at most which of the locals it declares are open too. That waits
  // until it is asked: else each function of a block would be judged by a walk through every statement after it.
  //
  // What waits is in `tied` never, though its value can read a local that a store ties after it: `const z = w; w = f` ties `w`, not `z`. Whether
  // it is `open` is the same at its place and later: its value reads locals that are declared before it, and one of those becomes `open` only
  // where it is declared, or it waits too and is judged first. A `let` and a `for…of` are the statements that bind a local to a value; a
  // parameter and a caught value are in neither set.
  const waiting: Declared[] = []
  const waitingLocals = new Set<string>()
  const wake = (): void => {
    waitingLocals.clear()
    for (const { local, value } of waiting.splice(0)) opens(local, value)
  }
  const isOpen = (local: string): boolean => {
    if (waitingLocals.has(local)) wake()
    return open.has(local)
  }
  const readsOpen = (e: TsirExpr): boolean => {
    if (!readsOne(e, open) && readsOne(e, waitingLocals)) wake()
    return readsOne(e, open)
  }
  const block = (stmts: readonly TsirStmt[], at: string): void => {
    for (const s of stmts) {
      if (!usesWalk.skips || meet(localsOf(s), tied)) {
        stmt(s, at)
        continue
      }
      for (const declared of functionsDeclared(s, ctx)) {
        waiting.push(declared)
        waitingLocals.add(declared.local)
      }
    }
  }
  // `closure`: the error type of a lambda inside the expression.
  const within = (list: readonly (TsirExpr | readonly TsirStmt[])[], at: string, closure: string): void => {
    for (const part of list) {
      if (Array.isArray(part)) block(part as readonly TsirStmt[], at)
      else expr(part as TsirExpr, at, closure)
    }
  }
  const stmt = (s: TsirStmt, at: string): void => {
    switch (s.k) {
      case "let": {
        if (s.init === null) return
        expr(s.init, at, holdsFunction(s.type, ctx) ? CLOSURE_ERROR : at)
        if (readsOne(s.init, tied) && joins(s.init)) joined = true
        if (isPart(s.init) && assertedBranchesOf(s.init).some((v) => v.k === "call" && parts.has(String(v.callee)))) called = true
        names(String(s.id), s.init)
        return
      }
      case "assign":
        // The update of a list or a map by a member (`rebindStatements`) stores the arguments of the call, not its result.
        if (localWriteOf(s.value)?.local !== placeRootId(s.target)) stores(s.value, placeRootId(s.target), s.target.k === "local")
        return within(stmtParts(s), at, isOpen(placeRootId(s.target)) ? OPEN_ERROR : DECLARED_ERROR)
      case "return":
        if (s.value === null) return
        if (!own.has(s.value)) return expr(s.value, at, at)
        lands(s.value, DECLARED_ERROR)
        return expr(s.value, at, DECLARED_ERROR)
      case "forOf":
        if (isPart(s.iterable)) parts.add(String(s.binding))
        takes(String(s.binding), s.iterable)
        break
      case "try": {
        const carried = outerWrites([s], ctx)
        // The state of the `try` reads the types of the locals it carries where no use has given them yet.
        if ([...parts].some((part) => carried.includes(ctx.lean.local(part))) && !errorTypes.has(DECLARED_ERROR)) carriedOpen = true
        return within(stmtParts(s), carried.length > 0 ? carriedError(carried.map(mangleIdent), ctx) : DECLARED_ERROR, at)
      }
    }
    within(stmtParts(s), at, at)
  }
  const expr = (e: TsirExpr, at: string, closure: string): void => {
    switch (e.k) {
      case "lambda": {
        const before = { landed, called }
        within(exprParts(e), closure, closure)
        // What it gives a type, it gives its own.
        if (closure === OPEN_ERROR) ({ landed, called } = before)
        return
      }
      case "call": {
        const callee = String(e.callee)
        if (tied.has(callee)) errorTypes.add(at)
        if (parts.has(callee)) {
          if (!holdsFunction(e.type, ctx)) called = true
          if (copies.has(callee)) calls.push(e.args)
        }
        // A call takes functions at the declared error type, also in a block of a carrying `try`.
        e.args.forEach((arg) => lands(arg, DECLARED_ERROR))
        return within(exprParts(e), at, DECLARED_ERROR)
      }
      case "extCall": {
        const written = localWriteOf(e)
        const closed = written !== undefined && isOpen(written.local) ? OPEN_ERROR : at
        e.args.forEach((arg) => (written === undefined ? lands(arg, at) : stores(arg, written.local, false)))
        return within(exprParts(e), at, closed)
      }
      case "libCall":
        for (const arg of e.args) {
          const type = unaliased(arg.type, declsOf(ctx))
          if (type.k !== "fn" || !isPart(arg)) continue
          errorTypes.add(DECLARED_ERROR)
          if (!holdsFunction(type.result, ctx)) called = true
          if (isCopy(arg)) calls.push(null)
        }
        // A callback over its items writes their type at its parameter.
        if (e.receiver !== null && e.args.some((arg) => arg.k === "lambda")) lands(e.receiver, DECLARED_ERROR)
        // A callback runs in the block of the call; a function in any other operand is one of the result's.
        for (const part of exprParts(e)) within([part], at, !Array.isArray(part) && (part as TsirExpr).k === "lambda" ? DECLARED_ERROR : closure)
        return
      case "object":
      case "spreadUpdate":
        e.fields.forEach((f) => lands(f.value, DECLARED_ERROR))
        return within(exprParts(e), at, DECLARED_ERROR)
    }
    const operands = exprParts(e)
    if (operands.length > 0) within(operands, at, readsOne(e, open) && !opensErrorType(e, ctx) ? OPEN_ERROR : closure)
  }
  block(rest, flow.frame.carry === null ? DECLARED_ERROR : carriedError(flow.frame.carry.names, ctx))
  const uses = { landed, called, calls, errorTypes, carriedOpen, joined }
  usesWalk.heard?.(id, uses)
  return uses
}

/** Whether a call names the type of each parameter that every value of a local function drops. A nil names none, and an
 * argument that holds a function may be as open as the parameter. */
function namesDropped(values: readonly TsirExpr[], type: TsirType, uses: FunctionUses, ctx: DeclarationScope): boolean {
  const fn = unaliased(type, declsOf(ctx))
  if (fn.k === "option") return namesDropped(values, fn.some, uses, ctx)
  if (fn.k !== "fn") return true
  const taken = maxOf(values.map((v) => {
    const type = unaliased(v.type, declsOf(ctx))
    return type.k === "fn" ? type.params.length : fn.params.length
  }))
  return fn.params.every((param, i) => i < taken || uses.calls.some((args) => args === null || (args[i] !== undefined && !holdsOnlyNils(args[i], param, ctx) && !holdsFunction(args[i].type, ctx))))
}

/** Whether the text of one of `values` has the declaration's own error type: it throws, takes a function, or uses one
 * that has it (a module function whose error type is fixed, a local of the enclosing scope, a field). What a call gives is
 * judged at its function. */
function hasDeclaredError(values: readonly TsirExpr[], ctx: DeclarationScope): boolean {
  let found = false
  const names = (ref: string): boolean => {
    const local = ctx.locals.get(ref)
    return local === undefined ? ctx.program.declaration(ref) !== undefined && ctx.program.fixedError(ref) : holdsFunction(local, ctx)
  }
  const visitor = {
    stmt: (s: TsirStmt): void => { if (s.k === "throw") found = true },
    expr: (e: TsirExpr): void => {
      if (e.k === "var" ? names(String(e.ref)) : e.k === "call" ? names(String(e.callee)) : e.k === "lambda" ? e.params.some((p) => holdsFunction(p.type, ctx)) : e.k === "field" && holdsFunction(e.type, ctx)) found = true
    },
  }
  for (const value of values) if (value.k !== "call") walkExpr(value, visitor)
  return found
}

/** The operands of `expr` that its text holds without binding them first: left out with it where a value is not emitted. */
function unboundIn(expr: TsirExpr): readonly TsirExpr[] {
  // A branch with a call makes the whole a bound `if`.
  const calls = (e: TsirExpr): boolean => e.k === "call" || (e.k !== "lambda" && exprParts(e).some((part) => !Array.isArray(part) && calls(part as TsirExpr)))
  switch (expr.k) {
    case "not":
    case "assumeCast":
      return [expr, ...unboundIn(expr.arg)]
    case "strConcat":
      return [expr, ...expr.parts.flatMap(unboundIn)]
    case "logic":
      return calls(expr.r) ? [] : [expr, ...unboundIn(expr.l), ...unboundIn(expr.r)]
    case "eq":
    // An order of two numbers is a `num`, which is bound.
    case "rel":
      return [expr, ...unboundIn(expr.l), ...unboundIn(expr.r)]
    case "cond":
      return calls(expr.then) || calls(expr.else) ? [] : [expr, ...[expr.test, expr.then, expr.else].flatMap(unboundIn)]
    default:
      return []
  }
}

/** Whether the uses in `rest` fix the result type of the local function `id`, which only throws. Lean needs the type at some
 * uses before a later one gives it (a member of the result, the test of an `if`), so every use must be one known to fix it
 * or to need nothing: one missing here costs an ascription Lean did not need, one wrongly here a program Lean rejects.
 *
 * The value of a call fixes the type at the declaration's own `return` (a lambda's result may be open too), at a parameter
 * of a module function and at an operand of a primitive type. In a `try` that carries locals the block has an error type of
 * its own, which Lean would give to the function: a use there fixes nothing. Nor does another function assigned to the local: its result may be as open. */
function usesFixResult(id: string, rest: readonly TsirStmt[], ctx: DeclarationScope): boolean {
  const source = ctx.names.source
  const own = ownReturns(ctx)
  // The local and its copies, and the locals that hold the value of a call of them.
  const functions = new Set([id])
  const results = new Set<string>()
  const isFunction = (e: TsirExpr): boolean => e.k === "var" && functions.has(String(e.ref))
  const isResult = (e: TsirExpr): boolean => (e.k === "call" && functions.has(String(e.callee))) || (e.k === "var" && results.has(String(e.ref)))
  let uses = 0
  let known = 0
  let fixes = 0
  let carried = false
  const fix = (value: TsirExpr, at: (type: TsirType) => boolean): void => {
    for (const e of branchesOf(value)) if ((isFunction(e) || isResult(e)) && at(e.type)) { known++; fixes++ }
  }
  const primitive = (type: TsirType): boolean => ["num", "bigint", "str", "bool"].includes(unaliased(type, declsOf(ctx)).k)
  const operand = (value: TsirExpr): void => fix(value, primitive)
  // The truth of a string is read off a field (`s.units`), which Lean cannot look up before it knows the type.
  const tested = (value: TsirExpr): void => fix(value, (type) => primitive(type) && unaliased(type, declsOf(ctx)).k !== "str")
  // A comparison with a nil is decided from the declared type, and its text need not name the value.
  const isPresentLit = (e: TsirExpr): boolean => e.k === "lit" && !isNilType(e.type)
  // The operands no text holds, which fix nothing: those of a comparison with a nil, and of a discarded value.
  const unemitted = new Set<TsirExpr>()
  const leaveOut = (e: TsirExpr): void => unboundIn(e).forEach((part) => unemitted.add(part))
  // A statement that names none of them says nothing, and none of those before it changes that.
  const using = function* (): Iterable<TsirStmt> {
    for (const s of rest) if (meet(localsOf(s), functions) || meet(localsOf(s), results)) yield s
  }
  walkStmts(using(), {
    stmt: (s) => {
      switch (s.k) {
        case "let":
          for (const e of s.init === null ? [] : branchesOf(s.init)) {
            if (!isFunction(e) && !(isResult(e) && landsAsIs(e.type, s.type, ctx))) continue
            ;(isFunction(e) ? functions : results).add(String(s.id))
            known++
          }
          return
        case "expr":
          if (isResult(s.expr)) known++
          leaveOut(s.expr)
          return
        case "return":
          if (s.value !== null && own.has(s.value) && "params" in source) fix(s.value, (type) => landsAsIs(type, source.result, ctx))
          return
        case "loop":
          // The test of a `while` or a `for` is emitted under a `!`, that of a `do … while` is not.
          if (s.cond !== null && s.kind !== "doWhile") tested(s.cond)
          return
        case "try":
          if (outerWrites([s], ctx).length > 0 && [...functions].some((f) => mentionsLocal([s], f))) carried = true
      }
    },
    expr: (e) => {
      if (isFunction(e) || isResult(e)) uses++
      if (e.k === "eq" && (isNilType(e.l.type) || isNilType(e.r.type))) [e.l, e.r].forEach(leaveOut)
      // A number in a string is bound by its conversion.
      if (e.k === "strConcat" && unemitted.has(e)) return e.parts.forEach((part) => fix(part, (type) => unaliased(type, declsOf(ctx)).k === "num"))
      if (unemitted.has(e)) return
      switch (e.k) {
        case "num":
          return e.args.forEach(operand)
        case "strConcat":
          // A part alone is emitted as the value itself. A boolean part is the test of an `if`.
          if (e.parts.length > 1) e.parts.forEach((part) => fix(part, (type) => primitive(type) && unaliased(type, declsOf(ctx)).k !== "bool"))
          return
        case "rel":
          operand(e.l)
          return operand(e.r)
        case "not":
          return tested(e.arg)
        case "logic":
          // The left operand is the test of an `if`.
          return operand(e.r)
        case "eq":
          if (isPresentLit(e.r)) operand(e.l)
          if (isPresentLit(e.l)) operand(e.r)
          return
        case "call": {
          const callee = ctx.program.declaration(String(e.callee))
          if (callee?.kind !== "function") return
          callee.node.params.forEach((p, i) => { if (e.args[i] !== undefined) fix(e.args[i], (type) => landsAsIs(type, p.type, ctx)) })
        }
      }
    },
  })
  return fixes > 0 && known === uses && !carried
}

/** The values of the `return` statements of the declaration itself, its lambdas' left out. */
function ownReturns(ctx: DeclarationScope): ReadonlySet<TsirExpr | null> {
  const { source } = ctx.names
  const values = ownReturnsMemo.get(source) ?? new Set("params" in source ? returnsOf(source.body).map((s) => s.value) : [])
  ownReturnsMemo.set(source, values)
  return values
}
const ownReturnsMemo = new WeakMap<DeclarationScope["names"]["source"], ReadonlySet<TsirExpr | null>>()

/** Whether the value of a local that holds functions leaves a type open that no use of the local fixes: the result of a
 * function that only throws, the error type of one that nothing calls (T-P6-169), also in an array, a tuple or the result
 * of a function, or a parameter the value drops and no argument names (T-P6-177). A local has one error type, the
 * one of its first use: one used first in a carrying `try` and then elsewhere, or whose own text has the declared one, is
 * ascribed too, and the lift of the block takes its call. So is one that shares its error type with another local, unless its
 * first use is at the declared one (T-P6-270). */
function leavesFunctionOpen(stmt: Extract<TsirStmt, { readonly k: "let" }>, init: TsirExpr, ctx: DeclarationScope, flow: Flow, rest: readonly TsirStmt[]): boolean {
  const values = presentBranchesOf(init, ctx)
  if (!holdsFunction(stmt.type, ctx) || !opensErrorType(init, ctx)) return false
  const uses = functionUses(String(stmt.id), rest, ctx, flow)
  if (uses.carriedOpen || (uses.joined && [...uses.errorTypes][0] !== DECLARED_ERROR)) return true
  const namesParameters = uses.landed || namesDropped(values, stmt.type, uses, ctx)
  if (values.every((v) => onlyThrows(v, ctx))) return flow.frame.carry !== null || !usesFixResult(String(stmt.id), rest, ctx) || !namesParameters
  const first = [...uses.errorTypes].find((at) => at !== CLOSURE_ERROR) ?? DECLARED_ERROR
  if (first !== DECLARED_ERROR && (uses.errorTypes.size > 1 || hasDeclaredError(values, ctx))) return true
  return !uses.landed && (!uses.called || !namesParameters || opensInside(init, stmt.type, ctx))
}

/** `rest` is what follows `stmt` in its block (a `let` without an initialiser and one of a function read it,
 * {@link definitelyAssigned}, {@link leavesFunctionOpen}). */
function emitStmt(stmt: TsirStmt, ctx: DeclarationScope, flow: Flow, rest: readonly TsirStmt[]): readonly string[] {
  switch (stmt.k) {
    case "let": {
      const name = ctx.lean.local(String(stmt.id)) || stmt.name
      const lean = mangleIdent(name)
      // A local a backward call writes back to is `let mut` whatever its JavaScript binding is (`ctx.writtenBack`).
      const keyword = stmt.mutable || ctx.writtenBack.has(String(stmt.id)) ? "let mut" : "let"
      if (stmt.init === null) {
        const unwritten = unwrittenValue(stmt.type)
        if (unwritten === undefined) {
          // TypeScript's definite-assignment check (strict) does not see a read inside a closure, so the translator
          // proves it itself: a placeholder only where every path writes the local before any read (T-P2-36).
          const placeholder = placeholderOf(stmt.type, ctx)
          if (placeholder === undefined) {
            return refuse("TSL-E508", `\`let ${stmt.name}\` has no initialiser and its type has no \`undefined\` to start from (nor a placeholder value)`)
          }
          if (!definitelyAssigned(String(stmt.id), rest)) {
            return refuse("TSL-E508", `\`let ${stmt.name}\` has no initialiser and its type has no \`undefined\` to start from (a read is not proven to follow a write on every path)`)
          }
          ctx.locals.set(String(stmt.id), stmt.type)
          return [`let mut ${lean} : ${tyOf(stmt.type, ctx)} := ${placeholder}`]
        }
        ctx.locals.set(String(stmt.id), stmt.type)
        return [`let mut ${lean} : ${tyOf(stmt.type, ctx)} := ${unwritten}`]
      }
      // The initialiser is emitted BEFORE the local enters scope (`let x = x + 1` shadows).
      // `const x = a[i]` keeps the option `getIndex` / `get` returns; later uses narrow it.
      // At a declared type that is itself an option (`const y: string | undefined = a[i]`, the element present), the value
      // converts at its flow site like any other: the kept option would be an option of an option (T-P6-129).
      const keepsOption = declaredIndexKeepsOption(stmt.init, declsOf(ctx)) && !isOptionType(stmt.type)
      // `const x = xs[0]` where a nil test left the element of `unknown` values at `{}`: the name is the carrier (T-P6-198).
      const carrier = namesCarrier(stmt, declsOf(ctx))
      const init = carrier ? { ...stmt.init, type: UNKNOWN_TYPE } : stmt.init
      const e = keepsOption ? emitKeptIndex(stmt.init as Extract<TsirExpr, { readonly k: "index" }>, stmt.type, ctx) : emitExpr(init, ctx, { named: true })
      // `const c = b` after a type predicate that adds a field to `b`: the name holds the record `b` is stored as (T-P6-223).
      const named = carrier ? UNKNOWN_TYPE : namedType(init, stmt.type, ctx)
      const local: TsirType = keepsOption ? { k: "option", some: named, none: "undef" } : named
      ctx.locals.set(String(stmt.id), local)
      const value = renderDoc(e.doc)
      // A value that holds only nils names no payload type, and a read of the local need not fix it (`x === undefined` is
      // decided statically): the local is ascribed its type, like a `let` without an initialiser (T-P6-156, T-P6-163).
      // The same for a function whose type only a use could fix, when none does, alone or in a container (T-P6-169, T-P6-177).
      const ascription = holdsOnlyNils(stmt.init, stmt.type, ctx) || leavesFunctionOpen(stmt, stmt.init, ctx, flow, rest) ? ` : ${tyOf(local, ctx)}` : ""
      return [...e.bindings, `${keyword} ${lean}${ascription} := ${value}`]
    }
    case "assign": {
      const e = emitExpr(stmt.value, ctx, stmt.target.k === "local" ? { local: String(stmt.target.local) } : {})
      const checks = assignedTag(stmt.target, stmt.value, e.doc, ctx)
      // The Lean record of a variant leaves its tag out: the assignment is the check that the value is the tag.
      if (isVariantTag(stmt.target, ctx)) return [...e.bindings, ...checks, "pure ()"]
      return [...e.bindings, ...checks, assignPlace(stmt.target, renderDoc(e.doc), ctx)]
    }
    case "expr":
      // A discarded value: only its (fallible) bindings have an effect.
      return discarded(stmt.expr, ctx)
    case "if": {
      const ladder = ladderOf(stmt)
      if (flatChains.enabled && ladder.rungs.length >= FLAT_CHAIN_MIN && flow.frame.carry === null) return emitLadder(ladder, ctx, flow)
      // A constructor test of an `unknown` local whose `then` block reads it at that kind: a match on the carrier
      // (T-P0-76, `unknown-match.ts`), the `then` block in the constructor's arm, the `else` block (or nothing) in `_`.
      const guard = carrierGuard(stmt.cond, ctx)
      if (guard !== undefined && readsNarrowed(stmt.then, guard.id, guard.extractor)) {
        const { pattern, value: thenLines } = withMatched(guard, ctx, () => emitBlock(stmt.then, ctx, flow).lines)
        const elseLines = stmt.else.length === 0 ? [] : emitBlock(stmt.else, ctx, flow).lines
        return [`match ${ctx.lean.ref(guard.id)} with`, `| ${pattern} =>`, ...block(thenLines), "| _ =>", ...block(elseLines)]
      }
      const cond = emitTest(stmt.cond, ctx)
      const thenLines = emitBlock(stmt.then, ctx, flow).lines
      const elseLines = stmt.else.length === 0 ? [] : emitBlock(stmt.else, ctx, flow).lines
      return [
        ...cond.bindings,
        ifThen(cond.doc),
        ...block(thenLines),
        ...(stmt.else.length === 0 ? [] : ["else", ...block(elseLines)]),
      ]
    }
    case "switch":
      return emitSwitch(stmt, ctx, flow)
    case "forOf":
      return scoped(ctx, () => emitForOf(stmt, ctx, flow))
    case "loop":
      return scoped(ctx, () => emitLoop(stmt, ctx, flow))
    case "break":
      return jumpLines({ k: "brk", target: targetOf("break", stmt.label, flow) }, flow)
    case "continue":
      return jumpLines({ k: "cont", target: targetOf("continue", stmt.label, flow) }, flow)
    case "return": {
      // In a backward function the value leaves with the parameters' post-state (`(v, post)`).
      const completes = (value: string, argument: string): Jump => {
        if (ctx.backward?.returns !== true) return { k: "ret", value, arg: argument }
        const pair = withPost(value, ctx.backward, ctx)
        return { k: "ret", value: pair, arg: pair }
      }
      if (stmt.value === null) return jumpLines(completes(isOptionType(ctx.resultType) ? "none" : "()", isOptionType(ctx.resultType) ? "none" : "()"), flow)
      const e = emitExpr(stmt.value, ctx)
      return [...e.bindings, ...jumpLines(completes(renderDoc(e.doc), renderDoc(paren(e.doc))), flow)]
    }
    case "throw": {
      // Inside an Effect computation a JavaScript exception is a defect, never a typed failure (EL-COMP-011 §2); the
      // front-end refuses `throw` in a `gen` body (TSL-E404), and a lambda inside one refuses here (T-P5-03b).
      if (isEffectScope(ctx)) return refuse("TSL-E500", "a `throw` inside an Effect computation has no emission: its exception is a defect (EL-COMP-011 §2), never a typed failure")
      const e = thrownValue(emitExpr(stmt.value, ctx), stmt.value.type, ctx)
      // In a backward function the thrown value travels with the post-state: `throwJs (v, post)` (spec 007 §8 R-ThrowPath).
      const thrown = renderDoc(e.doc)
      if (ctx.backward !== null) return [...e.bindings, `throwJs ${withPost(thrown, ctx.backward, ctx)}`]
      // In a block of a carrying `try` the thrown value travels with the carried locals' values (T-P2-33).
      if (flow.frame.carry !== null) return [...e.bindings, `throwJs (${thrown}, ${flow.frame.carry.state})`]
      return [...e.bindings, `throwJs ${thrown.startsWith("(") ? thrown : `(${thrown})`}`]
    }
    case "try":
      if (isEffectScope(ctx)) return refuse("TSL-E500", "a `try` inside an Effect computation has no emission: a JavaScript exception there is a defect, which `catch` does not observe (EL-COMP-011 §2)")
      return emitTry(stmt, ctx, flow)
    case "genBlock":
      // A generator block is emitted only as the body of its `Effect.gen` call (`effect.ts`, T-P5-03b); anywhere else:
      return refuse("TSL-E500", `a generator block (\`${stmt.lib}\`) has no emission (library adapters, P5)`)
    default:
      return assertNever(stmt, "TSIR statement")
  }
}

/** An `if … else if … else if … [else …]` ladder: the rungs (each test and its block, the `if` statements that each `else`
 * holds alone, in order) and the final `else` block (empty when there is none). */
interface Ladder {
  readonly rungs: readonly { readonly cond: TsirExpr; readonly then: readonly TsirStmt[] }[]
  readonly last: readonly TsirStmt[]
}

function ladderOf(stmt: Extract<TsirStmt, { readonly k: "if" }>): Ladder {
  const rungs: { readonly cond: TsirExpr; readonly then: readonly TsirStmt[] }[] = []
  let at = stmt
  for (;;) {
    rungs.push({ cond: at.cond, then: at.then })
    const next = at.else.length === 1 ? at.else[0]! : undefined
    if (next === undefined || next.k !== "if") return { rungs, last: at.else }
    at = next
  }
}

/** T-OUT-23 (C10.20, D-05): an `else if` ladder of at least {@link FLAT_CHAIN_MIN} rungs, flat. The nested emission puts
 * each test and `if` in the `else` of the one before, and Lean's `do` elaborator fails at about 65 rungs; the flat form
 * has a depth that does not grow with the rungs:
 *
 *     let sel_N ← _root_.List.findSomeM? (fun x => x ()) [
 *         fun (_ : Unit) => do
 *           <test 0's bindings>
 *           pure (if <test 0> then some 0 else none),
 *         …]
 *     match sel_N with
 *     | some 0 =>
 *         <block 0>
 *     …
 *     | _ =>
 *         <the final else, or pure ()>
 *
 * `findSomeM?` runs the tests left to right and stops at the first true one, so each test runs exactly when the nested
 * emission would have run it (once, and only after every earlier test was false), and the `match` runs the one block the
 * nested `if`s would have run. Tests and blocks are emitted in the nested emission's order (test 0, block 0, test 1, …).
 * Kept nested: a ladder in a carrying `try` block (whose nested `else` blocks re-declare the carried locals' instance),
 * a ladder with a test whose bindings write a local ({@link writesLocal}), which cannot move into a thunk, and (T-OUT-26)
 * a ladder whose flat form is over Lean's compile budget ({@link flatLadderFits}): its nested emission is then too deep,
 * and T-OUT-21's estimate refuses the function located instead of Lean's compiler failing the module. */
function emitLadder(ladder: Ladder, ctx: DeclarationScope, flow: Flow): readonly string[] {
  const rungs = ladder.rungs.map((rung) => {
    const tested = emitTest(rung.cond, ctx)
    return { bindings: tested.bindings, test: tested.doc, then: emitBlock(rung.then, ctx, flow).lines }
  })
  const last = ladder.last.length === 0 ? [] : emitBlock(ladder.last, ctx, flow).lines
  if (rungs.some((rung) => writesLocal(rung.bindings)) || !flatLadderFits([...rungs.map((rung) => rung.then), last])) {
    // The nested emission, from the same pieces.
    const nested = (k: number): readonly string[] => {
      const rung = rungs[k]!
      const rest = k + 1 < rungs.length ? nested(k + 1) : last
      return [...rung.bindings, ifThen(rung.test), ...block(rung.then), ...(k + 1 < rungs.length || ladder.last.length > 0 ? ["else", ...block(rest)] : [])]
    }
    return nested(0)
  }
  return flatLadder(rungs, last, ctx)
}

/** A ladder's rung, emitted: the test's bindings, the test, and the block it guards. */
interface EmittedRung {
  readonly bindings: readonly string[]
  readonly test: LeanTest
  readonly then: readonly string[]
}

/** The flat form of a ladder ({@link emitLadder}) from its emitted pieces: the tests as thunks run in order by
 * `List.findSomeM?`, then one `match` on the index of the first true one, whose last arm is `last` (the final `else`, or
 * `pure ()` when it is empty). The one flat-ladder emitter: an `else if` ladder and a long `switch` ({@link emitSwitch},
 * T-OUT-26) both go through it. The caller has checked that no test's bindings write a local ({@link writesLocal}). */
function flatLadder(rungs: readonly EmittedRung[], last: readonly string[], ctx: DeclarationScope): readonly string[] {
  const selected = ctx.names.fresh("sel")
  const lines = [...thunkList(`let ${selected} ← _root_.List.findSomeM? (fun x => x ())`, rungs.map((rung, k) => ({ bindings: rung.bindings, value: `(${ifThen(rung.test)} some ${k} else none)` })))]
  lines.push(`match ${selected} with`)
  rungs.forEach((rung, k) => {
    lines.push(`| some ${k} =>`)
    pushAll(lines, block(rung.then, 4))
  })
  lines.push("| _ =>")
  pushAll(lines, block(last, 4))
  return lines
}

/** The `Option` an index read keeps for `const x = a[i]` (`declaredIndexKeepsOption`), at the declared element type. */
function emitKeptIndex(init: Extract<TsirExpr, { readonly k: "index" }>, declared: TsirType, ctx: DeclarationScope): Emission {
  const kept = emitIndex(init, ctx, false)
  const site = siteOf(ctx.flows, init)
  return keptIndexConversion(kept, init.type, declared, { rule: site?.rule ?? "declared", path: site?.path ?? "init" }, ctx)
}

/** The thrown value at the function's error type (T-P2-39, ADR-EL-007).
 *
 *  - Under the opaque carrier `TsLean.TslValue` (the thrown type is not a
 *    declared record/union): the value's `tsl-value/0` encoding, by the
 *    encoder the type's value form renders to (`ValueCodec.form`, `leanCodec`;
 *    T-VAL-05) in its structural flavour - the DRT captures a throw under the
 *    opaque carrier without a type (`ValueCodec.encodeUntyped`), so a union
 *    value is its variant's record, not `{variant}` - so the Lean throw is the
 *    JS one: `throw 7` is
 *    `throwJs (TsLean.Oracle.encNum (JsNum.int 7))`, i.e. `.int 7`, and a
 *    thrown record, union or tuple is encoded by its declaring module's
 *    `<Module>.Codec.enc_<decl>`. A value already of the carrier (an opaque
 *    library value: the `raw` form) is thrown as it is. A type that holds an
 *    `unknown` (`UNKNOWN_THROWN`), a `RegExp` or an Effect value (`noCodecReason`, the
 *    oracle's own check), and a type that holds a `null` or a `Date` (`thrownRefusal`), or with no form (a `bigint`, a function, an alias-only cycle, a refused declaration) is `TSL-E509` with
 *    the form's own reason, never an ill-typed `throwJs`. A `void` in it is
 *    `TSL-E500`: the carrier would say `undefined`.
 *  - Under a declared record or union: the value coerced to it (a variant
 *    record thrown where the union is declared takes its constructor). */
function thrownValue(e: Emission, type: TsirType, ctx: DeclarationScope): Emission {
  if (thrownErrName(ctx) === "TsLean.TslValue") {
    const why = noCodecReason(type)
    if (why !== undefined) return refuse("TSL-E509", why)
    const outcome = ctx.program.facts.codec.form(type)
    if ("refused" in outcome) return refuse("TSL-E509", outcome.refused)
    if (outcome.form.k === "raw") return e
    const untyped = thrownRefusal(outcome.form, ctx.program.facts.codec)
    if (untyped !== undefined) return refuse("TSL-E509", untyped)
    // The encoding says `undefined`, and a `void` may be any value (T-P6-262).
    if (holdsVoid(type, ctx.program.facts.types)) return refuse("TSL-E500", `the thrown value holds a \`void\`: ${VOID_READ}`)
    try {
      return { bindings: e.bindings, doc: raw(`(${leanEncoder(outcome.form, codecView(ctx.program, ctx.lean), "structural")} ${renderDoc(paren(e.doc))})`) }
    } catch (error) {
      if (error instanceof CodecRefused) return refuse("TSL-E509", error.message)
      throw error
    }
  }
  // Under a declared record or union the value was converted at its flow site (`emitExpr`).
  return e
}

/** The expression the arm tests of a `switch` compare against the case literals (T-CHK-31, C09.31). JavaScript evaluates
 * `switch (e)` once and compares that one value with each case, in order; an arm test built over `e` itself re-emitted
 * `e` (and every call in it) once per arm. `subject` is `e` emitted once, its bindings already in `lines`: a local or a
 * literal is atomic (reading it again evaluates nothing, and no arm body runs before a later arm's test), so it stays
 * as it is; any other scrutinee has its value bound to a fresh name (`let switch_n := …`, or the name its own last
 * binding already is) and the tests read a `var` of that name at the scrutinee's type. */
function boundScrutinee(scrutinee: TsirExpr, subject: Emission, lines: string[], ctx: DeclarationScope): TsirExpr {
  if (scrutinee.k === "lit" || (scrutinee.k === "var" && subject.bindings.length === 0)) return scrutinee
  const text = renderDoc(subject.doc)
  let name = text
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(text) || !ctx.names.invented.has(text)) {
    name = ctx.names.fresh("switch")
    lines.push(`let ${name} := ${text}`)
  }
  return { k: "var", ref: `l:${name}`, type: scrutinee.type, span: SPAN_LOCAL } as unknown as TsirExpr
}

function emitSwitch(stmt: Extract<TsirStmt, { readonly k: "switch" }>, ctx: DeclarationScope, flow: Flow): readonly string[] {
  // SwitchCase matches are literal (CaseMatch k: literal) — Lean's match
  // needs constructor patterns, so the chain is if/else.
  const subject = emitExpr(stmt.scrutinee, ctx)
  const lines: string[] = [...subject.bindings]
  const scrutinee = stmt.cases.some((c) => c.match.values.length > 0) ? boundScrutinee(stmt.scrutinee, subject, lines, ctx) : stmt.scrutinee
  // An unlabeled `break` left inside a case (after `stripSwitchBreaks`) names
  // the switch: `jumpLines` refuses it.
  const inner: Flow = { ...flow, targets: [...flow.targets, { id: 0, label: null, kind: "switch", frame: flow.frame }] }
  // The comparison is the `eq` emission's strict equality of the scrutinee's type (`expr.ts`): a number goes through
  // `JsNum` `==`, which is JavaScript's `===` here because every label the front end admits is an integer literal, of
  // either sign (`JsNum.int n`; `case -1` is the label -1 and `-0` the label 0, T-CHK-33; `NaN`, `Infinity`, a fractional
  // label and `undefined` are refused TSL-E235) and `nan`, `frac` and the infinities equal no `int`; an optional number
  // goes through `JsNum.strictEq` (T-P0-35). `switch-default-only.test.ts` holds the Node-vs-Lean rows (NaN, infinities, `-0` as scrutinee).
  const arms = stmt.cases.map((c) => {
    const tests = c.match.values.map((v) =>
      emitExpr({ k: "eq", strict: true, negate: false, l: scrutinee, r: { k: "lit", value: v, type: NUM, span: SPAN_LOCAL } } as unknown as TsirExpr, ctx),
    )
    return {
      // A test may bind (an optional number compares through `JsNum.strictEq`,
      // T-P0-35): its bindings run before the `if` that reads it, inside the
      // `else` of the previous arm.
      bindings: tests.flatMap((t) => t.bindings),
      joined: decided(raw(someHolds(tests.map((t) => renderDoc(t.doc))))),
      then: emitBlock(stripSwitchBreaks(c.body), ctx, inner).lines,
    }
  })
  // T-OUT-26 (C10.23, D-05): a switch of at least FLAT_CHAIN_MIN cases is the flat ladder of an `else if` ladder (the
  // nested chain below puts each case 6 elaboration steps below the one before it, and Lean fails from about 83 cases):
  // each case is a rung (its tests joined, its body), the `default` the final `else`. The scrutinee was evaluated once,
  // above; each test runs in its thunk, only when every earlier case was false. Kept nested, as for a ladder: a switch in
  // a carrying `try` block, and one whose test's bindings write a local.
  // Kept nested too: a switch whose flat form is over Lean's compile budget ({@link flatLadderFits}); the nested chain of
  // such a switch is then too deep, and the function is refused located (T-OUT-21's estimate) instead of failing Lean's
  // compiler.
  const defaultLines = stmt.default === null ? null : emitBlock(stripSwitchBreaks(stmt.default), ctx, inner).lines
  if (flatChains.enabled && arms.length >= FLAT_CHAIN_MIN && flow.frame.carry === null && !arms.some((arm) => writesLocal(arm.bindings)) && flatLadderFits([...arms.map((arm) => arm.then), defaultLines ?? []])) {
    pushAll(lines, flatLadder(arms.map((arm) => ({ bindings: arm.bindings, test: arm.joined, then: arm.then })), defaultLines ?? [], ctx))
    return lines
  }
  // The first arm's bindings go before the chain; a later arm with bindings
  // opens a nested `else` block so they are only run when reached.
  let depth = 0
  const pad = (ls: readonly string[]): string[] => ls.map((l) => "  ".repeat(depth) + l)
  arms.forEach((arm, i) => {
    if (i === 0) {
      pushAll(lines, arm.bindings)
      lines.push(ifThen(arm.joined))
    } else if (arm.bindings.length === 0) pushAll(lines, pad([`else ${ifThen(arm.joined)}`]))
    else {
      pushAll(lines, pad(["else"]))
      depth += 1
      pushAll(lines, pad([...arm.bindings, ifThen(arm.joined)]))
    }
    pushAll(lines, pad(block(arm.then)))
  })
  if (defaultLines !== null) {
    // No arm opened an `if`: the default is the whole switch and its statements run in place (the scrutinee's
    // bindings, emitted above, still run once, in order). An `else` here would dangle, or worse bind to the
    // `if` the previous statement ended with. A binding the default declares is renamed apart from every
    // visible one (`scoped-names.ts`), so it cannot capture a later read.
    if (arms.length === 0) pushAll(lines, defaultLines)
    else {
      pushAll(lines, pad(["else"]))
      pushAll(lines, pad(block(defaultLines)))
    }
  }
  return lines
}

/** Does `stmts` hold an unlabeled `break` that leaves the enclosing `switch`
 * (not one of a nested loop or `switch`)? */
function hasSwitchBreak(stmts: readonly TsirStmt[]): boolean {
  return stmts.some((s) => {
    switch (s.k) {
      case "break":
        return s.label === null
      case "if":
        return hasSwitchBreak(s.then) || hasSwitchBreak(s.else)
      case "try":
        return hasSwitchBreak(s.body) || (s.handler !== null && hasSwitchBreak(s.handler)) || (s.finalizer !== null && hasSwitchBreak(s.finalizer))
      case "genBlock":
        return hasSwitchBreak(s.body)
      default:
        return false
    }
  })
}

/** A case body without the `break`s that leave the `switch` (JS: the rest of
 * the case is skipped): the statements after an `if` that may break move into
 * both of its branches, where they follow each branch's own statements, and a
 * `break` drops the rest of its list. Exact, and it duplicates only the rest
 * of the case. A `break` inside a `try` stays (`TSL-E506` at emission). */
export function stripSwitchBreaks(stmts: readonly TsirStmt[]): readonly TsirStmt[] {
  const out: TsirStmt[] = []
  for (let i = 0; i < stmts.length; i++) {
    const s = stmts[i]!
    if (s.k === "break" && s.label === null) return out
    if (s.k === "if" && hasSwitchBreak([s])) {
      const rest = stmts.slice(i + 1)
      out.push({ ...s, then: stripSwitchBreaks([...s.then, ...rest]), else: stripSwitchBreaks([...s.else, ...rest]) })
      return out
    }
    out.push(s)
  }
  return out
}

/* ------------------------------------------------------------------ *
 * Loops
 * ------------------------------------------------------------------ */

/** A state tuple of names: `()`, `a`, `(a, b, c)`. */
const tuple = (names: readonly string[]): string => (names.length === 0 ? "()" : names.length === 1 ? names[0]! : `(${names.join(", ")})`)

/** The projection of the `i`-th of `n` components of a right-nested tuple. */
function projection(state: string, i: number, n: number): string {
  return tupleProjection(state, i, n)
}

/** The `Loop.run` call: rebinding the state, the iteration lines, and after
 * it the carried locals rebound and the escaping jumps dispatched. */
function runLoop(
  names: { readonly base: string },
  state0: string,
  stateVars: readonly string[],
  carriedOuter: readonly string[],
  iteration: readonly string[],
  frame: Frame,
  ctx: DeclarationScope,
  flow: Flow,
): readonly string[] {
  const { base } = names
  // In a block of a carrying `try` the loop runs at the block's error type `E × σ` (T-P2-61): a throw from an
  // iteration carries the carried locals' values at the throw, not at the loop's start.
  const err = frame.carry === null ? ctx.errName : `${ctx.errName} × type_of% ${frame.carry.state}`
  const bind = stateVars.map((v, i) => `let mut ${v} := ${projection(base, i, stateVars.length)}`)
  const run = `TsLean.Loop.run (ε := ${err}) (ρ := ${flow.retType}) (fun (${base} : type_of% ${state0}) => do`
  // T-OUT-24: nothing after the loop reads its outcome (no escaping jump, no carried local): the call is a statement of
  // its own, `_root_.Functor.discard <| …` (rooted, so a source local `discard` or `Functor` cannot capture it), which
  // may end a `do` block, so no `pure ()` follows it. Otherwise the outcome is bound through a tuple pattern and the
  // carried locals and the dispatch read it; a block may end with either (a reassignment `s := …` or a `match`), so no
  // `pure ()` follows them either. A `pure ()` after a `Loop.run` is a no-op that Lean's `do` elaborator pays for
  // superlinearly: a dozen sequential loops in one block timed out its heartbeats at the function (measured in the
  // T-OUT-24 handoff).
  const head = frame.escapes.size === 0 && carriedOuter.length === 0 ? `_root_.Functor.discard <| ${run}` : `let (${frame.escapes.size === 0 ? "_" : `${base}_ctl`}, ${carriedOuter.length === 0 ? "_" : `${base}_st`}) ← ${run}`
  const lines = [head, ...indentBlock([...bind, ...iteration], 4), `  ) ${state0}`]
  // Only the locals declared outside the loop outlive it; a `for`
  // initialiser's own locals are scoped to the loop (JS block scoping).
  carriedOuter.forEach((v) => {
    const i = stateVars.indexOf(v)
    lines.push(`${v} := ${projection(`${base}_st`, i, stateVars.length)}`)
  })
  return [...lines, ...dispatch(`${base}_ctl`, frame.escapes, flow, targetMap(flow), ctx)]
}

/** In a block of a carrying `try`, the start of a `Loop.run` iteration that assigns a carried local: the lift of the
 * values the state rebinding just read (the instance declared before the loop holds the values at its start). */
function iterationTag(carriedOuter: readonly string[], flow: Flow): readonly string[] {
  const carry = flow.frame.carry
  return carry !== null && carriedOuter.some((v) => carry.names.includes(v)) ? [carry.tag] : []
}

/** `while (c) b`, `for (init; c; u) b`, `do b while (c)` as `Loop.run`. */
function emitLoop(stmt: Extract<TsirStmt, { readonly k: "loop" }>, ctx: DeclarationScope, flow: Flow): readonly string[] {
  const id = flow.counter.next++
  const base = ctx.names.fresh("loop")
  const lines: string[] = []
  // `for` initialiser: an expression list runs in the enclosing block; a
  // declaration list is evaluated in a `do` term whose locals are the loop's.
  const initLets = stmt.init.filter((s): s is Extract<TsirStmt, { readonly k: "let" }> => s.k === "let")
  const initOther = stmt.init.filter((s) => s.k !== "let")
  pushAll(lines, emitIn(initOther, ctx, flow).lines)
  const initNames = initLets.map((s) => mangleIdent(declaredName(String(s.id), s.name, ctx.lean.local)))
  const carriedOuter = outerWrites([stmt], ctx).map(mangleIdent)
  const stateVars = [...carriedOuter, ...initNames.filter((n) => !carriedOuter.includes(n))]
  let state0 = tuple(carriedOuter)
  if (initLets.length > 0) {
    state0 = `${base}_s0`
    const initFlow: Flow = { ...flow, frame: newFrame("inline") }
    lines.push(`let ${state0} ← (do`)
    pushAll(lines, indentBlock([...emitIn(initLets, ctx, initFlow).lines, `pure ${tuple(stateVars)}`], 4))
    lines.push("  )")
  }
  const state = tuple(stateVars)
  const cond = (): TestEmission | null => {
    if (stmt.cond === null) return null
    return emitTest(stmt.cond, ctx)
  }
  const target: Target = { id, label: stmt.label, kind: "loop", frame: flow.frame }
  const tail = (keyword: "return" | "pure"): readonly string[] => {
    if (stmt.kind === "doWhile") {
      const c = cond()
      if (c === null) return [`${keyword} (TsLean.Loop.Step.next ${state})`]
      return [...c.bindings, `${keyword} (${ifThen(c.doc)} TsLean.Loop.Step.next ${state} else TsLean.Loop.Step.done .normal ${state})`]
    }
    // (an update that assigns a carried local re-declares the lift, so a fallible step after it in the update carries it)
    return [...emitIn(stmt.update, ctx, { ...flow, frame: newFrame("inline", null, "()", null, flow.frame.carry) }).lines, `${keyword} (TsLean.Loop.Step.next ${state})`]
  }
  // In a block of a carrying `try` the iteration is a block of it too (T-P2-61): it throws the pair, re-declares the
  // lift after every statement that assigns a carried local, and starts from the values the previous iteration left.
  const frame = newFrame("loop", target, state, tail, flow.frame.carry)
  const inner: Flow = { ...flow, frame, targets: [...flow.targets, target] }
  const iteration: string[] = [...iterationTag(carriedOuter, flow)]
  if (stmt.kind !== "doWhile") {
    const c = cond()
    if (c !== null) {
      pushAll(iteration, c.bindings)
      iteration.push(ifThen(decided(raw(`!${renderDoc(paren(c.doc))}`))), `  return (TsLean.Loop.Step.done .normal ${state})`)
    }
  }
  pushAll(iteration, emitBlock(stmt.body, ctx, inner).lines)
  if (completesNormally(stmt.body)) pushAll(iteration, tail("pure"))
  return [...lines, ...runLoop({ base }, state0, stateVars, carriedOuter, iteration, frame, ctx, flow)]
}

/** Does a labelled `break`/`continue` naming `label` sit inside a nested loop
 * of `body` (Lean's `break` would leave only that nested loop)? */
function labelledJumpFromNestedLoop(body: readonly TsirStmt[], label: string, nested: boolean): boolean {
  return body.some((s) => {
    switch (s.k) {
      case "break":
      case "continue":
        return nested && s.label === label
      case "if":
        return labelledJumpFromNestedLoop(s.then, label, nested) || labelledJumpFromNestedLoop(s.else, label, nested)
      case "switch":
        return s.cases.some((c) => labelledJumpFromNestedLoop(c.body, label, nested)) || (s.default !== null && labelledJumpFromNestedLoop(s.default, label, nested))
      case "try":
        return labelledJumpFromNestedLoop(s.body, label, nested) || (s.handler !== null && labelledJumpFromNestedLoop(s.handler, label, nested)) || (s.finalizer !== null && labelledJumpFromNestedLoop(s.finalizer, label, nested))
      case "forOf":
        return labelledJumpFromNestedLoop(s.body, label, true)
      case "loop":
        return labelledJumpFromNestedLoop([...s.init, ...s.update, ...s.body], label, true)
      case "genBlock":
        return labelledJumpFromNestedLoop(s.body, label, nested)
      default:
        return false
    }
  })
}

/** Whether nothing in a `for…of` gives the functions its iterable holds their type: no local holds it, and it is judged as
 * one that only the loop reads (T-P6-190). */
function iteratesOpen(stmt: Extract<TsirStmt, { readonly k: "forOf" }>, ctx: DeclarationScope, flow: Flow): boolean {
  const { type, span } = stmt.iterable
  const id = `${stmt.binding}#iterated` as const
  const held = { k: "let", id, name: id, mutable: false, type, init: stmt.iterable } as const
  return leavesFunctionOpen(held, stmt.iterable, ctx, flow, [{ ...stmt, iterable: { k: "var", ref: id, type, span } }])
}

function emitForOf(stmt: Extract<TsirStmt, { readonly k: "forOf" }>, ctx: DeclarationScope, flow: Flow): readonly string[] {
  const iterable = iterableList(stmt.iterable, ctx, iteratesOpen(stmt, ctx, flow))
  const name = ctx.lean.local(String(stmt.binding))
  const elem = iteratedElementOf(stmt.iterable.type, declsOf(ctx))
  if (elem !== undefined) ctx.locals.set(String(stmt.binding), elem)
  // `for (let x of xs) { x = … }`: the binding is a mutable local of the
  // iteration (a Lean `for` binder is not).
  const copy = outerWrites(stmt.body, ctx).includes(name) ? [`let mut ${mangleIdent(name)} := ${mangleIdent(name)}`] : []
  // In a block of a carrying `try`, an iteration starts from the carried locals' values the previous one left: the lift
  // declared before the loop holds the values at its start (T-P2-33).
  const carry = flow.frame.carry
  if (carry !== null && outerWrites(stmt.body, ctx).some((w) => carry.names.includes(mangleIdent(w)))) copy.push(carry.tag)
  const id = flow.counter.next++
  if (stmt.label === null || !labelledJumpFromNestedLoop(stmt.body, stmt.label, false)) {
    // Lean's `for` over the list: its `break`/`continue` are the loop's own.
    const target: Target = { id, label: stmt.label, kind: "for", frame: flow.frame }
    const iter = iterable.text
    return [
      ...iterable.bindings,
      `for ${mangleIdent(name)} in ${/^[\w.«»']+$/.test(iter) || iter.startsWith("(") ? iter : `(${iter})`} do`,
      ...block([...copy, ...emitBlock(stmt.body, ctx, { ...flow, targets: [...flow.targets, target] }).lines]),
    ]
  }
  // A labelled jump from a nested loop leaves this loop: `Loop.run` over the
  // rest of the list, so the jump is an outcome like any other.
  const base = ctx.names.fresh("loop")
  const carriedOuter = outerWrites([stmt], ctx).map(mangleIdent)
  const rest = `${base}_rest`
  const stateVars = [...carriedOuter, `${base}_xs`]
  const state = tuple([...carriedOuter, rest])
  const target: Target = { id, label: stmt.label, kind: "loop", frame: flow.frame }
  const tail = (keyword: "return" | "pure"): readonly string[] => [`${keyword} (TsLean.Loop.Step.next ${state})`]
  // (in a block of a carrying `try`, `copy` re-declares the lift at the start of an iteration, T-P2-61)
  const frame = newFrame("loop", target, state, tail, flow.frame.carry)
  const inner: Flow = { ...flow, frame, targets: [...flow.targets, target] }
  const iteration = [
    `let ${mangleIdent(name)} :: ${rest} := ${base}_xs | return (TsLean.Loop.Step.done .normal ${tuple([...carriedOuter, `${base}_xs`])})`,
    ...copy,
    ...emitBlock(stmt.body, ctx, inner).lines,
    ...(completesNormally(stmt.body) ? tail("pure") : []),
  ]
  const state0 = tuple([...carriedOuter, iterable.text.startsWith("(") || /^[\w.«»']+$/.test(iterable.text) ? iterable.text : `(${iterable.text})`])
  return [...iterable.bindings, ...runLoop({ base }, state0, stateVars, carriedOuter, iteration, frame, ctx, flow)]
}

/* ------------------------------------------------------------------ *
 * try / catch / finally
 * ------------------------------------------------------------------ */

/** Does a call of a backward function sit inside the `try`? Its write-back and its rethrow are emitted with the call
 * (`emitSettledCall`), where no carried state follows them. */
function callsBackward(stmt: TsirStmt, ctx: DeclarationScope): boolean {
  let found = false
  assignedOuterLocals([stmt], ctx.lean.local, (call) => {
    const places = writeBacksOf(call, ctx.program)
    if (places.length > 0) found = true
    return places
  })
  return found
}

function emitTry(stmt: Extract<TsirStmt, { readonly k: "try" }>, ctx: DeclarationScope, flow: Flow): readonly string[] {
  // The body, the handler and the finalizer are separate `do` terms: they
  // cannot assign the enclosing block's locals. A `try` that assigns some
  // carries them (T-P2-33): the blocks complete, and throw, with their values.
  const writes = outerWrites([stmt], ctx)
  if (writes.length > 0) {
    const assigned = inSource(writes.map((name) => `l:${name}`))
    if (ctx.backward !== null) return refuse("TSL-E505", `the \`try\` statement assigns ${assigned}, declared outside it, in a function that writes back to its parameters`)
    if (callsBackward(stmt, ctx)) return refuse("TSL-E505", `the \`try\` statement assigns ${assigned}, declared outside it, and calls a function that writes back to its arguments`)
  }
  const names = writes.map(mangleIdent)
  const base = names.length > 0 ? ctx.names.fresh("try") : ""
  const state = tuple(names)
  const carry: Carried | null = names.length === 0
    ? null
    : { names, state, tag: `let ${base}_lift : TsLean.Carry.Lift ${ctx.errName} (type_of% ${state}) := TsLean.Carry.tag ${state}` }
  const frame = newFrame("try", null, "()", null, carry)
  const inner: Flow = { ...flow, frame }
  // A carrying block rebinds the carried locals as `let mut` copies (of the enclosing values in the body, of the state
  // at the throw in the handler and the finalizer) and declares the lift of their values.
  const rebind = (from: string | null): readonly string[] => carry === null
    ? []
    : [...names.map((v, i) => `let mut ${v} := ${from === null ? v : projection(from, i, names.length)}`), carry.tag]
  const within: DeclarationScope = { ...ctx, carrying: carry !== null }
  const bodyLines = [...rebind(null), ...emitBlock(stmt.body, within, inner).lines]
  // The catch binding is a local of the handler's scope; its type is the
  // thrown value's, which no narrowing reads.
  const handlerLines = stmt.handler === null ? null : scoped(ctx, () => {
    if (stmt.catchBinding !== null) ctx.locals.delete(String(stmt.catchBinding))
    return [...rebind(`${base}_s`), ...emitIn(stmt.handler ?? [], within, inner).lines]
  })
  // A block that always leaves (`return`/`throw`/jump) needs no closing term.
  const closed = (lines: readonly string[], stmts: readonly TsirStmt[], end: string): readonly string[] => (completesNormally(stmts) ? [...lines, end] : lines)
  const finalizerLines = stmt.finalizer === null ? null : [...rebind(`${base}_s`), ...emitBlock(stmt.finalizer, within, { ...flow, frame: newFrame("finally", null, "()", null, carry) }).lines]
  const withCtl = frame.escapes.size > 0
  // (a carrying block's outcome type is written at the call, `typed`)
  const end = carry !== null ? `pure (${withCtl ? "TsLean.Loop.Ctl.normal" : "()"}, ${state})` : withCtl ? `pure (TsLean.Loop.Ctl.normal : TsLean.Loop.Ctl ${flow.retType})` : "pure ()"
  // `catch { … }` binds nothing: a named binder (`e`) would shadow a user
  // local of that name in the handler (`catch { return e.code }` returned the
  // THROWN value's field; reviewer finding, T-P2-32).
  // In a backward function the caught value is the `E` component of the thrown `(E, post)`; the post-state is the
  // parameters' values at the `try` (an assignment to one inside it is TSL-E505), which are still in scope.
  const caught_ = stmt.catchBinding === null ? "_" : mangleIdent(ctx.lean.local(String(stmt.catchBinding)))
  const binding = carry !== null ? `(${caught_}, ${base}_s)` : ctx.backward === null ? caught_ : `(${caught_}, _)`
  // The error type of every part is written: a carrying `try` throws `(E, state)`; a `try` inside a carrying block
  // throws `E` (the block's lift carries it), not the block's pair: without the pin its own `throwJs v` would have to
  // be the pair (`innerPlain` in test/fixtures/try-state, review F4).
  const result = withCtl ? `TsLean.Loop.Ctl ${flow.retType}` : "Unit"
  const typed = carry !== null
    ? ` (ε := ${ctx.errName} × type_of% ${state}) (α := ${result} × type_of% ${state})`
    : flow.frame.carry !== null ? ` (ε := ${ctx.errName})` : ""
  const typedFinally = carry !== null ? ` (ε := ${ctx.errName}) (σ := type_of% ${state}) (α := ${result})` : typed
  // `TsLean.tryCatch (do body) (fun e => do handler)`, wrapped in
  // `TsLean.tryFinally … (do finalizer)` when there is a finalizer.
  const caught: readonly string[] = handlerLines === null
    ? ["(do", ...indentBlock(closed(bodyLines, stmt.body, end), 4), "  )"]
    : [`(TsLean.tryCatch${typed}`, "  (do", ...indentBlock(closed(bodyLines, stmt.body, end), 6), "    )", `  (fun ${binding} => do`, ...indentBlock(closed(handlerLines, stmt.handler ?? [], end), 6), "    ))"]
  let term: readonly string[]
  if (finalizerLines === null) {
    // `(TsLean.tryCatch …)` without its outer parentheses.
    term = [caught[0]!.slice(1), ...caught.slice(1, -1), caught[caught.length - 1]!.slice(0, -1)]
  } else if (carry !== null) {
    // The finalizer completes with the carried locals' values.
    term = [`TsLean.tryFinallyState${typedFinally}`, ...indentBlock(caught, 2), `  (fun ${base}_s => do`, ...indentBlock([...finalizerLines, `pure ${state}`], 4), "  )"]
  } else {
    term = [`TsLean.tryFinally${typed}`, ...indentBlock(caught, 2), "  (do", ...indentBlock([...finalizerLines, "pure ()"], 4), "  )"]
  }
  if (carry !== null) return carriedTry(term, carry, base, withCtl, frame, ctx, flow)
  if (!withCtl) return term
  const ctl = ctx.names.fresh("try")
  // The result type is written at the `let`: a `try` whose block and handler
  // all leave (only by a loop jump) has no closing term to fix it, and the
  // dispatch `match` would otherwise pattern-match on `Loop.Ctl ?ρ` (T-CHK-36).
  return [`let ${ctl} : TsLean.Loop.Ctl ${flow.retType} ← ${term[0]}`, ...indentBlock(term.slice(1), 2), ...dispatch(ctl, frame.escapes, flow, targetMap(flow), ctx)]
}

/** A carrying `try` (T-P2-33): `term` left by `Carry.run` (a throw that escapes it is the JavaScript value again), or
 * inside a block of an enclosing carrying `try` by `Carry.nest` (a throw that escapes it carries the enclosing state,
 * which the enclosing handler reads); then the carried locals rebound from the final state and the jumps that left it
 * dispatched. */
function carriedTry(term: readonly string[], carry: Carried, base: string, withCtl: boolean, frame: Frame, ctx: DeclarationScope, flow: Flow): readonly string[] {
  const ctlName = withCtl ? `${base}_ctl` : "_"
  const outer = flow.frame.carry
  const leave = outer === null
    ? `TsLean.Carry.run (ε := ${ctx.errName})`
    : `TsLean.Carry.nest (fun ${carry.state} => ${outer.state})`
  const call = [`let (${ctlName}, ${base}_st) ← ${leave} (${term[0]!}`, ...indentBlock(term.slice(1), 2), "  )"]
  const rebound = carry.names.map((v, i) => `${v} := ${projection(`${base}_st`, i, carry.names.length)}`)
  const after = withCtl ? dispatch(`${base}_ctl`, frame.escapes, flow, targetMap(flow), ctx) : []
  return [...call, ...rebound, ...after]
}

/** Emit a statement list as a complete LeanDoc `do` block. */
export function emitStmtsDo(stmts: readonly TsirStmt[], ctx: DeclarationScope): LeanDoc {
  return leanDo(emitStmts(stmts, ctx).lines.map((l) => raw(l)))
}
