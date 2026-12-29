import { allFields, fieldValueType, isUnknownType, pushAll, recordsOf, typeKey } from "@ts-lean/tsir"
import type { Diagnostic, LocalId, Place, SourceSpan, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { constantBySpelling } from "@ts-lean/tsir/builtins"
import { certain, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { BindingKind, Node, SymbolRef, VariableDeclaration, VariableDeclarationList } from "../tsapi.ts"
import type { DiagnosticCode } from "../diagnostics.ts"
import { declarations, exactPropertyName, mapType } from "../types.ts"
import { spanOf } from "../span.ts"
import { bindCarrierName, bindElementName, bindLocal, bug, elementNameType, freshSynthesizedLocal, isCarrierType, localOf, refuseExpr, withLocalScope, type ElementOption, type LowerContext } from "./context.ts"
import { absentElementType, lowerExpr, lowerPatternElementRead, lowerPatternPropertyRead, patternReceiver, provenPresent, recordElementKey, refuseAddedElement, refuseAddedIterator, refuseImplicitToString, withOwnParameters, type Lowered } from "./expr.ts"
import { staticPropertyKey } from "./literal-text.ts"
import { assignedIdentifiers } from "../ownership/captures.ts"
import { recordWrittenValue } from "./receiver-mutation.ts"
import { forAwaitRefusal } from "../adapters/async.ts"

export type LoweredStatements = readonly TsirStmt[] | Diagnostic

function isDiagnostic(value: LoweredStatements | Lowered): value is Diagnostic {
  return "code" in value
}

function refuseStmt(ctx: LowerContext, code: DiagnosticCode, node: Node, detail: string): Diagnostic {
  return refuseExpr(ctx, code, node, detail)
}

function typeAt(ctx: LowerContext, node: Node): TsirType {
  const type = certain(() => ctx.adapter.typeAt(node))
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type, node, 0) as TsirType
}

function span(ctx: LowerContext, node: Node) {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

function firstChild(node: Node): Node {
  let hit: Node | undefined
  node.forEachChild((child) => {
    if (hit === undefined && child != null) hit = child
  })
  if (hit === undefined) throw new Error(`lower: statement has no children at kind ${node.kind}`)
  return hit
}

function childNodes(node: Node): Node[] {
  const children: Node[] = []
  node.forEachChild((child) => {
    if (child != null) children.push(child)
  })
  return children
}

function identifierText(node: Node): string | undefined {
  return (node as unknown as { text?: string }).text
}

// --- labels -----------------------------------------------------------------

interface LabelState {
  /** Labeled loop names, innermost LAST. */
  readonly loopLabels: string[]
  /** Per-enclosing-loop label (null = unlabeled), innermost LAST — the
   * discriminator for single-level `continue`. */
  readonly loopStack: (string | null)[]
  /** Depth of enclosing loops (labeled or not). */
  loopDepth: number
  /** Depth of enclosing `switch` statements: an unlabeled `break` leaves the
   * innermost loop or switch. */
  switchDepth: number
  /** The label a `LabeledStatement` hands to the loop it wraps. */
  pendingLabel: string | null
}

/** Per-context label state, kept off `LowerContext` (P0-06's file): the label
 * stack is statement-lowering-local and a WeakMap keeps contexts independent
 * across runs. */
const labelStates = new WeakMap<LowerContext, LabelState>()

function labelState(ctx: LowerContext): LabelState {
  let state = labelStates.get(ctx)
  if (state === undefined) {
    state = { loopLabels: [], loopStack: [], loopDepth: 0, switchDepth: 0, pendingLabel: null }
    labelStates.set(ctx, state)
  }
  return state
}

/** Forget the label state of `ctx`: a declaration whose lowering failed
 * midway (the module lowering contains the failure to it, `TSL-E241`) must not
 * leave a loop or switch open for the next declaration. */
export function resetLabelState(ctx: LowerContext): void {
  labelStates.delete(ctx)
}

/** Run the lowering of one loop's body with the loop entered: its label (or
 * `null`) pushed on the loop stack and the depth raised, both restored on exit
 * whatever the outcome (T-P0-52: `for` pushed and never popped, `while`,
 * `do…while` and `for…of` never pushed, and `lowerLabeled` popped for every
 * labelled loop, so the stack named the wrong loop). */
function inLoop<A>(ctx: LowerContext, label: string | null, body: () => A): A {
  const state = labelState(ctx)
  state.loopDepth += 1
  state.loopStack.push(label)
  try {
    return body()
  } finally {
    state.loopStack.pop()
    state.loopDepth -= 1
  }
}

// --- entry points -----------------------------------------------------------

/** Lower a sequence of statement nodes. The first refusal aborts the list:
 * like the expression lowering, one recorded diagnostic fails the whole
 * function body. */
export function lowerStmtList(ctx: LowerContext, statements: readonly Node[]): LoweredStatements {
  const out: TsirStmt[] = []
  for (const statement of statements) {
    const lowered = lowerStatement(ctx, statement)
    if (isDiagnostic(lowered)) return lowered
    pushAll(out, lowered)
  }
  return out
}

/** Lower a function-like body (a `Block`). T-P0-08's function lowering and
 * block-bodied lambdas consume this. */
export function lowerFunctionBody(ctx: LowerContext, body: Node): LoweredStatements {
  if (body.kind !== SyntaxKind.Block) return lowerReturnValue(ctx, body)
  return lowerBlock(ctx, body)
}

// --- statements -------------------------------------------------------------

/** Lower one statement. Some forms produce several TSIR statements (a
 * `const a = 1, b = 2` declaration lowers to two `let`s), hence the array. */
function lowerStatement(ctx: LowerContext, node: Node): LoweredStatements {
  switch (node.kind) {
    case SyntaxKind.Block:
      return lowerBlock(ctx, node)
    case SyntaxKind.EmptyStatement:
      return []
    case SyntaxKind.VariableStatement:
      return lowerVariableStatement(ctx, node)
    case SyntaxKind.ExpressionStatement:
      return lowerExpressionStatement(ctx, node)
    case SyntaxKind.IfStatement:
      return lowerIf(ctx, node)
    case SyntaxKind.SwitchStatement:
      return lowerSwitch(ctx, node)
    case SyntaxKind.ForOfStatement:
      return lowerForOf(ctx, node)
    case SyntaxKind.ForStatement:
      return lowerForLoop(ctx, node)
    case SyntaxKind.WhileStatement:
      return lowerWhile(ctx, node)
    case SyntaxKind.DoStatement:
      return lowerDoWhile(ctx, node)
    case SyntaxKind.BreakStatement:
      return lowerBreak(ctx, node)
    case SyntaxKind.ContinueStatement:
      return lowerContinue(ctx, node)
    case SyntaxKind.ReturnStatement: {
      const view = node as unknown as { expression?: Node }
      if (view.expression === undefined) return [ { k: "return", value: null } ]
      return lowerReturnValue(ctx, view.expression)
    }
    case SyntaxKind.ThrowStatement: {
      // Inside an Effect.gen body a JavaScript exception is a DEFECT (a
      // different channel from the typed failure, EL-COMP-011 §2), not lowered
      // in v0 (T-P5-02).
      if ((ctx.genDepth?.value ?? 0) > 0) {
        return refuseStmt(ctx, "TSL-E404", node, "`throw` inside an Effect.gen body raises a defect, not a typed failure")
      }
      const value = lowerExpr(ctx, firstChild(node))
      if ("code" in value) return value
      return [ { k: "throw", value } ]
    }
    case SyntaxKind.TryStatement:
      // A typed failure never reaches a JavaScript catch, and a `finally`
      // runs on generator finalization (T-P5-02, EL-COMP-011 §2).
      if ((ctx.genDepth?.value ?? 0) > 0) {
        return refuseStmt(ctx, "TSL-E404", node, "`try` inside an Effect.gen body (a typed failure is not caught by it, and `finally` runs on generator finalization)")
      }
      return lowerTry(ctx, node)
    case SyntaxKind.LabeledStatement:
      return lowerLabeled(ctx, node)
    case SyntaxKind.YieldExpression:
      if ((ctx.genDepth?.value ?? 0) === 0) {
        return refuseStmt(ctx, "TSL-E238", node, "yield outside a registered generator block — generator bodies are adapter-owned (P5)")
      }
      // Inside an owned generator body: fall through to the expression
      // lowering, which maps `yield*` to yieldStar and refuses bare yield
      // with TSL-E252.
      return [{ k: "expr", expr: lowerExpr(ctx, node) as TsirExpr }]
    case SyntaxKind.WithStatement:
      return refuseStmt(ctx, "TSL-E234", node, "`with` statements are outside the verified subset — read the properties through explicit field accesses")
    case SyntaxKind.ForInStatement:
      return refuseStmt(ctx, "TSL-E233", node, "for…in enumerates property names — collect the keys you store explicitly and iterate them with for…of")
    case SyntaxKind.FunctionDeclaration:
      return refuseStmt(ctx, "TSL-E232", node, "function declarations inside blocks hoist unpredictably — declare at module level (P0-08) or bind an arrow to a const")
    default:
      return refuseStmt(ctx, "TSL-E230", node, "this statement form is outside the verified subset")
  }
}

function statementsOf(block: Node): readonly Node[] {
  return (block as unknown as { statements: readonly Node[] }).statements
}

function lowerBlock(ctx: LowerContext, block: Node): LoweredStatements {
  return withLocalScope(ctx, () => lowerStmtList(ctx, statementsOf(block)))
}

/** Lower a branch or loop body: either a block (own scope) or a single
 * statement (the arm's scope is the enclosing one). */
function lowerBody(ctx: LowerContext, node: Node): LoweredStatements {
  if (node.kind === SyntaxKind.Block) return lowerBlock(ctx, node)
  return lowerStatement(ctx, node)
}

// --- declarations -----------------------------------------------------------

function lowerVariableStatement(ctx: LowerContext, node: Node): LoweredStatements {
  return lowerDeclarationList(ctx, declarationListOf(node), node)
}

/** A `let`/`const` declaration list: a variable statement's, or a `for`
 * initialiser's (then `node` is the list itself: every refusal is located at
 * a real node, never at a stand-in, T-P0-52). */
function lowerDeclarationList(ctx: LowerContext, list: Node, node: Node): LoweredStatements {
  const view = list as VariableDeclarationList
  const binding = bindingKind(list)
  const disposal = refuseDisposal(ctx, binding, node)
  if (disposal !== undefined) return disposal
  const isConst = binding === "const"
  const isLet = binding === "let"
  if (!isConst && !isLet) {
    return refuseStmt(ctx, "TSL-E231", node, "`var` hoists across blocks — use `let`, or `const` when never reassigned")
  }
  const mutable = isLet
  const out: TsirStmt[] = []
  for (const declaration of view.declarations) {
    const declView = declaration as VariableDeclaration
    if (isBindingPattern(declView.name)) {
      const destructured = lowerPatternDeclaration(ctx, declView, mutable)
      if (isDiagnostic(destructured)) return destructured
      pushAll(out, destructured)
      continue
    }
    if (declView.name.kind !== SyntaxKind.Identifier) bug(`a declaration name of SyntaxKind ${declView.name.kind}`)
    const type = typeAt(ctx, declView.name)
    let init = null
    let held: ElementOption | undefined
    if (declView.initializer !== undefined) {
      // An update that is the whole initializer runs before the binding
      // (T-P0-61): its statements come first, the binding reads its value.
      const hoisted = lowerUpdateValue(ctx, declView.initializer)
      if (hoisted !== undefined && "code" in hoisted) return hoisted
      if (hoisted !== undefined) pushAll(out, hoisted.stmts)
      const lowered = hoisted?.value ?? lowerExpr(ctx, declView.initializer)
      if ("code" in lowered) return lowered
      const unproven = declView.type === undefined ? undefined : unprovenClaim(ctx, declView.initializer, lowered, type)
      if (unproven !== undefined) return unproven
      init = lowered
      held = absentElementType(ctx, declView.initializer, lowered)
    }
    // Bound AFTER its initializer: a TSIR `let` scopes over the statements
    // that follow it, not over its own initializer, so a self-reference (a
    // recursive `const f = () => f()`) does not resolve and is refused
    // (TSL-E213) instead of naming a binding the emitted `let` does not have.
    const bound = bindName(ctx, declView.name, type, held, mutable, init)
    if ("code" in bound) return bound
    out.push(bound)
  }
  return out
}

/** The `let` that binds the name at `node`, which the checker types `type`, to `init`. A name whose value may be absent
 * where the checker types it as the element (`held`, T-P6-90) is declared at what it holds, `T | undefined`, as with
 * `noUncheckedIndexedAccess` on, and its uses are judged one by one (`expr.ts` `lowerIdentifier`). Refused `TSL-E246`
 * instead: a name that is assigned again, since the assignment changes what the checker and the tests of the program
 * (`expr.ts` `provenPresent`) say of it; and one declared at a type that is neither the element's nor that option
 * (`const x: T | undefined = xs[i]`). A name declared `unknown` holds the absent value as any other, and the checker reads
 * it as `unknown` whatever is assigned to it: it is declared at its own type (T-P6-217). */
function bindName(ctx: LowerContext, node: Node, type: TsirType, absent: ElementOption | undefined, mutable: boolean, init: TsirExpr | null): Extract<TsirStmt, { k: "let" }> | Diagnostic {
  const name = identifierText(node) ?? bug("a bound name without text")
  const id = bindLocal(ctx, node, name)
  const held = isUnknownType(type) ? undefined : absent
  if (held !== undefined) {
    const declared = typeKey(type)
    const why = assignedAgain(ctx, node, id)
      ? "assigned again"
      : declared !== typeKey(held.some) && declared !== typeKey(held)
        ? "declared at a type other than the element's"
        : undefined
    if (why !== undefined) return refuseStmt(ctx, "TSL-E246", node, `a name bound to an index read and ${why}, with \`noUncheckedIndexedAccess\` off: the read may be \`undefined\`, and the uses of the name are not decided from what it holds`)
    bindElementName(ctx, id, held)
  }
  const carried = held === undefined ? carriedType(node, type, mutable, init) : undefined
  if (carried !== undefined) bindCarrierName(ctx, id, carried)
  return { k: "let", id, name, type: held ?? carried ?? withOwnParameters(ctx, node, type), mutable, init }
}

/** The refusal of a declaration that states `type` for the value `init` of `node`, an `unknown` value or a list of them the checker
 * types `any` (`const s: string = v[0]` after `Array.isArray(v)`, T-P6-215): `any` is assignable to every type, so no test of
 * the program proved the claim. A list of `unknown` values is such a claim too, for a value that no test proved a list
 * (`const xs: unknown[] = v[0]`). `undefined` where the declaration states no more than `init` is (`unknown` for either, a list
 * of `unknown` values for a list), and for every value the checker types otherwise than `any`. */
function unprovenClaim(ctx: LowerContext, node: Node, init: TsirExpr, type: TsirType): Diagnostic | undefined {
  if (!isCarrierType(init.type)) return undefined
  if (isUnknownType(type) || (!isUnknownType(init.type) && isCarrierType(type))) return undefined
  const value = typeAt(ctx, node)
  if (!isAnyRefusal(value)) return undefined
  ctx.diagnostics.push(value)
  return value
}

/** Is `type` the mapper's refusal of a type that is or holds `any`? */
function isAnyRefusal(type: TsirType | Diagnostic): type is Diagnostic {
  return "code" in type && type.code === "TSL-E100"
}

/** What the name at `node`, which the checker types `type`, holds when its value `init` is lowered as an `unknown` value, or as a
 * list of them (T-P6-215): that value, where `type` is the checker's image of the narrowing, no type of the carrier. `undefined`
 * where the name is what its type says.
 * - The inferred `any` of an element of the `any[]` that `Array.isArray` leaves, and that `any[]` itself: a `let` may be assigned
 *   any other value of it, which the carrier holds too. A name declared `any` keeps its refusal.
 * - Any type the program proved of an `unknown` value (`{}` after a nil test, a union of kinds), inferred or stated: a `const`
 *   holds the value it was given. A `let` may be assigned another value of that type, which is no carrier. */
function carriedType(node: Node, type: TsirType, mutable: boolean, init: TsirExpr | null): TsirType | undefined {
  if (init === null || !isCarrierType(init.type)) return undefined
  if (isAnyRefusal(type)) return (node.parent as unknown as { readonly type?: Node }).type === undefined ? init.type : undefined
  return !mutable && isUnknownType(init.type) ? init.type : undefined
}

/** Does anything in the top-level statement around `name`, closures included, assign the local `id` declared there? */
function assignedAgain(ctx: LowerContext, name: Node, id: LocalId): boolean {
  let root = name
  while (root.parent !== undefined && root.parent.kind !== SyntaxKind.SourceFile) root = root.parent
  return assignedIdentifiers(root as never).some((target) => {
    const node = target as unknown as Node
    return localOf(ctx, node, node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? node.parent : undefined) === id
  })
}

// --- destructuring declarations (T-P6-19) -----------------------------------

/** Whether a declaration's or a parameter's name is an array or object binding pattern (T-P6-19, T-P6-45). */
export function isBindingPattern(node: Node): boolean {
  return node.kind === SyntaxKind.ArrayBindingPattern || node.kind === SyntaxKind.ObjectBindingPattern
}

/** The base of the synthesized temp that holds a destructured value (`l:pat'`, `context.ts` `freshSynthesizedLocal`). */
const PATTERN_TEMP_BASE = "pat"

interface BindingElementView {
  /** Absent for a hole (`[a, , c]`: the native AST spells it as a binding element without a name). */
  readonly name?: Node
  readonly propertyName?: Node
  readonly initializer?: Node
  readonly dotDotDotToken?: Node
}

function patternElements(pattern: Node): readonly Node[] {
  return (pattern as unknown as { elements: readonly Node[] }).elements
}

/** `const <pattern> = e` (or `let`): `e` is evaluated once, into an immutable synthesized temp, and each name of the
 * pattern, in source order, is bound to the read a hand-written declaration would write: `$t[i]` for the `i`-th
 * element of an array pattern (a hole advances `i`), `$t.key` for an object pattern's `key` or `key: name`. A nested
 * pattern reads its value into a temp of its own and destructures that. An element with a default value (`[a = e]`,
 * `{ k = e }`) is bound to the default's selection over its read (`defaultedRead`, T-P6-86). The forms whose meaning is
 * not these reads are refused before anything is lowered (`refusePatternForms`), and so is a value that is not an array or a tuple
 * (an array pattern runs the iterator protocol) or not a record (an object pattern). With an annotation
 * (`const <pattern>: T = e`) the temp is declared `T`, as `const x: T = e` declares `x`: `e` flows into `T` there, so that
 * flow is judged (R-Exact) and converted as any other, and the names are read at `T` (T-P6-137). */
function lowerPatternDeclaration(ctx: LowerContext, declaration: VariableDeclaration, mutable: boolean): LoweredStatements {
  const pattern = declaration.name
  const form = refusePatternForms(ctx, pattern)
  if (form !== undefined) return form
  if (declaration.initializer === undefined) bug("a destructuring declaration without an initializer")
  const out: TsirStmt[] = []
  // As for a name, an update that is the whole initializer runs first (T-P0-61).
  const hoisted = lowerUpdateValue(ctx, declaration.initializer)
  if (hoisted !== undefined && "code" in hoisted) return hoisted
  if (hoisted !== undefined) pushAll(out, hoisted.stmts)
  const init = hoisted?.value ?? lowerExpr(ctx, declaration.initializer)
  if (isDiagnostic(init)) return init
  // An annotated declaration's value has the annotation for contextual type, which is evidence.
  const annotation = (declaration as unknown as { readonly type?: Node }).type
  // A list of `unknown` values has that type, not the checker's `any[]` of it (T-P6-215).
  const untyped = annotation !== undefined
    ? unprovenClaim(ctx, declaration.initializer, init, typeAt(ctx, annotation))
    : isCarrierType(init.type) ? undefined : refusePatternTypedValue(ctx, pattern, declaration.initializer)
  if (untyped !== undefined) return untyped
  // An index read that may be absent where the checker does not say so (T-P6-90) is not a value of the annotation: it
  // keeps the type it holds, an option, which no pattern reads.
  const absent = absentElementType(ctx, declaration.initializer, init) !== undefined
  const bound = destructure(ctx, pattern, init, mutable, annotation === undefined || absent ? init.type : typeAt(ctx, annotation))
  if (isDiagnostic(bound)) return bound
  pushAll(out, bound)
  return out
}

/** The pattern forms a destructuring refuses, located at the first one in source order: a rest element (`[a, ...rest]`
 * copies the tail; `{ a, ...rest }` copies the other own properties, which R-Exact does not let the model enumerate), a
 * computed or numeric key (`{ [k]: v }`, `{ 0: v }`: not a declared field name) and, in a PARAMETER's pattern only, a
 * default value (`([a = 1]) => …`); a declaration's is lowered (T-P6-86). */
export function refusePatternForms(ctx: LowerContext, pattern: Node, site: "declaration" | "parameter" = "declaration"): Diagnostic | undefined {
  for (const element of patternElements(pattern)) {
    const view = element as unknown as BindingElementView
    if (view.name === undefined) continue
    if (view.dotDotDotToken !== undefined) {
      const detail = pattern.kind === SyntaxKind.ArrayBindingPattern
        ? `a rest element in a destructuring ${site} copies the remaining elements — read the elements you need, or \`slice\` the rest`
        : "a rest element in an object destructuring copies the other own properties, which the model cannot enumerate (R-Exact) — read the fields you need"
      return refuseStmt(ctx, "TSL-E230", element, detail)
    }
    if (view.propertyName !== undefined && view.propertyName.kind !== SyntaxKind.Identifier && view.propertyName.kind !== SyntaxKind.StringLiteral) {
      return refuseStmt(ctx, "TSL-E230", view.propertyName, `a computed or numeric key in a destructuring ${site} — read the field by name`)
    }
    if (view.initializer !== undefined && site === "parameter") {
      return refuseStmt(ctx, "TSL-E230", element, `a default value in a destructuring ${site} applies only when the read is \`undefined\` — read the element, then apply the default with \`??\``)
    }
    if (isBindingPattern(view.name)) {
      const inner = refusePatternForms(ctx, view.name, site)
      if (inner !== undefined) return inner
    }
  }
  return undefined
}

/** The refusal of a value destructured by a pattern whose own type the model does not have (T-P6-86). The
 * contextual type of such a value is the one the checker infers FROM the pattern, its defaults' types (`{ v = 5 }`
 * implies `{ v?: number }`), and a literal whose own type is refused is lowered at its contextual type (`expr.ts`
 * `contextualType`). A pattern says nothing about the value: `{ v = 5 } = { v: x }` with `x: number | null` would store
 * `null` in a field that has no `null`, and the default would be selected for it. So the value's own type is mapped, and
 * its refusal is the declaration's; an empty array literal holds no value to mistype. `undefined` when it maps. */
function refusePatternTypedValue(ctx: LowerContext, pattern: Node, value: Node): Diagnostic | undefined {
  let literal = value
  while (literal.kind === SyntaxKind.ParenthesizedExpression) literal = (literal as unknown as { readonly expression: Node }).expression
  if (literal.kind === SyntaxKind.ArrayLiteralExpression && patternElements(literal).length === 0) return undefined
  const own = typeAt(ctx, value)
  return "code" in own ? refusePatternReceiver(ctx, pattern, own) : undefined
}

/** Bind every name of `pattern` to its read of `value`, after holding `value` in a synthesized immutable temp of type
 * `type` (every read is its own node: a TSIR node stands at one flow position only). */
function destructure(ctx: LowerContext, pattern: Node, value: TsirExpr, mutable: boolean, type: TsirType = value.type): LoweredStatements {
  const receiver = refusePatternReceiver(ctx, pattern, type)
  if (receiver !== undefined) return receiver
  const id = freshSynthesizedLocal(ctx, PATTERN_TEMP_BASE)
  const out: TsirStmt[] = [ { k: "let", id, name: `${PATTERN_TEMP_BASE}'`, type, mutable: false, init: value } ]
  const names = bindPatternNames(ctx, pattern, { id, type, span: value.span }, mutable)
  if (isDiagnostic(names)) return names
  pushAll(out, names)
  return out
}

/** The refusal of `pattern` over a value of type `type`, `undefined` when the pattern reads it: a value whose type the
 * mapper refused (a deferred refusal, `expr.ts` `deferredType`) is refused with that refusal, as the declaration-level
 * guard refuses the hand-written `const t = e` (not as a non-array receiver); an array pattern needs an array or a
 * tuple, an object pattern a record. */
function refusePatternReceiver(ctx: LowerContext, pattern: Node, type: TsirType): Diagnostic | undefined {
  if ("code" in type) {
    const refusal = type as unknown as Diagnostic
    ctx.diagnostics.push(refusal)
    return refusal
  }
  const receiver = patternReceiver(ctx, type)
  const isArray = pattern.kind === SyntaxKind.ArrayBindingPattern
  if (isArray && receiver !== "array" && receiver !== "tuple") {
    return refuseStmt(ctx, "TSL-E230", pattern, "an array destructuring of a value that is not an array or a tuple runs its iterator (a string yields code points, not code units) — read the elements by index")
  }
  if (!isArray && receiver !== "record") {
    return refuseStmt(ctx, "TSL-E230", pattern, "an object destructuring of a value that is not a record reads properties the model does not declare — read the property with `.name`")
  }
  return undefined
}

/** One binding per name of `pattern`, in source order, each reading the value held by the local `held` (a temp, or a
 * destructuring parameter, T-P6-45): by index for an array pattern (a hole advances it), by key for an object pattern,
 * a nested pattern through a temp of its own. A default is lowered before its own name is bound and after the names
 * before it are, so it reads those and no later one (ECMA-262 §14.3.3: a later name is in its dead zone). */
function bindPatternNames(ctx: LowerContext, pattern: Node, held: { readonly id: LocalId; readonly type: TsirType; readonly span: SourceSpan }, mutable: boolean): LoweredStatements {
  const isArray = pattern.kind === SyntaxKind.ArrayBindingPattern
  const out: TsirStmt[] = []
  const read = (): TsirExpr => ({ k: "var", ref: held.id, type: held.type, span: held.span })
  let index = 0
  for (const element of patternElements(pattern)) {
    const view = element as unknown as BindingElementView
    if (view.name === undefined) {
      index++
      continue
    }
    const name = view.name
    const at = index++
    const added = isArray ? refuseAddedElement(ctx, name, pattern, [String(at)]) : undefined
    if (added !== undefined) return added
    const lowered = view.initializer !== undefined
      ? defaultedRead(ctx, { element, name, initializer: view.initializer }, read(), isArray ? at : patternKey(ctx, view.propertyName ?? name), out)
      : isArray
        ? lowerPatternElementRead(ctx, name, read(), at)
        : lowerPatternPropertyRead(ctx, name, read(), patternKey(ctx, view.propertyName ?? name))
    if (isDiagnostic(lowered)) return lowered
    if (isBindingPattern(name)) {
      const inner = destructure(ctx, name, lowered, mutable)
      if (isDiagnostic(inner)) return inner
      pushAll(out, inner)
      continue
    }
    const bound = bindName(ctx, name, typeAt(ctx, name), absentElementType(ctx, name, lowered), mutable, lowered)
    if ("code" in bound) return bound
    out.push(bound)
  }
  return out
}

/** The value of a pattern element with a default (`[a = e]`, `{ k = e }`, `{ k: n = e }`; T-P6-86), ECMA-262 §14.3.3.3
 * (KeyedBindingInitialization) and §8.6.3 (IteratorBindingInitialization): the element or property is read, and `e` is
 * evaluated, and taken, exactly when that read is `undefined`; `null` never selects it.
 *
 * The checker's type at the name is what is bound, `undefined` already removed, so it does not say whether the read may
 * be `undefined`; nor does its type of the read, with `noUncheckedIndexedAccess` off. The read is typed from the model
 * ({@link patternReadType}), the same with the flag on and off:
 * - it admits `undefined`: the default's selection ({@link selectDefault}). A read that admits `null` too is held in a
 *   temp first (pushed on `out`), as it is tested and then read;
 * - it is only ever `undefined`: the default;
 * - it never is (a tuple member, a required field): the read. The default is dead, but one the model refuses is still
 *   refused, so whether a program is accepted does not rest on that. */
function defaultedRead(ctx: LowerContext, at: { readonly element: Node; readonly name: Node; readonly initializer: Node }, receiver: TsirExpr, key: number | string, out: TsirStmt[]): Lowered {
  const type = patternReadType(ctx, receiver.type, key)
  if (type === undefined) {
    return refuseStmt(ctx, "TSL-E230", at.element, "a default value over a read the model cannot test for `undefined` (an `unknown` or `void` value, a `null` that is its whole type, or a property its type does not declare, or declares differently in the members of a union) — read the value, then test it")
  }
  const init = lowerExpr(ctx, at.initializer)
  if (isDiagnostic(init)) return init
  const untyped = isBindingPattern(at.name) ? refusePatternTypedValue(ctx, at.name, at.initializer) : undefined
  if (untyped !== undefined) return untyped
  const where = span(ctx, at.name)
  const read: TsirExpr = typeof key === "number"
    ? { k: "index", arr: receiver, index: { k: "lit", value: key, type: { k: "lit", value: key }, span: where }, type, span: where }
    : { k: "field", obj: receiver, name: key, optionalChain: false, type, span: where }
  if (type.k === "undef") return init
  if (type.k !== "option" || type.none === "null") return read
  const bound = typeAt(ctx, at.name)
  const selected = span(ctx, at.initializer)
  if (type.none === "undef") return selectDefault(read, type, init, bound, selected)
  const id = freshSynthesizedLocal(ctx, PATTERN_TEMP_BASE)
  out.push({ k: "let", id, name: `${PATTERN_TEMP_BASE}'`, type, mutable: false, init: read })
  return selectDefault({ k: "var", ref: id, type, span: where }, type, init, bound, selected)
}

/** The model's type of the read of `key` (a position of an array or a tuple, a property of a record or a union) of a
 * value of type `receiver`, every `undefined` JavaScript may read included: an array element past the end, an optional
 * field, a member absent from a tuple. A type that admits no `undefined` is returned as it is; `undefined` when the
 * model cannot tell: a value typed `unknown` or `void`, an element that is only `null` (no option carries
 * `null | undefined`), a property the record does not declare or whose type differs between the members of a union. The
 * mapper emits no alias declaration, so an array, a tuple and an option are spelled as such. */
function patternReadType(ctx: LowerContext, receiver: TsirType, key: number | string): TsirType | undefined {
  if (typeof key === "number" && receiver.k === "tuple") {
    const member: TsirType = receiver.elems[key] ?? { k: "undef" }
    return holdsUnknownValue(member) ? undefined : member
  }
  if (typeof key === "number" && receiver.k === "array") {
    const element = receiver.elem
    if (element.k === "null" || holdsUnknownValue(element)) return undefined
    if (element.k === "undef") return element
    if (element.k === "option") return element.none === "null" ? { ...element, none: "both" } : element
    return { k: "option", some: element, none: "undef" }
  }
  const fields = recordsOf(receiver, declarations(ctx.types)).map((record) => allFields(record).find((field) => field.name === key))
  const types = fields.map((field) => (field === undefined ? undefined : fieldValueType(field)))
  const [first] = types
  if (first === undefined || holdsUnknownValue(first) || types.some((type) => type === undefined || typeKey(type) !== typeKey(first))) return undefined
  return first
}

/** A value the type does not tell from `undefined`: an `unknown`, a `void` (a function returning anything is one returning
 * `void`), or the option of one (an optional `unknown` field). */
function holdsUnknownValue(type: TsirType): boolean {
  const value = type.k === "option" ? type.some : type
  return isUnknownType(value) || value.k === "void"
}

/** `value === undefined ? init : value`, of type `type`, the selection of a default (ECMA-262 §10.2.11, §14.3.3.3): a
 * parameter's (T-P6-31) and a pattern element's (T-P6-86). `where` is the span of `init` as written, `option` the type
 * of `value`. When its only absent value is `undefined`, `value ?? init` tests exactly that. When it admits `null` too (`none: "both"`, T-P6-56), `??` would
 * select `init` for `null` as well, so `undefined` alone is tested; `value` is then read twice (a local), the second time
 * narrowed to `T | null`, unless `type` itself keeps both nils (an `init` that may be `undefined`). */
export function selectDefault(value: TsirExpr, option: Extract<TsirType, { readonly k: "option" }>, init: TsirExpr, type: TsirType, where: SourceSpan): TsirExpr {
  if (option.none !== "both") return { k: "logic", op: "nullish", l: value, r: init, type, span: where }
  const at = value.span
  const narrowed: TsirType = type.k === "option" && type.none === "both" ? option : { k: "option", some: option.some, none: "null" }
  return {
    k: "cond",
    test: { k: "eq", strict: true, negate: false, l: value, r: { k: "libConst", model: constantBySpelling("undefined")!.id as never, type: { k: "undef" }, span: at }, type: { k: "bool" }, span: at },
    then: init,
    else: { ...value, type: narrowed },
    type,
    span: where,
  }
}

/** The head bindings of a destructuring parameter (T-P6-45): the names of `pattern`, each bound immutable to its read of
 * the parameter's value `held` exactly as `const <pattern> = held` binds them (T-P6-19), with `held` itself standing for
 * the temp (it is already a local evaluated once). The caller makes a name mutable when the body assigns it. */
export function bindPatternParameter(ctx: LowerContext, pattern: Node, held: { readonly id: LocalId; readonly type: TsirType; readonly span: SourceSpan }): LoweredStatements {
  const receiver = refusePatternReceiver(ctx, pattern, held.type)
  if (receiver !== undefined) return receiver
  return bindPatternNames(ctx, pattern, held, false)
}

/** The property an object pattern element reads: its key (`key: name`, a string-literal key by its exact value, never
 * the API's `text`, which drops a leading U+FEFF), or its name (`{ key }`). `refusePatternForms` admitted only these. */
function patternKey(ctx: LowerContext, key: Node): string {
  return staticPropertyKey(ctx.sf, key) ?? bug(`an object pattern key of SyntaxKind ${key.kind} has no static name`)
}

/** `using` and `await using` dispose their value (and `await` the disposal) when
 * the block ends; the model does not run that, so a body that declares one is
 * refused, never lowered as a `const` that skips the disposal (C09.7). Module
 * level refuses the same forms with TSL-E242. */
function refuseDisposal(ctx: LowerContext, binding: BindingKind, node: Node): Diagnostic | undefined {
  if (binding !== "using" && binding !== "awaitUsing") return undefined
  const keyword = binding === "using" ? "using" : "await using"
  return refuseStmt(ctx, "TSL-E245", node, `\`${keyword}\` disposes its value when the block ends, and the model does not run that — use a \`const\`, and call the disposal yourself`)
}

/** A VariableStatement's children start with an optional export/declare
 * modifier; the declaration list follows. */
function declarationListOf(node: Node): Node {
  let list: Node | undefined
  node.forEachChild((child) => {
    if (list === undefined && child.kind === SyntaxKind.VariableDeclarationList) list = child
  })
  if (list === undefined) throw new Error("lower: variable statement without a declaration list")
  return list
}

// --- expression statements and assignment -----------------------------------

function lowerExpressionStatement(ctx: LowerContext, node: Node): LoweredStatements {
  return lowerExpressionAsStatement(ctx, firstChild(node))
}

/** An expression whose value is discarded: an expression statement, or a
 * `for` initialiser or update. Assignments, compound assignments and `++`/`--`
 * lower to `assign` here (their value is not used, so prefix and postfix
 * agree); a comma list runs its operands in order. */
function lowerExpressionAsStatement(ctx: LowerContext, expression: Node): LoweredStatements {
  if (expression.kind === SyntaxKind.YieldExpression && (ctx.genDepth?.value ?? 0) === 0) {
    return refuseStmt(ctx, "TSL-E238", expression, "yield outside a registered generator block — generator bodies are adapter-owned (P5)")
  }
  if (expression.kind === SyntaxKind.ParenthesizedExpression) {
    return lowerExpressionAsStatement(ctx, (expression as unknown as { expression: Node }).expression)
  }
  if (expression.kind === SyntaxKind.BinaryExpression && (expression as unknown as { operatorToken: Node }).operatorToken.kind === SyntaxKind.CommaToken) {
    const view = expression as unknown as { left: Node; right: Node }
    const left = lowerExpressionAsStatement(ctx, view.left)
    if (isDiagnostic(left)) return left
    const right = lowerExpressionAsStatement(ctx, view.right)
    if (isDiagnostic(right)) return right
    return [...left, ...right]
  }
  const update = lowerUpdate(ctx, expression)
  if (update !== undefined) return update
  const target = assignmentTarget(ctx, expression)
  if (target !== undefined) return lowerAssignment(ctx, expression, target)
  const lowered = lowerExpr(ctx, expression)
  if ("code" in lowered) return lowered
  return [ { k: "expr", expr: lowered } ]
}

/** The place, read-back and operation of `x++`, `x--`, `++x`, `--x`, after
 * its refusals; `undefined` when `expression` is not an update. JavaScript
 * applies ToNumeric to the old value first; on a number that is the value
 * itself, so the update is exactly the addition (a fraction stays a fraction,
 * NaN stays NaN, ±Infinity stays itself). On anything else ToNumeric converts
 * (a bigint increments as a bigint, an object calls `valueOf`), which the model
 * does not have: refused. */
function stepOf(ctx: LowerContext, expression: Node): { place: Place; read: TsirExpr; op: "add" | "sub"; one: TsirExpr } | Diagnostic | undefined {
  if (expression.kind !== SyntaxKind.PostfixUnaryExpression && expression.kind !== SyntaxKind.PrefixUnaryExpression) return undefined
  const view = expression as unknown as { operator: number; operand: Node }
  if (view.operator !== SyntaxKind.PlusPlusToken && view.operator !== SyntaxKind.MinusMinusToken) return undefined
  const rooted = placeOf(ctx, view.operand)
  if (rooted === undefined) {
    return refuseStmt(ctx, "TSL-E215", expression, "`++`/`--` of something other than a local, or a field or element path rooted at one")
  }
  if (!isNumericType(rooted.read.type)) {
    return refuseStmt(ctx, "TSL-E215", expression, "`++`/`--` of a value that is not a `number`: JavaScript converts it with ToNumeric first (a bigint steps as a bigint), which the model does not have")
  }
  // Typed as the checker types the source literal `1`: `k++` lowers to what
  // `k += 1` lowers to.
  const one: TsirExpr = { k: "lit", value: 1, type: { k: "lit", value: 1 }, span: span(ctx, expression) }
  return { place: rooted.place, read: rooted.read, op: view.operator === SyntaxKind.PlusPlusToken ? "add" : "sub", one }
}

/** `x++`, `x--`, `++x`, `--x` whose value is discarded: `x = x + 1` /
 * `x = x - 1` over the checked `JsNum` arithmetic (T-P0-52; refusals:
 * `stepOf`). `undefined` when `expression` is not an update. */
function lowerUpdate(ctx: LowerContext, expression: Node): LoweredStatements | undefined {
  const step = stepOf(ctx, expression)
  if (step === undefined || "code" in step) return step
  return [ { k: "assign", target: step.place, value: { k: "num", op: step.op, args: [step.read, step.one], type: { k: "num" }, span: span(ctx, expression) } } ]
}

// --- updates at a value position (T-P0-61) -----------------------------------

/** A value-position update lowered for hoisting: the statements that perform
 * it, to run before the enclosing statement, and the expression that holds its
 * value (a read of an immutable synthesized temp). */
interface HoistedUpdate {
  readonly stmts: readonly TsirStmt[]
  readonly value: TsirExpr
}

/** The base of every synthesized temp's id (`l:upd'`, `context.ts`
 * `freshSynthesizedLocal`). */
const TEMP_BASE = "upd"

function skipParentheses(node: Node): Node {
  let inner = node
  while (inner.kind === SyntaxKind.ParenthesizedExpression) inner = (inner as unknown as { expression: Node }).expression
  return inner
}

/** A temp `let` holding `init`, and a maker of reads of it: every use is its
 * own node, since a TSIR node stands at one flow position only. */
function bindTemp(ctx: LowerContext, init: TsirExpr): { readonly binding: TsirStmt; readonly read: () => TsirExpr } {
  const id = freshSynthesizedLocal(ctx, TEMP_BASE)
  return {
    binding: { k: "let", id, name: `${TEMP_BASE}'`, type: init.type, mutable: false, init },
    read: () => ({ k: "var", ref: id, type: init.type, span: init.span }),
  }
}

/** Lower `expression` when it is (inside parentheses) an assignment, a compound
 * or logical assignment, or `++`/`--` at a position where hoisting it into
 * statements before the enclosing statement keeps JavaScript's evaluation
 * order exactly: the CALLER guarantees it is the whole initializer of a
 * declaration, the whole returned value (or expression body), or the whole
 * right-hand side of a plain assignment statement, so nothing of the enclosing
 * statement is evaluated before it (the binding, the return, and a target that
 * `lowerAssignment` checks). The value is held by a synthesized temp: the OLD
 * value for a postfix `++`/`--` (`let t = x; x = t + 1`), the NEW value for
 * every other form (`let t = x + 1; x = t`), so the place is read once and
 * never re-read after it is written. `undefined` when `expression` is not one
 * of these forms or its target is not a place `placeOf` admits (the
 * expression lowering then refuses it, TSL-E215). */
function lowerUpdateValue(ctx: LowerContext, expression: Node): HoistedUpdate | Diagnostic | undefined {
  const node = skipParentheses(expression)
  if (node.kind === SyntaxKind.PostfixUnaryExpression) {
    const step = stepOf(ctx, node)
    if (step === undefined || "code" in step) return step
    const old = bindTemp(ctx, { ...step.read, type: { k: "num" } })
    const next: TsirExpr = { k: "num", op: step.op, args: [old.read(), step.one], type: { k: "num" }, span: span(ctx, node) }
    return { stmts: [old.binding, { k: "assign", target: step.place, value: next }], value: old.read() }
  }
  let lowered: LoweredStatements | undefined
  if (node.kind === SyntaxKind.PrefixUnaryExpression) lowered = lowerUpdate(ctx, node)
  else {
    const target = assignmentTarget(ctx, node)
    if (target !== undefined) lowered = lowerAssignment(ctx, node, target)
  }
  if (lowered === undefined || isDiagnostic(lowered)) return lowered
  const last = lowered.at(-1)
  if (last?.k !== "assign") bug(`a hoisted update at SyntaxKind ${node.kind} did not end in an assignment`)
  // A chain's inner assignment already left its value in a temp (`a = b = e`:
  // `let t = e; b = t`), and `b = t` yields `t` itself.
  if (last.value.k === "var" && isSynthesized(last.value.ref)) return { stmts: lowered, value: { ...last.value } }
  const value = bindTemp(ctx, last.value)
  return { stmts: [...lowered.slice(0, -1), value.binding, { k: "assign", target: last.target, value: value.read() }], value: value.read() }
}

/** A local id the lowering synthesized: `'` is in no source binding's id. */
function isSynthesized(ref: string): boolean {
  return ref.includes("'")
}

/** `return e` (or an expression body `=> e`): an update that is the whole
 * value runs first, and the temp holding its value is returned (T-P0-61). */
function lowerReturnValue(ctx: LowerContext, expression: Node): LoweredStatements {
  const hoisted = lowerUpdateValue(ctx, expression)
  if (hoisted !== undefined && "code" in hoisted) return hoisted
  if (hoisted !== undefined) return [...hoisted.stmts, { k: "return", value: hoisted.value }]
  const value = lowerExpr(ctx, expression)
  if ("code" in value) return value
  return [ { k: "return", value } ]
}

/** The place a plain assignment `target = <update>` writes is evaluated by
 * JavaScript BEFORE its right-hand side; once the update is hoisted, the
 * target is evaluated after it. That is the same place only when the update
 * cannot change what the target names: the target has no element index (an
 * index expression can read what the update writes, `xs[i] = i++`), and the
 * update writes no strict prefix of the target's path (`x.n = (x = y)` sets
 * `n` on the OLD object in JavaScript). A diagnostic otherwise. */
function refuseReorderedTarget(ctx: LowerContext, node: Node, target: Place, hoisted: readonly TsirStmt[]): Diagnostic | undefined {
  const reason = "the target of this assignment is evaluated before its right-hand side, and hoisting the update on the right would change what the target names"
  if (hasIndex(target)) return refuseStmt(ctx, "TSL-E215", node, `${reason} (an element index is evaluated first) — write the update as its own statement before the assignment`)
  for (const stmt of hoisted) {
    if (stmt.k === "assign" && isStrictPrefix(stmt.target, target)) {
      return refuseStmt(ctx, "TSL-E215", node, `${reason} (the update replaces an object the target is reached through) — write the update as its own statement`)
    }
  }
  return undefined
}

function hasIndex(place: Place): boolean {
  return place.k === "index" || (place.k === "field" && hasIndex(place.base))
}

/** `prefix` names an object `place` is reached through (`x` of `x.n`, `x.a` of `x.a.n`). */
function isStrictPrefix(prefix: Place, place: Place): boolean {
  if (place.k === "local") return false
  return samePlace(prefix, place.base) || isStrictPrefix(prefix, place.base)
}

/** Structural identity of two index-free places (the target has no index, so a
 * place with one never equals a prefix of it). */
function samePlace(a: Place, b: Place): boolean {
  if (a.k === "local") return b.k === "local" && a.local === b.local
  if (a.k === "field") return b.k === "field" && a.name === b.name && samePlace(a.base, b.base)
  return false
}

interface AssignmentTarget {
  readonly place: Place
  /** The read-back of the assigned place — each level typed and spanned
   * from its own source node — for compound assignment's arithmetic. */
  readonly read: TsirExpr
  /** The `+=`/`-=`/`*=`/`/=`/`%=` or `&&=`/`||=`/`??=` token; null for a plain `=`. */
  readonly compoundToken: Node | null
  readonly valueNode: Node
}

/** Recognize the assignment shapes the IR can represent: a local, a field
 * path, or an index path — each rooted at a local in scope. Rooting at a
 * local keeps the ownership questions (is the base a parameter?) decidable
 * by P3 from the IR alone. Returns the Place plus its ready-built read-back
 * expression. */
function assignmentTarget(ctx: LowerContext, node: Node): AssignmentTarget | undefined {
  if (node.kind !== SyntaxKind.BinaryExpression) return undefined
  const view = node as unknown as { operatorToken: Node; left: Node; right: Node }
  const op = view.operatorToken.kind
  const isPlain = op === SyntaxKind.EqualsToken
  const isCompound = COMPOUND_OPS.has(op) || LOGICAL_OPS.has(op)
  if (!isPlain && !isCompound) return undefined
  const rooted = placeOf(ctx, view.left)
  if (rooted === undefined) return undefined
  return { place: rooted.place, read: rooted.read, compoundToken: isCompound ? view.operatorToken : null, valueNode: view.right }
}

/** The field `name` of the place `base`. What the field is written into is recorded with it: the place alone does not say which
 * variant of a union `base` is narrowed to (T-P6-296). */
function fieldPlace(base: { readonly place: Place; readonly read: TsirExpr }, name: string, type: TsirType, location: SourceSpan): { place: Place; read: TsirExpr } {
  const place: Place = { k: "field", base: base.place, name }
  recordWrittenValue(place, base.read)
  return { place, read: { k: "field", obj: base.read, name, optionalChain: false, type, span: location } }
}

function placeOf(ctx: LowerContext, node: Node): { place: Place; read: TsirExpr } | undefined {
  const type = typeAt(ctx, node)
  const location = span(ctx, node)
  switch (node.kind) {
    case SyntaxKind.Identifier: {
      const id = localOf(ctx, node)
      if (id === undefined) return undefined
      // A name bound to an index read is no place to write below where it may be absent (JavaScript throws): the
      // expression lowering refuses it (TSL-E246, T-P6-90).
      if (elementNameType(ctx, id) !== undefined && !provenPresent(ctx, node, id)) return undefined
      return { place: { k: "local", local: id }, read: { k: "var", ref: id, type, span: location } }
    }
    case SyntaxKind.PropertyAccessExpression: {
      const [objectNode, nameNode] = childNodes(node)
      if (objectNode === undefined || nameNode === undefined) return undefined
      const base = placeOf(ctx, objectNode)
      if (base === undefined) return undefined
      const name = identifierText(nameNode)
      if (name === undefined) return undefined
      return fieldPlace(base, name, type, location)
    }
    case SyntaxKind.ElementAccessExpression: {
      const [objectNode, indexNode] = childNodes(node)
      if (objectNode === undefined || indexNode === undefined) return undefined
      const base = placeOf(ctx, objectNode)
      if (base === undefined) return undefined
      // A record's element is its field (`o["q"] = v` is `o.q = v`), T-P2-50.
      const key = recordElementKey(ctx, node, base.read, indexNode)
      if (key !== undefined) {
        if (typeof key !== "string") return undefined
        return fieldPlace(base, key, type, location)
      }
      const index = lowerExpr(ctx, indexNode)
      if ("code" in index) return undefined
      return {
        place: { k: "index", base: base.place, index },
        read: { k: "index", arr: base.read, index, type, span: location },
      }
    }
    default:
      return undefined
  }
}

/** `node` is the assignment expression itself (never a stand-in: its span and
 * its left operand's type are read). */
function lowerAssignment(ctx: LowerContext, node: Node, target: AssignmentTarget): LoweredStatements {
  if (target.compoundToken === null) {
    // `a = <update>` (a chain `a = b = e` included): the update is the whole
    // right-hand side, hoisted before the write when the target cannot change
    // under it (T-P0-61). The right side of a compound or logical assignment is
    // evaluated AFTER the place is read, so it is never hoisted.
    const hoisted = lowerUpdateValue(ctx, target.valueNode)
    if (hoisted !== undefined && "code" in hoisted) return hoisted
    if (hoisted !== undefined) {
      const refusal = refuseReorderedTarget(ctx, node, target.place, hoisted.stmts)
      if (refusal !== undefined) return refusal
      return [...hoisted.stmts, { k: "assign", target: target.place, value: hoisted.value }]
    }
  }
  const loweredValue = lowerExpr(ctx, target.valueNode)
  if ("code" in loweredValue) return loweredValue
  if (target.compoundToken === null) {
    return [ { k: "assign", target: target.place, value: loweredValue } ]
  }
  // `x &&= e`, `x ||= e`, `x ??= e` (T-P0-61) are `x = x && e`, `x = x || e`,
  // `x = x ?? e`: the `logic` node evaluates `e` only when the left operand
  // does not decide the value (ECMA-262 §13.15.2), and on a place that keeps
  // its value the write of that value back is no change (a local, or a field
  // or element path rooted at one: no setter runs in the model). The model's
  // truthiness is exactly the one `x || e` has, so these admit what it admits,
  // provided the left operand carries the place's READ type ({@link logicalLeft}).
  const logical = LOGICAL_OPS.get(target.compoundToken.kind)
  if (logical !== undefined) {
    const left = logicalLeft(ctx, (node as unknown as { left: Node }).left, target.read)
    if ("code" in left) return left
    return [ { k: "assign", target: target.place, value: { k: "logic", op: logical, l: left, r: loweredValue, type: typeAt(ctx, node), span: span(ctx, node) } } ]
  }
  // Compound assignment desugars to a read-back of the place plus the
  // operation: `x += e` is `x = x + e`. String `+=` concatenates instead of
  // adding (the IR has no string add); numeric `+=`/`-=` share the checked
  // arithmetic desugar with the expression lowering.
  const lhsType = typeAt(ctx, (node as unknown as { left: Node }).left)
  if (isStringType(lhsType) && target.compoundToken.kind === SyntaxKind.PlusEqualsToken) {
    // `s += v` converts `v` with ToString, as `s + v` does (T-P0-51).
    const refusal = refuseImplicitToString(ctx, loweredValue, target.valueNode)
    if (refusal !== undefined) return refusal
    return [ { k: "assign", target: target.place, value: { k: "strConcat", parts: [target.read, loweredValue], type: lhsType, span: span(ctx, node) } } ]
  }
  // ToNumeric of a non-number (a bigint, an object with `valueOf`) is not in
  // the model: only `number` places take the numeric desugar (T-P0-52).
  if (!isNumericType(lhsType) || !isNumericType(loweredValue.type)) {
    return refuseStmt(ctx, "TSL-E215", node, "compound assignment on a value that is not a `number` (or `+=` on a string): JavaScript converts it with ToNumeric first, which the model does not have")
  }
  const op = COMPOUND_OPS.get(target.compoundToken.kind)
  if (op === undefined) throw new Error(`lower: compound assignment token ${target.compoundToken.kind} has no operation`)
  // The result is a `number` (the place's type), never the right operand's
  // literal type (`x += 1` typed its sum `1`).
  return [ { k: "assign", target: target.place, value: { k: "num", op, args: [target.read, loweredValue], type: { k: "num" }, span: span(ctx, node) } } ]
}

/** The left operand of a logical assignment `p op= e`: the read of the place
 * BEFORE any write, so it has the place's READ type. The checker types an
 * assignment target with its WRITE type, which for an optional property under
 * `exactOptionalPropertyTypes` omits `undefined` (`o.n ??= 7` with
 * `n?: number` types `o.n` as `number`); a field read typed so is unwrapped by
 * the emission, which fails the model on an absent field before `e` is reached
 * (T-P0-61 review F1). A field read of an optional property therefore takes the
 * property's declared (read) type, `number | undefined`, exactly as the plain
 * read in `o.n = o.n ?? 7` is typed; a required property's read-back is kept
 * (it reads and writes as the same type). `left` is the target node: a property
 * access, or an element access whose key names a record field (`o["n"]`,
 * `o[k]` with `const k = "n"`, `o[K]` for a computed `[K]` declaration); the
 * property is resolved by {@link logicalProperty}. The other place shapes
 * (review F2 audit): a local's read-back is kept, since the checker types the
 * target with the local's DECLARED type, which contains every narrowed read
 * type (an optional parameter's is its `option`); an element is refused, since
 * its read type under `noUncheckedIndexedAccess` admits `undefined` where its
 * write type does not, the same mismatch on an index. */
function logicalLeft(ctx: LowerContext, left: Node, read: TsirExpr): TsirExpr | Diagnostic {
  if (read.k === "index") {
    return refuseStmt(ctx, "TSL-E215", left, "a logical assignment to an element: JavaScript reads the element with its read type (`T | undefined` under `noUncheckedIndexedAccess`), while the checker types the target with its write type `T`, so the left operand's type is unknown")
  }
  if (read.k !== "field") return read
  const symbol = logicalProperty(ctx, left, read.name)
  if (symbol === null) {
    return refuseStmt(ctx, "TSL-E215", left, `a logical assignment to an element whose key ${JSON.stringify(read.name)} does not resolve to a property of the receiver's type: its left operand's read type is unknown`)
  }
  if (symbol === undefined || !ctx.adapter.symbolFacts(symbol).has("optional")) return read
  const declared = certain(() => ctx.adapter.typeOfSymbol(symbol))
  const mapped = declared === undefined ? undefined : mapType(ctx.types, declared, left, 0)
  if (mapped === undefined || "code" in mapped) {
    return refuseStmt(ctx, "TSL-E215", left, "a logical assignment to an optional property whose declared type has no model type: its left operand reads that type")
  }
  return { ...read, type: mapped as TsirType }
}

/** The property symbol a logical assignment's field target writes (T-P0-61
 * review F2). A property access names it (`o.n`: the checker's symbol of the
 * access). An element access is resolved on the receiver: the property of the
 * receiver's type whose exact name is the field's `name`, never the key node's
 * symbol, which for an identifier key (`o[k]`, `const k = "n"`) is the `const`,
 * not the property. The name is compared exactly, a computed declaration name
 * (`[K]`) through the type-map context. `null` when an element key names no
 * property of the receiver's type (the caller refuses: the read type is
 * unknown). */
function logicalProperty(ctx: LowerContext, left: Node, name: string): SymbolRef | null | undefined {
  if (left.kind !== SyntaxKind.ElementAccessExpression) return certain(() => ctx.adapter.symbolAt(left))
  const receiver = certain(() => ctx.adapter.typeAt((left as unknown as { expression: Node }).expression))
  const properties = receiver === undefined ? [] : certain(() => ctx.adapter.properties(receiver))
  return properties.find((property) => exactPropertyName(ctx.adapter, ctx.types, property) === name) ?? null
}

/** The operation of each admitted compound assignment (`x op= e` is
 * `x = x op e`; the right operand is evaluated after the read of `x`, as in
 * JavaScript, which reads the place before evaluating `e`). */
const COMPOUND_OPS: ReadonlyMap<number, "add" | "sub" | "mul" | "div" | "mod"> = new Map([
  [SyntaxKind.PlusEqualsToken, "add"],
  [SyntaxKind.MinusEqualsToken, "sub"],
  [SyntaxKind.AsteriskEqualsToken, "mul"],
  [SyntaxKind.SlashEqualsToken, "div"],
  [SyntaxKind.PercentEqualsToken, "mod"],
])

/** The `logic` operation of each logical assignment (`x op= e` is `x = x op e`). */
const LOGICAL_OPS: ReadonlyMap<number, "and" | "or" | "nullish"> = new Map([
  [SyntaxKind.AmpersandAmpersandEqualsToken, "and"],
  [SyntaxKind.BarBarEqualsToken, "or"],
  [SyntaxKind.QuestionQuestionEqualsToken, "nullish"],
])

/** A `number` or a number literal type (the type of `1`). */
function isNumericType(type: TsirType): boolean {
  return type.k === "num" || (type.k === "lit" && typeof type.value === "number")
}

function isStringType(type: TsirType): boolean {
  return type.k === "str"
}

// --- if ---------------------------------------------------------------------

function lowerIf(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { expression: Node; thenStatement: Node; elseStatement?: Node }
  const cond = lowerExpr(ctx, view.expression)
  if ("code" in cond) return cond
  const then = lowerBody(ctx, view.thenStatement)
  if (isDiagnostic(then)) return then
  const els = view.elseStatement === undefined ? [] : lowerBody(ctx, view.elseStatement)
  if (isDiagnostic(els)) return els
  return [ { k: "if", cond, then, else: els } ]
}

// --- switch -----------------------------------------------------------------

function lowerSwitch(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { expression: Node; caseBlock: { clauses: readonly Node[] } }
  const scrutinee = lowerExpr(ctx, view.expression)
  if ("code" in scrutinee) return scrutinee
  const state = labelState(ctx)
  state.switchDepth += 1
  try {
    return lowerSwitchCases(ctx, scrutinee, view.caseBlock.clauses)
  } finally {
    state.switchDepth -= 1
  }
}

type LabelValue = string | number | boolean | null

/** The clauses of a `switch`, read into the TSIR's cases (tested in order, the first that holds the value runs) and its one
 * `default` slot (read after every case).
 *
 * A clause whose body holds no statement runs the body of the next clause that has one, so it shares that clause's body:
 * the labels of a run of such clauses are one case. When `default` is among them, the body is the `default` slot, which a
 * value of those labels reaches because no case holds it (T-P6-324). A run at the end has no body to share: it does nothing.
 *
 * A body that can reach its end continues into the next one in JavaScript, which neither a case nor the slot can say: it
 * is refused at its clause (T-CHK-32 for a `default`), unless no clause below it has a body. */
function lowerSwitchCases(ctx: LowerContext, scrutinee: TsirExpr, clauses: readonly Node[]): LoweredStatements {
  const cases: { match: { k: "literal"; values: LabelValue[] }; body: readonly TsirStmt[]; fallsThrough: false }[] = []
  let defaults: readonly TsirStmt[] | null = null
  const labelsOfDefault = new Set<LabelValue>()
  let labels: LabelValue[] = []
  let withDefault = false
  const close = (body: readonly TsirStmt[]): void => {
    if (withDefault) {
      defaults = body
      for (const value of labels) labelsOfDefault.add(value)
    } else {
      // JavaScript takes the first clause with the label: a case below the default that repeats one of the default's
      // labels never runs for it, and without another label never runs.
      const values = labels.filter((value) => !labelsOfDefault.has(value))
      if (values.length > 0) cases.push({ match: { k: "literal", values }, body, fallsThrough: false })
    }
    labels = []
    withDefault = false
  }
  /** The last clause with a body, when that body can reach its end. */
  let falling: Node | undefined
  for (const clause of clauses) {
    if (clause.kind === SyntaxKind.DefaultClause) withDefault = true
    else {
      const label = caseLabel(ctx, (clause as unknown as { expression: Node }).expression)
      if ("refusal" in label) return refuseStmt(ctx, "TSL-E235", clause, label.refusal)
      labels.push(label.value)
    }
    // Each TSIR case body is its own scope (JavaScript shares one across the
    // case block; a binding read from another case is refused, TSL-E213).
    const body = withLocalScope(ctx, () => lowerStmtList(ctx, (clause as unknown as { statements: readonly Node[] }).statements))
    const refused = isDiagnostic(body)
    if (falling !== undefined && (refused || body.length > 0)) {
      return refuseStmt(ctx, "TSL-E235", falling, falling.kind === SyntaxKind.DefaultClause
        ? "this default falls through into the next case — end it with break, continue, return or throw, or move it last"
        : "this case falls through into the next clause — end it with break, continue, return or throw")
    }
    if (refused) return body
    if (body.length === 0) continue
    if (completesNormally(body)) falling = clause
    close(body)
  }
  if (labels.length > 0 || withDefault) close([])
  return [ { k: "switch", scrutinee, cases, default: defaults } ]
}

/** Can control reach the end of `stmts`? `false` only when it provably cannot: some statement of the list cannot complete
 * (a statement after it is dead). A `switch` clause that cannot complete cannot fall through (T-P0-52: a clause ending
 * in `continue`, `break L` or `throw` was refused `TSL-E235`; T-CHK-34: nor can a `try`, a nested `switch` or an
 * infinite loop that leaves on every path).
 *
 * SOUNDNESS: this answers `false` ("cannot complete") only when no path of the statement reaches its end, and `true`
 * for every shape it does not decide. A wrong `false` would lower a clause that falls through in JavaScript as one that
 * does not (the next clause's body silently not run), so every rule below is the ECMAScript completion of the statement,
 * read conservatively. */
export function completesNormally(stmts: readonly TsirStmt[]): boolean {
  return !stmts.some(cannotComplete)
}

/** Can control never reach the point just after `stmt`? Memoized per statement object: a loop asks its body about `break`s,
 * which asks every statement of the body whether it completes, which asks its own body again, so nested loops would
 * otherwise cost exponentially in their depth. */
const cannotCompleteMemo = new WeakMap<TsirStmt, boolean>()

function cannotComplete(stmt: TsirStmt): boolean {
  let answer = cannotCompleteMemo.get(stmt)
  if (answer === undefined) {
    answer = decideCannotComplete(stmt)
    cannotCompleteMemo.set(stmt, answer)
  }
  return answer
}

function decideCannotComplete(stmt: TsirStmt): boolean {
  switch (stmt.k) {
    case "break":
    case "continue":
    case "return":
    case "throw":
      return true
    case "if":
      // An absent `else` is the empty list, which completes.
      return !completesNormally(stmt.then) && !completesNormally(stmt.else)
    case "try": {
      // A `finally` that leaves overrides whatever the block and the handler did. Otherwise the statement leaves when the
      // block cannot complete and, when there is a handler, the handler cannot either (the block may throw before its jump
      // and enter the handler). The finalizer that completes re-raises the abrupt completion it interrupted.
      if (stmt.finalizer !== null && !completesNormally(stmt.finalizer)) return true
      if (completesNormally(stmt.body)) return false
      return stmt.handler === null || !completesNormally(stmt.handler)
    }
    case "switch": {
      // Without a `default` the scrutinee can match no clause, and the statement completes.
      if (stmt.default === null) return false
      // Every clause leaves, and no `break` of this switch is inside one: that `break` leaves the switch and continues after it.
      const clauses = [...stmt.cases.map((c) => c.body), stmt.default]
      return clauses.every((body) => !completesNormally(body) && !breaksOut(body, null, true))
    }
    case "loop": {
      // Only the literal `true` (or an absent `for` test) never ends the loop by its test, and only a `break` that targets
      // the loop ends it otherwise. `continue` re-enters it. A loop with any other test completes.
      const infinite = stmt.cond === null || (stmt.cond.k === "lit" && stmt.cond.value === true)
      return infinite && !breaksOut(stmt.body, stmt.label, true)
    }
    default:
      // `let`, `assign`, `expr`, `forOf` (the iterable can be empty), `genBlock` (adapter-owned): complete.
      return false
  }
}

/** Can a `break` reach a loop labelled `label` (a `break L`), or, when `unlabelled`, the innermost loop or switch around
 * `stmts` (a `break` that no inner loop or switch captures)? Labels name loops only (the lowering refuses any other
 * labelled statement, TSL-E236), so a `break` of another label never targets the statement asked about. A statement
 * after one that cannot complete is dead, and so is a `break` inside it. */
function breaksOut(stmts: readonly TsirStmt[], label: string | null, unlabelled: boolean): boolean {
  for (const stmt of stmts) {
    if (breaksOutOf(stmt, label, unlabelled)) return true
    if (cannotComplete(stmt)) return false
  }
  return false
}

function breaksOutOf(stmt: TsirStmt, label: string | null, unlabelled: boolean): boolean {
  switch (stmt.k) {
    case "break":
      return stmt.label === null ? unlabelled : stmt.label === label
    case "if":
      return breaksOut(stmt.then, label, unlabelled) || breaksOut(stmt.else, label, unlabelled)
    case "try":
      // A finalizer that cannot complete replaces the completion of the block and the handler: their `break`s never leave.
      if (stmt.finalizer !== null && !completesNormally(stmt.finalizer)) return breaksOut(stmt.finalizer, label, unlabelled)
      return breaksOut(stmt.body, label, unlabelled)
        || (stmt.handler !== null && breaksOut(stmt.handler, label, unlabelled))
        || (stmt.finalizer !== null && breaksOut(stmt.finalizer, label, unlabelled))
    case "genBlock":
      return breaksOut(stmt.body, label, unlabelled)
    case "switch":
      // An unlabelled `break` inside leaves the inner switch, not this statement.
      return stmt.cases.some((c) => breaksOut(c.body, label, false)) || (stmt.default !== null && breaksOut(stmt.default, label, false))
    case "forOf":
    case "loop":
      return breaksOut(stmt.body, label, false)
    default:
      return false
  }
}

/** What a `case` expression says: the value the IR compares the scrutinee with, or the reason it says none. */
type CaseLabel = { readonly value: LabelValue } | { readonly refusal: string }

/** Case expressions must be literal values; anything else is a shape the IR's literal-match cannot represent.
 *
 * `case -1:` lowers to a prefix minus over the literal `1`, and JavaScript compares it with `===` like any literal, so a
 * minus over an INTEGER literal folds into the negative label (T-CHK-33, C09.33) and `-0` into the label 0 (`-0 === 0`).
 * The model compares an integer label with `JsNum` `==` (an `int` equals only the same `int`; `nan`, `frac` and the
 * infinities equal no `int`), which is `===` for every integer label, negative or not. A minus over anything else (a
 * constant, another minus, a sum) is not a literal; `NaN` and the infinities are names, not literals; a finite
 * non-integer is refused by name. */
function caseLabel(ctx: LowerContext, node: Node): CaseLabel {
  const lowered = lowerExpr(ctx, node)
  if ("code" in lowered) return { refusal: NOT_A_LABEL }
  const negated = lowered.k === "num" && lowered.op === "neg" && lowered.args.length === 1
  const operand = negated ? lowered.args[0]! : lowered
  if (operand.k !== "lit") return { refusal: NOT_A_LABEL }
  const value = operand.value
  if (value === null || typeof value === "string" || typeof value === "boolean") return negated ? { refusal: NOT_A_LABEL } : { value }
  if (typeof value !== "number") return { refusal: NOT_A_LABEL }
  // A fractional label would compare `frac` (the model's value-erased finite
  // non-integer) with `frac` structurally: `x === 0.5` would hold for every
  // fractional `x` (JsNum.strictEq fails `nonIntegral` there instead).
  if (!Number.isInteger(value)) {
    return { refusal: "a fractional number label cannot be compared exactly by the model (finite non-integers are value-erased) — compare with an integer or restructure the switch" }
  }
  return { value: negated && value !== 0 ? -value : value }
}

const NOT_A_LABEL =
  "a switch case label must be a string, boolean, null or integer literal (an integer may be written with a leading `-` or `+`) — this one is a name or a computed value (`NaN`, `Infinity`, `undefined`, a constant, a cast, `~1`, `- -1`, `-(1 + 1)`); use an `if`/`else if` chain"

// --- loops ------------------------------------------------------------------

function lowerForOf(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { initializer: Node; expression: Node; statement: Node }
  const label = takePendingLabel(ctx)
  // `for await` awaits each element on its own schedule (the async adapter, T-P5-05: TSL-E406).
  const awaited = forAwaitRefusal(ctx, node)
  if (awaited !== undefined) return awaited
  // TODO(T-P3-02): JS `for…of` iterates the array LIVE; the Lean `for` sees a
  // snapshot. When the body mutates the iterable, P3's ownership facts decide
  // refuse-vs-snapshot — the refusal diagnostic hooks in at this site.
  const declarations = view.initializer.kind === SyntaxKind.VariableDeclarationList ? (view.initializer as VariableDeclarationList).declarations : undefined
  if (declarations === undefined || declarations.length !== 1) {
    return refuseStmt(ctx, "TSL-E230", node, "for…of needs exactly one `const <name>` or `let <name>` binding")
  }
  // The head's binding kind is decoded like a declaration list's (C09.8):
  // `using` is disposed at the end of each iteration (TSL-E245), `var` is not
  // scoped to the loop, so it is refused as `var` whether or not it is read
  // after the loop. A `let` head is a per-iteration mutable local: the
  // translator copies the binder into a `let mut`, and a body that assigns it
  // agrees with Node on the Lean oracle (tests/differential/for-of-head.differential.test.ts).
  const headKind = bindingKind(view.initializer)
  const disposal = refuseDisposal(ctx, headKind, node)
  if (disposal !== undefined) return disposal
  if (headKind === "var") {
    return refuseStmt(ctx, "TSL-E231", node, "`var` hoists across blocks — use `let`, or `const` when never reassigned")
  }
  const nameNode = (declarations[0] as unknown as { name: Node }).name
  if (nameNode.kind !== SyntaxKind.Identifier) {
    return refuseStmt(ctx, "TSL-E230", node, "destructuring for…of bindings are outside the verified subset — bind the element, then pick fields")
  }
  // The iterable is evaluated outside the binding's scope; the binding
  // scopes over the body only.
  const iterable = lowerExpr(ctx, view.expression)
  if ("code" in iterable) return iterable
  const added = refuseAddedIterator(ctx, view.expression)
  if (added !== undefined) return added
  const { binding, body } = inLoop(ctx, label, () =>
    withLocalScope(ctx, () => {
      const binding = bindLocal(ctx, nameNode, (nameNode as unknown as { text: string }).text)
      // An item of a list of `unknown` values, whose checker type may be `any` (T-P0-79).
      if (iterable.type.k === "array" && isUnknownType(iterable.type.elem)) bindCarrierName(ctx, binding, iterable.type.elem)
      return { binding, body: lowerBody(ctx, view.statement) }
    }),
  )
  if (isDiagnostic(body)) return body
  return [ { k: "forOf", binding, iterable, body, label } ]
}

function lowerForLoop(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { initializer?: Node; condition?: Node; incrementor?: Node; statement: Node }
  const label = takePendingLabel(ctx)
  // The head's bindings scope over the condition, the update and the body.
  return inLoop(ctx, label, () => withLocalScope(ctx, (): LoweredStatements => {
    const init: TsirStmt[] = []
    let before: readonly TsirStmt[] = []
    if (view.initializer !== undefined) {
      const loweredInit = view.initializer.kind === SyntaxKind.VariableDeclarationList
        ? lowerDeclarationList(ctx, view.initializer, view.initializer)
        : lowerExpressionAsStatement(ctx, view.initializer)
      if (isDiagnostic(loweredInit)) return loweredInit
      const split = splitHoistedInit(ctx, view.initializer, loweredInit)
      if ("code" in split) return split
      before = split.before
      for (const statement of split.init) init.push(statement)
    }
    let cond: TsirExpr | null = null
    if (view.condition !== undefined) {
      const loweredCond = lowerExpr(ctx, view.condition)
      if ("code" in loweredCond) return loweredCond
      cond = loweredCond
    }
    const update: TsirStmt[] = []
    if (view.incrementor !== undefined) {
      const loweredUpdate = lowerExpressionAsStatement(ctx, view.incrementor)
      if (isDiagnostic(loweredUpdate)) return loweredUpdate
      for (const statement of loweredUpdate) update.push(statement)
    }
    const body = lowerBody(ctx, view.statement)
    if (isDiagnostic(body)) return body
    return [ ...before, { k: "loop", kind: "for", init, cond, update, body, label } ]
  }))
}

/** A `for` initialiser that hoisted an update (T-P0-61) holds the update's
 * temps and assignments, among the declarator `let`s of a declaration list. The
 * translator runs a loop `init`'s assignments before its `let`s (an initialiser
 * is either declarations or expressions in JavaScript), so a temp would be read
 * before it is bound. The initialiser runs once, before the first test: the
 * statements up to the last hoisted assignment run unchanged just before the
 * loop, and the `let`s after it stay in `init`, scoped by the loop. That moves
 * no source binding out of the loop only when every binding before that
 * assignment is a temp: an update in the FIRST declarator (`for (let i = k++,
 * j = 0; …)`), or in an expression initialiser. A source binding before it
 * (`for (let j = 0, i = k++; …)`) would leave the loop's scope (and its
 * per-iteration copies), so that form is refused. An initialiser that hoisted
 * nothing is unchanged. */
function splitHoistedInit(ctx: LowerContext, initializer: Node, lowered: readonly TsirStmt[]): { readonly before: readonly TsirStmt[]; readonly init: readonly TsirStmt[] } | Diagnostic {
  if (!lowered.some((stmt) => stmt.k === "let" && isSynthesized(String(stmt.id)))) return { before: [], init: lowered }
  const last = lowered.findLastIndex((stmt) => stmt.k !== "let")
  const before = lowered.slice(0, last + 1)
  if (before.some((stmt) => stmt.k === "let" && !isSynthesized(String(stmt.id)))) {
    return refuseStmt(ctx, "TSL-E215", initializer, "an update in a later declarator of a `for` initialiser: only one in the first declarator is hoisted before the loop — write the update before the loop")
  }
  return { before, init: lowered.slice(last + 1) }
}

function lowerWhile(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { expression: Node; statement: Node }
  const label = takePendingLabel(ctx)
  const cond = lowerExpr(ctx, view.expression)
  if ("code" in cond) return cond
  const body = inLoop(ctx, label, () => lowerBody(ctx, view.statement))
  if (isDiagnostic(body)) return body
  return [ { k: "loop", kind: "while", init: [], cond, update: [], body, label } ]
}

function lowerDoWhile(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { statement: Node; expression: Node }
  const label = takePendingLabel(ctx)
  // The test is inside the loop (a `continue` goes to it), but a jump cannot
  // occur in an expression, so only the body is lowered with the loop entered.
  const body = inLoop(ctx, label, () => lowerBody(ctx, view.statement))
  if (isDiagnostic(body)) return body
  const cond = lowerExpr(ctx, view.expression)
  if ("code" in cond) return cond
  return [ { k: "loop", kind: "doWhile", init: [], cond, update: [], body, label } ]
}

// --- labels, break, continue ------------------------------------------------

function lowerLabeled(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { label: Node; statement: Node }
  const name = (view.label as unknown as { text: string }).text
  const inner = view.statement
  const isLoop =
    inner.kind === SyntaxKind.ForStatement ||
    inner.kind === SyntaxKind.ForOfStatement ||
    inner.kind === SyntaxKind.WhileStatement ||
    inner.kind === SyntaxKind.DoStatement
  if (!isLoop) {
    return refuseStmt(ctx, "TSL-E236", node, `label ${name} marks a non-loop statement — extract the block or restructure the control flow`)
  }
  const state = labelState(ctx)
  state.pendingLabel = name
  state.loopLabels.push(name)
  try {
    return lowerStatement(ctx, inner)
  } finally {
    state.loopLabels.pop()
    state.pendingLabel = null
  }
}

function takePendingLabel(ctx: LowerContext): string | null {
  const state = labelState(ctx)
  const label = state.pendingLabel
  state.pendingLabel = null
  return label
}

function lowerBreak(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { label?: Node }
  const state = labelState(ctx)
  if (view.label === undefined) {
    if (state.loopDepth === 0 && state.switchDepth === 0) return refuseStmt(ctx, "TSL-E230", node, "`break` outside a loop or switch")
    return [ { k: "break", label: null } ]
  }
  const name = (view.label as unknown as { text: string }).text
  if (!state.loopLabels.includes(name)) {
    return refuseStmt(ctx, "TSL-E236", node, `break ${name} has no such labeled loop in scope`)
  }
  return [ { k: "break", label: name } ]
}

function lowerContinue(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { label?: Node }
  const state = labelState(ctx)
  if (view.label === undefined) {
    if (state.loopDepth === 0) return refuseStmt(ctx, "TSL-E230", node, "`continue` outside a loop")
    return [ { k: "continue", label: null } ]
  }
  const name = (view.label as unknown as { text: string }).text
  // Any enclosing labelled loop: the translator carries a `continue` of an
  // outer loop out of the inner ones (`TsLean.Loop.run` outcomes, ADR-EL-010
  // as amended, T-P2-32), so `TSL-E237` is no longer produced (T-P0-52).
  if (!state.loopStack.includes(name)) {
    return refuseStmt(ctx, "TSL-E236", node, `continue ${name} has no such labeled loop in scope`)
  }
  return [ { k: "continue", label: name } ]
}

// --- try --------------------------------------------------------------------

function lowerTry(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { tryBlock: Node; catchClause?: Node; finallyBlock?: Node }
  const body = lowerBlock(ctx, view.tryBlock)
  if (isDiagnostic(body)) return body
  let catchBinding: LocalId | null = null
  let handler: readonly TsirStmt[] | null = null
  const clause: Node | undefined = view.catchClause
  if (clause !== undefined) {
    const clauseView = clause as unknown as { variableDeclaration?: { name: Node }; block: Node }
    const pattern = clauseView.variableDeclaration?.name
    if (pattern !== undefined && pattern.kind !== SyntaxKind.Identifier) {
      // A binding pattern binds the names inside it, not one local named by
      // its text (T-P2-50).
      return refuseStmt(ctx, "TSL-E230", pattern, "a destructuring catch binding binds several names — catch the value, then read its fields")
    }
    // The catch binding scopes over the handler only.
    const scoped = withLocalScope(ctx, () => {
      const declaration = clauseView.variableDeclaration
      const bound = declaration === undefined ? null : bindLocal(ctx, declaration.name, (declaration.name as unknown as { text: string }).text)
      return { bound, lowered: lowerBlock(ctx, clauseView.block) }
    })
    catchBinding = scoped.bound
    if (isDiagnostic(scoped.lowered)) return scoped.lowered
    handler = scoped.lowered
  }
  let finalizer: readonly TsirStmt[] | null = null
  if (view.finallyBlock !== undefined) {
    const loweredFinalizer = lowerBlock(ctx, view.finallyBlock)
    if (isDiagnostic(loweredFinalizer)) return loweredFinalizer
    finalizer = loweredFinalizer
  }
  return [ { k: "try", body, catchBinding, handler, finalizer } ]
}
