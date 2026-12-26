import { clockConstantProblem, clockUseProblem, clockUses, exprParts, idName, stmtParts, walkExpr, walkStmts } from "@ts-lean/tsir"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import type { ProgramFlowContext, TsirConst, TsirExpr, TsirFunction, TsirModule, TsirPart, TsirStmt } from "@ts-lean/tsir"
import { completesNormally, emitStmts, unreachableEnd } from "./stmt.ts"
import { emitExpr, tyOf } from "./expr.ts"
import { paren } from "./leandoc.ts"
import { print } from "./print.ts"
import { mangleIdent } from "./names.ts"
import { leanType } from "./types.ts"
import type { DeclRefusal, ProgramIndex } from "./program.ts"
import { assignedOuterLocals } from "./loops.ts"
import type { LeanNames } from "./lean-names.ts"
import { declarationScope, errorTypeOf, writtenBackOf } from "./scope.ts"
import type { ErrorType } from "./scope.ts"
import { refuse } from "./refusal.ts"
import { backwardModeOf, postTerm, refuseLateWriteLambdas, writeBacksOf } from "./backward-mode.ts"
import { isNilType, isOptionType } from "./types.ts"
import { checkConstant } from "./model-run.ts"
import { rebindStatements } from "./builders.ts"

/** Declaration emission (T-P2-06, ADR-EL-007/010): ONE function or module constant at a time.
 *
 * Each TsirFunction becomes a Lean `def` in `JsResult ε`, where ε is the
 * thrown type (`TsLean.TslValue` for an opaque thrown value, the record for a
 * declared one) and a generic `{ε : Type}` when the function never throws.
 * Self- and mutual recursion use `partial_fixpoint`; there is NO termination
 * synthesis: termination is a separate proof obligation, not a generation-time
 * synthesis (ADR-EL-007: this is the class of legacy-emitter complexity the
 * new pipeline removes).
 *
 * Which declarations are emitted, in which order, and how the module file is
 * assembled from them is `translation.ts`'s: this file builds the
 * {@link DeclarationScope} of a declaration and emits it. */

/** Re-exported from `scope.ts`, where the scope constructor reads them. */
export { errorTypeOf }
export type { ErrorType }

export interface FunctionEmission {
  readonly name: string
  /** The `def`/`partial_fixpoint` lines, in placement order. */
  readonly lines: readonly string[]
  readonly errorType: ErrorType
  /** The ids of the mutated parameters, in parameter order, when the function is emitted in backward mode (T-OUT-03);
   * `null` for a forward function. */
  readonly backward: readonly string[] | null
  /** The names the declaration's supply handed out, in order. */
  readonly invented: readonly string[]
}

/** A constant that reads one whose value the reference run cannot tell (the verdict `blocked`, T-P6-209): the constants on the
 * path to that one, and the refusal of this one where none of them is refused. */
export interface UnprovenRead {
  readonly reads: readonly string[]
  readonly refusal: DeclRefusal
}

export interface ConstantEmission {
  /** The `def` line. */
  readonly lines: readonly string[]
  /** The names the declaration's supply handed out, in order. */
  readonly invented: readonly string[]
  readonly unproven?: UnprovenRead
}

/** Emit one function. Recursive functions (self or mutual) carry the
 * `partial_fixpoint` clause after the body and no termination evidence. */
export function emitFunction(source: TsirFunction, recursive: boolean, program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): FunctionEmission {
  // Every local is emitted under a name no visible binding shares (T-P0-58).
  const names = lean.forDeclaration(source.id as string)
  const fn = names.source as TsirFunction
  // The effect summary is the ownership contract the translator consumes (T-P3-08, T-OUT-03, spec 007 §4): a write
  // into a parameter's value is an update the caller observes in JavaScript, which a forward `def` returning only the
  // result would drop. A function whose every written parameter is proven uniquely owned (and does not escape) is
  // emitted in BACKWARD mode (`backward-mode.ts`): it returns the parameters with the result and on the throw
  // channel. Any other producer of a written parameter gets a loud refusal (`TSL-E501`, and `TSL-E507` for its
  // users), never a silent forward def. (`mutatesCaptures` is not consulted: the front-end sets it for any local
  // reassignment, and R-Capture is enforced at lowering, TSL-E302.)
  const mode = backwardModeOf(fn)
  if (mode.k === "refused") refuse("TSL-E501", mode.detail)
  const mutated = mode.k === "backward" ? mode.mutated : []
  // A lambda that can throw carries the post-state at its creation: refused when a write can come after it.
  if (mode.k === "backward") refuseLateWriteLambdas(fn, mutated, program)
  // The locals a call of a backward function writes back to (the caller's `let mut`s), and the parameters among them:
  // a parameter the function writes back to but does not return would lose the update to its own caller.
  const writtenBack = writtenBackOf(fn, program)
  for (const p of fn.params) {
    if (writtenBack.has(String(p.id)) && !mutated.includes(String(p.id))) {
      refuse("TSL-E501", `passes its parameter \`${p.name}\` (${String(p.id)}) at a mutated position of a backward function, but is not itself a backward function over it: the update would not reach its caller (spec 007 §4)`)
    }
  }
  // A parameter the body reassigns (`n = n - 1`) is a JS local: it becomes a
  // `let mut` copy (a Lean parameter is immutable). So is a parameter a backward call writes back to, and each
  // mutated parameter (rebound at entry, the value the function returns).
  const paramNames = new Set(fn.params.map((p) => names.local(String(p.id)) || p.name))
  const reassigned = assignedOuterLocals(fn.body, names.local, (call) => writeBacksOf(call, program)).filter((name) => paramNames.has(name))
  const mutatedNames = mutated.map((id) => names.local(id) || fn.params.find((p) => String(p.id) === id)!.name)
  // Invented names avoid every name of the declaration (T-P2-40): `names.fresh`.
  const scope = declarationScope(names, program, lean, flowContext)
  const { backward } = scope
  const kind = errorTypeOf(fn, program.fixedError(fn.id as string), program.meetsFunctionField(fn.id as string))
  const params = fn.params.map((p) => {
    const name = names.local(String(p.id)) || p.name
    scope.locals.set(String(p.id), p.type)
    return { name, text: `(${mangleIdent(name)} : ${tyOf(p.type, scope)})` }
  })
  // A function that reads the clock takes the reads of its run first (T-P6-60): every theorem about it quantifies over them.
  const binder = `${kind === "generic" ? "{ε : Type} " : ""}${scope.clock === null ? "" : `(${scope.clock.name} : TsLean.JsDate.Clock) `}`
  const resultType = tyOf(fn.result, scope)
  const signature = backward === null
    ? `def ${lean.site(fn.id as string)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${scope.errName} ${resultType} :=`
    : `def ${lean.site(fn.id as string)} ${binder}${params.map((p) => p.text).join(" ")}${params.length === 0 ? "" : " "}: TsLean.JsResult ${scope.errName} (${resultType} × ${backward.postType}) :=`
  const lines: string[] = [signature.replace(/ +:/, " :")]
  // The end of the body, where control can reach it: forward, the unreachable-end failure (or nothing for a void
  // body); backward, a void body completes with `((), post)`.
  const closing = (): readonly string[] => {
    if (backward === null) return unreachableEnd(fn.body, fn.result)
    if (!completesNormally(fn.body)) return []
    if (isNilType(fn.result) || isOptionType(fn.result)) return [`pure (${isOptionType(fn.result) ? "none" : "()"}, ${postTerm(backward, scope)})`]
    return ["TsLean.failModel TsLean.ModelError.unsupported"]
  }
  if (fn.body.length === 0 && backward === null) {
    lines.push("  pure ()")
  } else {
    lines.push("  do")
    // A local builder's update is an assignment of the local (T-P2-31): loops and `try` carry it like any other.
    const body = emitStmts(rebindStatements(fn.body, scope.rebindings), scope)
    const copies = [...new Set([...mutatedNames, ...reassigned])].map((n) => `let mut ${mangleIdent(n)} := ${mangleIdent(n)}`)
    const all = [...copies, ...body.lines, ...closing()]
    // T-OUT-21: a block Lean's `do` elaborator cannot reach the end of is refused here, at the function, not left to fail
    // the whole module in Lean.
    const deep = tooDeep(all)
    if (deep !== null) refuse("TSL-E500", `has a body too deep for Lean to elaborate: ${deep}; split it into smaller functions`)
    for (const line of all.length === 0 ? ["pure ()"] : all) lines.push(`    ${line}`)
  }
  // A clock read with no position of its own (T-P6-60, H-18): the front end refuses it; a TSIR from elsewhere may hold one.
  // Judged after the emission, so a node the emitter does not know is reported by the emitter.
  for (const use of clockUses(fn.body, program.clockReaders)) {
    const problem = clockUseProblem(use)
    if (problem !== null) refuse("TSL-E500", problem)
  }
  if (recursive) lines.push("partial_fixpoint")
  return { name: fn.name, lines, errorType: kind, backward: backward === null ? null : mutated, invented: [...names.invented] }
}

/** T-OUT-21 (C10.18, D-05): how deep Lean's `do` elaborator recurses on a function's block, in its own units. Lean
 * elaborates each element of a `do` block inside the elaboration of the elements before it, and a nested block (a branch,
 * a loop body, a lambda's `do`, a `try` body) inside the element that holds it, so a long block fails with `maximum
 * recursion depth has been reached` (`maxRecDepth`, 512 by default) at the function, and the error fails the module.
 *
 * The estimate is the deepest point of the block: an element sits at the sum of the costs of the elements before it in its
 * block, and a nested block starts {@link NEST_COST} below its element, after the element's own cost. The costs were
 * measured on real Lean (4.34) with families of one element repeated until Lean failed, the error's position giving the
 * depth: a plain element (`let x := …`, `s := …`, `pure …`) 1; a bind (`let x ← …`) 2; a tuple pattern 5 as a `let`
 * (`let (a, b) := …`) and 7 as a bind (`let (c, st) ← TsLean.Loop.run …`); `if … then` 2 alone or before an `else if`,
 * 1 when a plain `else` follows; `else`, `else if`, a `match` arm and a closing parenthesis 0; `for` 1. A flat
 * `if … / else if … / … / else` chain (what a `switch` lowers to) is the exception to the sum along the block: Lean
 * expands each `else if` into an `else` whose block holds the rest of the chain, so the k-th `else if` of a chain sits
 * {@link ELSE_IF_STEP}·k below the chain's `if`, and its block (and a final `else`'s block) one step further and then
 * {@link NEST_COST} below; the elements after the chain still see only the `if`'s cost (measured: 240 three-case `switch`
 * statements in a row, and a 60-case `switch` followed by 130 statements, elaborate; an 85-case `switch` fails at its 82nd
 * `else if`). A `match` with many arms is the other exception (T-OUT-26: a `switch` of 8 cases or more is a flat ladder,
 * one `match` on the index of the case taken): Lean recurses once per arm, so the k-th arm sits {@link MATCH_ARM_STEP}·k
 * below the `match` (measured on arms holding `return k` or `s = s + k; break`: a flat `switch` of 850 cases elaborates,
 * 880 arms elaborate, and 899 arms fail, alone and five `if`s deep). That is the depth limit only: for arms with more code,
 * Lean's compiler runs out of heartbeats on a flat ladder long before (240 arms of 13 lines), a cost this estimate does not
 * see and {@link flatLadderFits} bounds before the ladder is emitted flat. On those families
 * and on fuzzed functions (sequences, branches, loops, early exits, `switch`, `try`, lambdas, nesting up to seven deep)
 * no function estimated under 503 failed on depth, and Lean accepted functions estimated up to 493. The estimate is a
 * calibrated heuristic, not a proof: a function it admits that Lean still rejects is the old loud elaboration error, never
 * a silent value. */
export const ELABORATION_BUDGET = 400

/** The depth check: `enabled` off is the emission before T-OUT-21 (the tests' control). */
export const elaboration = { enabled: true, budget: ELABORATION_BUDGET }

/** How far below its element a nested block starts. */
const NEST_COST = 5

/** How far below the previous rung of a flat `if … / else if …` chain each `else if` sits: Lean reads `else if c then …`
 * as `else` holding `if c then …`, so a rung is a nested block (5) under an `if` (1). */
const ELSE_IF_STEP = 6

/** How far below a `match` its k-th arm sits, per arm (rounded up): Lean's limit of 512 over the about 895 arms it reaches
 * when the arms are `return k` or `s = s + k; break` (T-OUT-26), so a `match` of more than about 700 arms is over the
 * budget. A flat ladder ({@link flatLadderFits}) reaches its compile budget first, from about 325 such arms. */
const MATCH_ARM_STEP = 4 / 7

/** T-OUT-26 (C10.23, D-05): Lean's compile budget for a flat ladder (T-OUT-23's `match` on the index of the rung taken,
 * which a long `switch` is too). Lean's compiler (`LCNF`) has a heartbeat limit per declaration (`maxHeartbeats`, 200000),
 * and a flat ladder's cost grows with its arms times their code: the arms sit side by side at the ladder's depth, so the
 * depth estimate admits a ladder far larger than the compiler can take (measured: a `switch` of 240 cases of 13 lines
 * each, or 690 cases of 4 lines, times out at the function, where the depth estimate is under 100).
 *
 * The cost of a ladder of `arms` (each arm's emitted block; the final `else` or `default` is the last arm) is
 * `(arms.length + LADDER_ARM_BASE) × Σ (1 + lines + LADDER_IF_WEIGHT × if-lines)` over the arms, a line being a physical
 * line of the arm's block and an if-line one that starts with `if` or `else if`. Calibrated on real Lean (4.34) with the
 * heartbeats each function took (`IO.getNumHeartbeats` around its `def`, the compiler included), on flat switches with
 * eight arm bodies (`return k`; 1, 4 and 16 assignments; 1 and 4 `if`s in a row; `if`s nested 1, 3 and 8 deep; 4 and 13
 * lines mixing them) at 20 to 850 arms, and with one to four arms of 8 to 34 nested `if`s that `return` among `return k`
 * arms (the worst family: two such arms at the end of the `match`, 246 thousand heartbeats at 400 arms). Every function
 * measured over 200000 is over the budget, and every function measured took at most 0.42 heartbeats per unit of this
 * cost, so a ladder at the budget is estimated at about 150000 heartbeats at most. A calibrated heuristic, like the
 * depth estimate: a ladder it admits that Lean still rejects is a loud error at the function, never a silent value. */
export const LADDER_COMPILE_BUDGET = 350_000

/** The cost of an arm counted for every arm (and the arms' own count added to it): the linear part of the cost. */
const LADDER_ARM_BASE = 200

/** What an `if` line weighs over a plain line (its join point). */
const LADDER_IF_WEIGHT = 2

/** The compile cost of a flat ladder whose arms' blocks are `arms` ({@link LADDER_COMPILE_BUDGET}). */
export function flatLadderCost(arms: readonly (readonly string[])[]): number {
  let weight = 0
  for (const arm of arms) {
    const lines = arm.flatMap((l) => l.split("\n")).filter((l) => l.trim() !== "")
    weight += 1 + lines.length + LADDER_IF_WEIGHT * lines.filter((l) => /^(else )?if\b/.test(l.trim())).length
  }
  return (arms.length + LADDER_ARM_BASE) * weight
}

/** Is a ladder whose arms' blocks are `arms` emitted flat? With the depth check off (the tests' control), always; with it,
 * only within {@link LADDER_COMPILE_BUDGET}. Otherwise the ladder is emitted nested, whose depth T-OUT-21's estimate
 * judges: a ladder long enough to be over the compile budget is then too deep, and its function is refused located
 * (`TSL-E500`) with the standard detail, which is exact for the emission that was judged. */
export function flatLadderFits(arms: readonly (readonly string[])[]): boolean {
  return !elaboration.enabled || flatLadderCost(arms) <= LADDER_COMPILE_BUDGET
}

/** What one element of a block adds to the depth of the elements after it. `elseFollows`: the element is an `if` whose
 * next element in the block is a plain `else` (not an `else if`). */
function elementCost(text: string, elseFollows: boolean): number {
  if (/^else\b/.test(text) || text.startsWith("|") || text.startsWith(")")) return 0
  if (/^if\b/.test(text)) return elseFollows ? 1 : 2
  // a tuple pattern: 5 as a plain `let`, 7 as a bind (no emitter writes the plain form today; measured all the same)
  if (/^let \(/.test(text)) return text.includes("←") ? 7 : 5
  if (text.includes("←")) return 2
  return 1
}

/** The estimated elaboration depth of a `do` block, `block` its elements as the statement emitter returns them (indented
 * relative to the block; an element may hold several physical lines). */
export function elaborationDepth(block: readonly string[]): number {
  const lines = block.flatMap((l) => l.split("\n")).filter((l) => l.trim() !== "")
  const indent = (l: string): number => l.length - l.trimStart().length
  let deepest = 0
  // `items`: the block is the items of a list literal (the element that holds it ends with `[`, T-OUT-23's flat chains,
  // `thunkList` in `expr.ts`): Lean elaborates a list literal as a balanced tree, so each item starts at the block's
  // base instead of after the items before it.
  const walk = (from: number, to: number, base: number, items = false): void => {
    const level = indent(lines[from]!)
    let depth = base
    // the flat chain the element belongs to: the depth of its `if` and how many `else if` rungs came so far
    let chain = { at: 0, rungs: 0 }
    // the `match` the arms (`| …` elements) belong to: its depth and how many arms came so far (arms that open the block
    // belong to a `match` its element ends with, at the block's base)
    let match = { at: base, arms: 0 }
    for (let i = from; i < to;) {
      let end = i + 1
      while (end < to && indent(lines[end]!) > level) end++
      const text = lines[i]!.trim()
      const cost = elementCost(text, end < to && /^else\b(?! if\b)/.test(lines[end]!.trim()))
      // where the element sits, and where its nested block starts
      let at = depth
      let inner = depth + cost + NEST_COST
      if (/^match\b/.test(text)) match = { at: depth, arms: 0 }
      else if (text.startsWith("|")) {
        match = { at: match.at, arms: match.arms + 1 }
        deepest = Math.max(deepest, match.at + Math.ceil(MATCH_ARM_STEP * match.arms))
      }
      if (/^if\b/.test(text)) chain = { at: depth, rungs: 0 }
      else if (/^else if\b/.test(text)) {
        chain = { at: chain.at, rungs: chain.rungs + 1 }
        at = chain.at + ELSE_IF_STEP * chain.rungs
        inner = at + 1 + NEST_COST
      } else if (/^else\b/.test(text)) {
        // one below the last rung; with no rung, that is where the `if`'s cost of 1 already put it
        at = chain.at + ELSE_IF_STEP * chain.rungs + 1
        inner = at + NEST_COST
      }
      deepest = Math.max(deepest, at)
      if (end > i + 1) walk(i + 1, end, inner, text.endsWith("["))
      depth = items ? base : depth + cost
      i = end
    }
    deepest = Math.max(deepest, depth)
  }
  if (lines.length > 0) walk(0, lines.length, 0)
  return deepest
}

/** Why Lean cannot elaborate the `do` block `block` ({@link elaborationDepth}), or `null`. */
function tooDeep(block: readonly string[]): string | null {
  const depth = elaborationDepth(block)
  return elaboration.enabled && depth > elaboration.budget ? `its \`do\` block nests ${depth} elaboration steps deep, over the budget of ${elaboration.budget} (Lean's \`maxRecDepth\`)` : null
}

/** The most elements of list literals, one inside the other, a computed constant may hold: an element sits behind those before it in
 * its list, and in the lists around it, and Lean's elaborator recurses along them. 1500 pass and 1600 fail (Lean 4.34.0, T-P6-227). */
export const LITERAL_DEPTH = 1350

/** The most values the literals of a computed constant may hold, a list or an object counted as {@link CONTAINER_WEIGHT}: Lean's code
 * generator recurses over the values it allocates. Of lists of 1, 2, 4 and 10 numbers it takes 1100, 900, 800 and 500 and not 1200,
 * 1000, 890 and 600, so 5400 is within its reach in each shape measured; this is 0.8 of it. */
export const LITERAL_WEIGHT = 4400
export const CONTAINER_WEIGHT = 4

const operands = (e: TsirExpr): readonly TsirExpr[] => exprParts(e).filter((part): part is TsirExpr => !Array.isArray(part))

/** How deep the elements of the list literals of `e` nest ({@link LITERAL_DEPTH}). */
export function literalDepth(e: TsirExpr): number {
  return operands(e).reduce((deepest, part, i) => Math.max(deepest, (e.k === "array" ? i + 1 : 0) + literalDepth(part)), 0)
}

/** What the literals of `e` weigh ({@link LITERAL_WEIGHT}). */
export function literalWeight(e: TsirExpr): number {
  return operands(e).reduce((sum, part) => sum + literalWeight(part), e.k === "array" || e.k === "object" ? CONTAINER_WEIGHT : 1)
}

/** Why the literals of the constant's value `value` are more than Lean takes, or `null`. */
function tooLarge(value: TsirExpr): string | null {
  if (!elaboration.enabled) return null
  const depth = literalDepth(value)
  if (depth > LITERAL_DEPTH) return `its list literals nest ${depth} elements, over the limit of ${LITERAL_DEPTH}`
  const weight = literalWeight(value)
  return weight > LITERAL_WEIGHT ? `its literals weigh ${weight} (${CONTAINER_WEIGHT} for a list or an object, 1 for any other value), over the limit of ${LITERAL_WEIGHT}` : null
}

/** The pure-vs-monadic emission discipline from T-P2-04 carries: a
 * function whose body needs no `do` bindings emits a pure term. */
export function isPureBody(fn: TsirFunction): boolean {
  return fn.throws === null && fn.effects.throws === false && fn.effects.libEffects.length === 0
}

/** Does the statement list (a function body) or the expression (a constant's value, lambda bodies included) hold a
 * statement of one of these kinds? The one TSIR walk (`@ts-lean/tsir`'s). */
function containsStmtKind(root: readonly TsirStmt[] | TsirExpr, kinds: ReadonlySet<string>): boolean {
  let found = false
  const visitor = { stmt: (statement: TsirStmt): void => { if (kinds.has(statement.k)) found = true } }
  if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], visitor)
  else walkExpr(root as TsirExpr, visitor)
  return found
}

/** `while`, `for (;;)` and `do … while` are `TsLean.Loop.run`, which Lean does not reduce; a `for…of` is a fold over the
 * collection, which it does (T-OUT-15 measured both). */
const LOOP_KINDS: ReadonlySet<string> = new Set(["loop"])

/** T-OUT-18 (C10.15): the constant of the same module, declared AFTER `constant`, that its initialiser reads while the
 * module loads (`null`: none). JavaScript initialises a `const` at its place in the module, so a read of one that starts
 * later is a `ReferenceError` (the temporal dead zone) that fails the load, though Lean, which orders its `def`s
 * callee-first ({@link ProgramIndex.emitOrder}), would define both and give a value. The judgement is therefore by
 * SOURCE position (`span.start`, then the place in the module's list for constants of one statement), never by emit order, and it applies to every constant: a pure term (`C = LATER`) as well as
 * one that needs bindings.
 *
 * What runs at load, and so counts, is decided by position:
 *  - a variable read is an evaluation of that name, wherever it sits (an operand, a record field, an array item, a branch
 *    of a conditional: the branch may be the one taken, so it counts);
 *  - a lambda is DEFERRED where it is only stored (the constant's own value, a record field, an array item, a branch):
 *    its body runs when something calls it, so a read in it is not a read at load (`F = (x) => x + LATER` loads);
 *  - everything in the argument or receiver position of a call, a library call or an external call may be called by it,
 *    and the callee of a call is called: a lambda there is walked, and a module declaration there is walked in full
 *    (its body, with its lambdas), the same way. (A call of a local function value cannot sit outside a lambda: the
 *    front end refuses an immediately-invoked lambda and a call of a field, so such a call is always inside a body that is
 *    walked.)
 *
 * A declaration walked in full is followed through functions and constants alike (the chain `D = f(); f() reads LATER`).
 * A constant that is only READ (not called, not passed on) is not walked: it was initialised at its own place, and is
 * checked on its own. A declaration of another module is never in a dead zone (imports are ordered by the importer
 * graph, cycles are `TSL-E511`); the constant itself is not either (that is the reference cycle, `TSL-E500`). */
function deadZoneBlocker(constant: TsirConst, program: ProgramIndex): string | null {
  const id = constant.id as string
  const home = program.declaration(id)?.module
  const local = (target: string): string => `\`${idName(target)}\``
  const walked = new Set<string>([id])
  // One statement may declare several constants (`export const C = LATER, LATER = 5`): they share a span, so the order
  // within the module's list (source order) breaks the tie.
  const declared = new Map<string, number>((program.modules.find((m) => m.path === home)?.constants ?? []).map((c, i) => [c.id as string, i]))
  const later = (node: TsirConst): boolean => node.span.start > constant.span.start || (node.span.start === constant.span.start && (declared.get(node.id as string) ?? 0) > (declared.get(id) ?? 0))
  let hit: string | null = null
  const reach = (target: string, deep: boolean, via: string | null): void => {
    if (hit !== null || !target.startsWith("v:")) return
    const decl = program.declaration(target)
    if (decl === undefined || decl.kind === "type" || decl.module !== home || target === id) return
    // An arrow or expression `const` is as uninitialised as a constant until its own place (a function DECLARATION is
    // hoisted, T-OUT-16): reading it as a value (`R = later`) is a ReferenceError too, whether or not anything calls it.
    if ((decl.kind === "constant" && later(decl.node)) || (decl.kind === "function" && decl.node.hoisted !== true && decl.node.span.start > constant.span.start)) {
      hit = `it reaches ${local(target)}, declared after it in the module (JavaScript evaluates the initialiser at its place in the load, when ${local(target)} is not yet initialised: a ReferenceError${via === null ? "" : `; reached through ${via}`})`
      return
    }
    if (!deep || walked.has(target)) return
    walked.add(target)
    if (decl.kind === "constant") expr(decl.node.value, true, local(target))
    else part(decl.node.body, true, local(target))
  }
  const part = (p: TsirPart, eager: boolean, via: string | null): void => {
    if (hit !== null) return
    if (Array.isArray(p)) {
      for (const s of p as readonly TsirStmt[]) for (const child of stmtParts(s)) part(child, eager, via)
      return
    }
    expr(p as TsirExpr, eager, via)
  }
  const expr = (e: TsirExpr, eager: boolean, via: string | null): void => {
    if (hit !== null) return
    switch (e.k) {
      case "var":
        reach(String(e.ref), eager, via)
        return
      case "lambda":
        if (!eager) return
        break
      case "call": {
        const callee = String(e.callee)
        reach(/^[vltx]:/.test(callee) ? callee : `v:${home}#${callee}`, true, via)
        for (const child of exprParts(e)) part(child, true, via)
        return
      }
      case "libCall":
      case "extCall":
        for (const child of exprParts(e)) part(child, true, via)
        return
      case "cond":
        // A literal test decides the branch at once: the other is never evaluated (`true ? 1 : LATER` loads).
        if (e.test.k === "lit" && typeof e.test.value === "boolean") {
          expr(e.test.value ? e.then : e.else, eager, via)
          return
        }
        break
      default:
        break
    }
    for (const child of exprParts(e)) part(child, eager, via)
  }
  expr(constant.value, false, null)
  return hit
}

/** T-OUT-19 (C10.16, D-05): the library calls a callee may hold in a constant's initialiser are the catalogue's facade forms
 * (`@ts-lean/tsir/builtins#FORM_IDS`: `Math.floor`, `reduce`, `filter`, `some`, `sort`, `new Set`, …). Each is a
 * deterministic function of its operands, with no randomness or I/O, and is modelled by a `TsLean` row (a clock read is not:
 * a constant that reaches one, `Date.now` or `new Date()`, is refused before, {@link emitConstant}, T-P6-60), so in a
 * callee it is judged exactly as when the same call is written directly in the initialiser: the reference run
 * ({@link checkConstant}, T-OUT-17) decides whether the run stays inside the model, and Lean's proof checks it completes.
 * A write a form performs (`sort` of a parameter) is a parameter write, refused on its own (`mutatesParams`). A library
 * call with no facade form (`form: null`: an adapter operation, such as the Effect library's) has no row and no value
 * Lean can compute; an opaque external (`Math.random`, an unmodelled member) is an `extCall`, judged by
 * {@link firstExternal}. */
const PURE_LIBRARY_FORMS: ReadonlySet<string> = new Set(FORM_IDS)

/** The first library call of the function (lambda bodies included) that is not a pure facade form, by its model id
 * (`null`: none). */
function unmodelledLibraryCall(fn: TsirFunction): string | null {
  let found: string | null = null
  walkStmts(fn.body, { expr: (e) => { if (found === null && e.k === "libCall" && (e.form === null || !PURE_LIBRARY_FORMS.has(e.form))) found = String(e.model) } })
  return found
}

/** The first opaque external operation reachable from `start` over call and value edges (reference order, depth first),
 * by its id without the `x:` prefix, so the refusal names the call that has no model (`null`: none). */
function firstExternal(start: string, program: ProgramIndex): string | null {
  const seen = new Set<string>()
  const visit = (current: string): string | null => {
    if (seen.has(current)) return null
    seen.add(current)
    for (const ref of program.references(current)) {
      if (ref.edge === "external") return ref.target.replace(/^x:/, "")
      if ((ref.edge === "call" || ref.edge === "value") && program.declaration(ref.target)?.kind === "function") {
        const hit = visit(ref.target)
        if (hit !== null) return hit
      }
    }
    return null
  }
  return visit(start)
}

/** T-OUT-15 (C10.12): why the initialiser of constant `constant` cannot be evaluated to a value in its `def` (`null`: it
 * can). JavaScript evaluates the initialiser once, at module load, in source order. So the initialiser is a value only
 * when everything it reaches over call and value edges is
 *
 *  - a function that cannot fail or hang the load: no `throws` (a throw fails the load of the module), no opaque
 *    external and no library call without a facade form (no value Lean can hold; a pure facade form such as `Math.floor`
 *    or `reduce` is judged by the reference run, as in the initialiser, T-OUT-19), no write into a parameter, not recursive and loop-free (a
 *    `partial_fixpoint` and a `Loop.run` are not reduced by Lean, which checks that the computation
 *    completes: the proof in the `def`);
 *  - declared BEFORE the constant, when it is a declaration of the same module: the callee is evaluated at the
 *    constant's place in the load, and a `const` function, or a constant, declared later is still in its temporal dead
 *    zone (a `ReferenceError`), while the translator orders callee-first and would give a value. A hoisted `function`
 *    declaration (`TsirFunction.hoisted`, `tsir/0.5`, T-OUT-16) is exempt: it exists from the start of the module.
 *    The exemption is the callee's alone: what a hoisted callee reaches is checked against the same place, so one that
 *    reaches a constant or an arrow `const` declared after the constant still refuses (that binding is uninitialised
 *    when the call runs at load). A document of `tsir/0.4` or older states no `hoisted`: such a callee stays refused.)
 *
 * Constants it reads are not followed: each is placed, and checked, on its own. The first blocker found, in reference
 * order, is named. */
function evaluationBlocker(constant: TsirConst, program: ProgramIndex): string | null {
  const id = constant.id as string
  if (containsStmtKind(constant.value, LOOP_KINDS)) return "its initialiser contains a while loop (Lean cannot compute it)"
  const local = (target: string): string => `\`${idName(target)}\``
  const home = program.declaration(id)?.module
  const scanned = new Set<string>()
  const recursive = new Set<string>()
  const seen = new Set<string>([id])
  const queue = [id]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const ref of program.references(current)) {
      if (ref.edge === "external") return `${current === id ? "its initialiser" : local(current)} calls an external library operation that has no model: \`${ref.target.replace(/^x:/, "")}\` (it has no value Lean can compute)`
      if (ref.edge !== "call" && ref.edge !== "value") continue
      const decl = program.declaration(ref.target)
      if (decl === undefined || decl.kind === "type") continue // a missing declaration is TSL-E507's
      const name = local(ref.target)
      // A `function` declaration is hoisted (T-OUT-16, TsirFunction.hoisted): it exists before its place in the module, so
      // being declared below the constant is no dead zone. An arrow or expression `const`, and a constant, declared
      // below still are (a ReferenceError), whoever of the hoisted functions reaches them: the rule is applied to every
      // reference of the transitive walk, against the constant's own place.
      const hoistedFunction = decl.kind === "function" && decl.node.hoisted === true
      if (decl.module === home && !hoistedFunction && decl.node.span.start > constant.span.start) return `it reaches ${name}, declared after it in the module (JavaScript evaluates the initialiser at its place in the load, when ${name} is not yet initialised: a ReferenceError)`
      if (decl.kind === "constant" || seen.has(ref.target)) continue
      seen.add(ref.target)
      const fn = decl.node
      // An opaque external is named before the throw it is also counted as (an unmodelled call's result, and whether it
      // throws, are unknown): the refusal says which call has no value Lean can compute (T-OUT-19).
      const external = program.reachesExternal(ref.target) ? firstExternal(ref.target, program) : null
      if (external !== null) return `it calls ${name}, which reaches an external library operation that has no model: \`${external}\` (it has no value Lean can compute)`
      if (program.throws(ref.target) || fn.throws !== null || fn.effects.throws) return `it calls ${name}, which may throw (JavaScript fails to load the module when an initialiser throws)`
      // A pure facade form is no blocker (T-OUT-19): the reference run and Lean judge it, as in the initialiser itself.
      const unmodelled = unmodelledLibraryCall(fn)
      if (unmodelled !== null) return `it calls ${name}, which uses the library call \`${unmodelled}\`, which has no facade form (it has no value Lean can compute)`
      if (fn.effects.async) return `it calls ${name}, which is asynchronous`
      if (program.reachesExternal(ref.target)) return `it calls ${name}, which reaches an external library operation that has no model`
      if (program.fixedError(ref.target)) return `it calls ${name}, whose error type is fixed to TslValue`
      if (fn.effects.mutatesParams.length > 0) return `it calls ${name}, which writes into its parameters`
      if (containsStmtKind(fn.body, LOOP_KINDS)) return `it calls ${name}, which contains a while loop (Lean cannot compute it)`
      if (!scanned.has(decl.module)) {
        scanned.add(decl.module)
        for (const group of program.emitOrder(decl.module)) if (group.recursive) for (const m of group.members) recursive.add(m)
      }
      if (recursive.has(ref.target)) return `it calls ${name}, which is recursive (a \`partial_fixpoint\`, not reduced by Lean)`
      queue.push(ref.target)
    }
  }
  return null
}

/** A module constant: `def NAME : T := <pure term>`. An initialiser that needs bindings (a call of a module function,
 * an operation that is a `JsResult`) is a value only when it is total and pure (T-OUT-15, {@link evaluationBlocker})
 * and its run stays inside the verified model (T-OUT-17, {@link checkConstant}): the `def` then evaluates the
 * `JsResult Empty` computation and extracts its value (`Option.get` of the run), and Lean checks, by evaluation, that
 * the computation completes normally (the run is `some`). The kernel evaluates it (`by decide +kernel`, which adds no axiom):
 * the elaborator (`rfl`) stops at its recursion limit, at a text of some 100 units (T-P6-222). Every other binding initialiser
 * is refused (`TSL-E502`), naming why. The reference run refuses, located at the constant, what that proof would reject
 * (`0.1 + 0.2`, `Math.floor(1.5)`, a product past 2^53 - 1, a text past `model-run.ts#TEXT_LIMIT`), which used to make the
 * whole module fail to elaborate; it never supplies the value, so a disagreement with Lean stays loud. */
export function emitConstant(constant: TsirModule["constants"][number], program: ProgramIndex, lean: LeanNames, flowContext: ProgramFlowContext): ConstantEmission {
  const names = lean.forDeclaration(constant.id as string)
  const source = names.source as TsirConst
  const value = source.value
  // A constant has no enclosing function to `return` from: its scope's result is `void` (what a lambda inheriting it
  // coerces to is nothing), exactly the "no result type" an unset field used to mean.
  // A constant that meets a function-typed record field is typed under `TslValue`, not an auto-bound `ε` (T-OUT-11).
  const fixed = program.fixedError(constant.id as string)
  const clockUse = clockUses(value, program.clockReaders)[0]
  if (clockUse !== undefined) refuse("TSL-E502", clockConstantProblem(clockUse))
  const scope = declarationScope(names, program, lean, flowContext)
  const emitted = emitExpr(value, scope)
  const name = lean.site(constant.id as string)
  // Every constant, pure term or not, is read in source order by JavaScript (T-OUT-18): judged here, before the bindings branch.
  const deadZone = deadZoneBlocker(source, program)
  if (deadZone !== null) refuse("TSL-E502", `reads a constant declared after it (temporal dead zone): ${deadZone}`)
  if (emitted.bindings.length === 0) return { lines: [`def ${name} : ${tyOf(constant.type, scope)} := ${print(emitted.doc)}`], invented: [...names.invented] }
  const refusal = (why: string): never => refuse("TSL-E502", `has a fallible initialiser (not a pure term): ${why}`)
  const blocker = evaluationBlocker(source, program)
  if (blocker !== null) refusal(blocker)
  if (fixed) refusal("its error type is fixed to TslValue (it meets a function-typed record field)")
  const type = tyOf(constant.type, scope)
  // The computation runs in `JsResult Empty`: a function that never throws is generic in `ε`, so the calls unify with it.
  // A name of `ε` in the type or the emission (a function-typed value) would be unbound there.
  if ([type, ...emitted.bindings, print(emitted.doc)].some((t) => t.includes("ε"))) refusal("its type or emission holds a function (a value of it is not a closed computation)")
  // The computation must complete inside the verified model (T-OUT-17): Lean checks it with the proof below, and a computation
  // that does not makes the whole module fail to elaborate, where every other uncoverable constant is a located refusal.
  const verdict = checkConstant(source, program)
  if (verdict.k === "fails") refuse("TSL-E502", `has an initialiser that leaves the verified model when the module loads: ${verdict.why}`)
  if (verdict.k === "undecided") refuse("TSL-E502", `has an initialiser the translator cannot check against the verified model, so it does not emit a value Lean would have to compute: ${verdict.why}`)
  const block = [...emitted.bindings, `pure ${print(paren(emitted.doc))}`].flatMap((b) => b.split("\n"))
  const deep = tooDeep(block)
  if (deep !== null) refuse("TSL-E502", `has an initialiser too deep for Lean to elaborate: ${deep}; split it into functions or constants`)
  const large = tooLarge(value)
  if (large !== null) refuse("TSL-E502", `has an initialiser with literals too large for Lean to compile: ${large}; give a part of them a constant of its own`)
  const inner = block.map((l) => `      ${l}`)
  const unproven: UnprovenRead | undefined = verdict.k !== "blocked" ? undefined : {
    reads: verdict.reads,
    refusal: { code: "TSL-E502", detail: `has an initialiser that reads \`${idName(verdict.reads.at(-1)!)}\`, which is not proven to have a value Lean computes: ${verdict.why}` },
  }
  return {
    ...(unproven === undefined ? {} : { unproven }),
    lines: [[
      `def ${name} : ${type} :=`,
      "  (_root_.Option.get",
      "    (((do",
      ...inner,
      `    ) : TsLean.JsResult _root_.Empty (${type})).run.bind _root_.Except.toOption)`,
      "    (by decide +kernel))",
    ].join("\n")],
    invented: [...names.invented],
  }
}
