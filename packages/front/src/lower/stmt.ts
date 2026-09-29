import type { Diagnostic, LocalId, Place, TsirExpr, TsirStmt, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import type { DiagnosticCode } from "../diagnostics.ts"
import { mapType, type CheckerType } from "../types.ts"
import { spanOf } from "../span.ts"
import { bindLocal, localOf, refuseExpr, withLocalScope, type LowerContext } from "./context.ts"
import { desugarCompoundAssignment, lowerExpr, type Lowered } from "./expr.ts"

export type LoweredStatements = readonly TsirStmt[] | Diagnostic

function isDiagnostic(value: LoweredStatements | Lowered): value is Diagnostic {
  return "code" in value
}

function refuseStmt(ctx: LowerContext, code: DiagnosticCode, node: Node, detail: string): Diagnostic {
  return refuseExpr(ctx, code, node, detail)
}

function typeAt(ctx: LowerContext, node: Node): TsirType {
  const type = ctx.checker.getTypeAtLocation([node])[0]
  if (type === undefined) throw new Error(`lower: no checker type at SyntaxKind ${node.kind}`)
  return mapType(ctx.types, type as CheckerType, node, 0) as TsirType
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
    state = { loopLabels: [], loopStack: [], loopDepth: 0, pendingLabel: null }
    labelStates.set(ctx, state)
  }
  return state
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
    out.push(...lowered)
  }
  return out
}

/** Lower a function-like body (a `Block`). T-P0-08's function lowering and
 * block-bodied lambdas consume this. */
export function lowerFunctionBody(ctx: LowerContext, body: Node): LoweredStatements {
  if (body.kind !== SyntaxKind.Block) {
    const value = lowerExpr(ctx, body)
    if ("code" in value) return value
    return [ { k: "return", value } ]
  }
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
      const value = lowerExpr(ctx, view.expression)
      if ("code" in value) return value
      return [ { k: "return", value } ]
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
  const list = declarationListOf(node)
  const view = list as unknown as { declarations: readonly Node[]; flags: number }
  // Declaration-list NodeFlags: 2 = const, 1 = let, 0 = var.
  const isConst = (view.flags & 2) !== 0
  const isLet = (view.flags & 1) !== 0
  if (!isConst && !isLet) {
    return refuseStmt(ctx, "TSL-E231", node, "`var` hoists across blocks — use `let`, or `const` when never reassigned")
  }
  const mutable = isLet
  const out: TsirStmt[] = []
  for (const declaration of view.declarations) {
    const declView = declaration as unknown as { name: Node; initializer?: Node }
    if (declView.name.kind !== SyntaxKind.Identifier) {
      return refuseStmt(ctx, "TSL-E230", node, "destructuring declarations bind several names — declare each binding separately")
    }
    const name = (declView.name as unknown as { text: string }).text
    const type = typeAt(ctx, declView.name)
    let init = null
    if (declView.initializer !== undefined) {
      const lowered = lowerExpr(ctx, declView.initializer)
      if ("code" in lowered) return lowered
      init = lowered
    }
    // Bound AFTER its initializer: a TSIR `let` scopes over the statements
    // that follow it, not over its own initializer, so a self-reference (a
    // recursive `const f = () => f()`) does not resolve and is refused
    // (TSL-E213) instead of naming a binding the emitted `let` does not have.
    const id = bindLocal(ctx, declView.name, name)
    out.push({ k: "let", id, name, type, mutable, init })
  }
  return out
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
  const expression = firstChild(node)
  if (expression.kind === SyntaxKind.YieldExpression && (ctx.genDepth?.value ?? 0) === 0) {
    return refuseStmt(ctx, "TSL-E238", node, "yield outside a registered generator block — generator bodies are adapter-owned (P5)")
  }
  const target = assignmentTarget(ctx, expression)
  if (target !== undefined) return lowerAssignment(ctx, node, target)
  const lowered = lowerExpr(ctx, expression)
  if ("code" in lowered) return lowered
  return [ { k: "expr", expr: lowered } ]
}

interface AssignmentTarget {
  readonly place: Place
  /** The read-back of the assigned place — each level typed and spanned
   * from its own source node — for compound assignment's arithmetic. */
  readonly read: TsirExpr
  /** The `+=`/`-=` token; null for a plain `=`. */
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
  const isCompound = op === SyntaxKind.PlusEqualsToken || op === SyntaxKind.MinusEqualsToken
  if (!isPlain && !isCompound) return undefined
  const rooted = placeOf(ctx, view.left)
  if (rooted === undefined) return undefined
  return { place: rooted.place, read: rooted.read, compoundToken: isCompound ? view.operatorToken : null, valueNode: view.right }
}

function placeOf(ctx: LowerContext, node: Node): { place: Place; read: TsirExpr } | undefined {
  const type = typeAt(ctx, node)
  const location = span(ctx, node)
  switch (node.kind) {
    case SyntaxKind.Identifier: {
      const id = localOf(ctx, node)
      if (id === undefined) return undefined
      return { place: { k: "local", local: id }, read: { k: "var", ref: id, type, span: location } }
    }
    case SyntaxKind.PropertyAccessExpression: {
      const [objectNode, nameNode] = childNodes(node)
      if (objectNode === undefined || nameNode === undefined) return undefined
      const base = placeOf(ctx, objectNode)
      if (base === undefined) return undefined
      const name = identifierText(nameNode)
      if (name === undefined) return undefined
      return {
        place: { k: "field", base: base.place, name },
        read: { k: "field", obj: base.read, name, optionalChain: false, type, span: location },
      }
    }
    case SyntaxKind.ElementAccessExpression: {
      const [objectNode, indexNode] = childNodes(node)
      if (objectNode === undefined || indexNode === undefined) return undefined
      const base = placeOf(ctx, objectNode)
      if (base === undefined) return undefined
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

function lowerAssignment(ctx: LowerContext, node: Node, target: AssignmentTarget): LoweredStatements {
  const loweredValue = lowerExpr(ctx, target.valueNode)
  if ("code" in loweredValue) return loweredValue
  if (target.compoundToken === null) {
    return [ { k: "assign", target: target.place, value: loweredValue } ]
  }
  // Compound assignment desugars to a read-back of the place plus the
  // operation: `x += e` is `x = x + e`. String `+=` concatenates instead of
  // adding (the IR has no string add); numeric `+=`/`-=` share the checked
  // arithmetic desugar with the expression lowering.
  const lhsType = typeAt(ctx, firstChild(node))
  if (isStringType(lhsType)) {
    return [ { k: "assign", target: target.place, value: { k: "strConcat", parts: [target.read, loweredValue], type: lhsType, span: span(ctx, node) } } ]
  }
  const desugared = desugarCompoundAssignment(target.compoundToken.kind, loweredValue)
  return [ { k: "assign", target: target.place, value: { k: "num", op: desugared.op, args: [target.read, desugared.value], type: loweredValue.type, span: span(ctx, node) } } ]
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
  const cases: { match: { k: "literal"; values: (string | number | boolean | null)[] }; body: readonly TsirStmt[]; fallsThrough: false }[] = []
  let defaults: readonly TsirStmt[] | null = null
  let pending: (string | number | boolean | null)[] = []
  for (const clause of view.caseBlock.clauses) {
    if (clause.kind === SyntaxKind.DefaultClause) {
      if (pending.length > 0) {
        return refuseStmt(ctx, "TSL-E235", clause, "this case falls through into default — every non-empty case ends with break/return")
      }
      const lowered = withLocalScope(ctx, () => lowerStmtList(ctx, (clause as unknown as { statements: readonly Node[] }).statements))
      if (isDiagnostic(lowered)) return lowered
      defaults = lowered
      continue
    }
    const caseView = clause as unknown as { expression: Node; statements: readonly Node[] }
    const literal = literalValue(ctx, caseView.expression)
    if (literal === undefined) {
      return refuseStmt(ctx, "TSL-E235", clause, "switch cases must be string/number/boolean literals — the IR matches literal values only")
    }
    // A fractional label would compare `frac` (the model's value-erased finite
    // non-integer) with `frac` structurally: `x === 0.5` would hold for every
    // fractional `x` (JsNum.strictEq fails `nonIntegral` there instead).
    if (typeof literal === "number" && !Number.isInteger(literal)) {
      return refuseStmt(ctx, "TSL-E235", clause, "a fractional number label cannot be compared exactly by the model (finite non-integers are value-erased) — compare with an integer or restructure the switch")
    }
    pending.push(literal)
    if (caseView.statements.length === 0) continue // empty-case grouping
    // Each TSIR case body is its own scope (JavaScript shares one across the
    // case block; a binding read from another case is refused, TSL-E213).
    const lowered = withLocalScope(ctx, () => lowerStmtList(ctx, caseView.statements))
    if (isDiagnostic(lowered)) return lowered
    const terminal = lowered[lowered.length - 1]
    if (terminal === undefined || (terminal.k !== "break" && terminal.k !== "return")) {
      return refuseStmt(ctx, "TSL-E235", clause, "this case falls through — end every non-empty case with break/return")
    }
    cases.push({ match: { k: "literal", values: pending }, body: lowered, fallsThrough: false })
    pending = []
  }
  if (pending.length > 0) {
    return refuseStmt(ctx, "TSL-E235", node, "the last case falls out of the switch — give it a body with break/return (empty-case grouping is the only allowed fall-through)")
  }
  return [ { k: "switch", scrutinee, cases, default: defaults } ]
}

/** Case expressions must be literal values; anything else is a shape the
 * IR's literal-match cannot represent. */
function literalValue(ctx: LowerContext, node: Node): string | number | boolean | null | undefined {
  const lowered = lowerExpr(ctx, node)
  if ("code" in lowered) return undefined
  if (lowered.k !== "lit") return undefined
  const value = lowered.value
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value
  return undefined
}

// --- loops ------------------------------------------------------------------

function lowerForOf(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { initializer: Node; expression: Node; statement: Node }
  const label = takePendingLabel(ctx)
  // TODO(T-P3-02): JS `for…of` iterates the array LIVE; the Lean `for` sees a
  // snapshot. When the body mutates the iterable, P3's ownership facts decide
  // refuse-vs-snapshot — the refusal diagnostic hooks in at this site.
  const declarations = (view.initializer as unknown as { declarations?: readonly Node[] } | undefined)?.declarations
  if (declarations === undefined || declarations.length !== 1) {
    return refuseStmt(ctx, "TSL-E230", node, "for…of needs exactly one `const <name>` binding")
  }
  const nameNode = (declarations[0] as unknown as { name: Node }).name
  if (nameNode.kind !== SyntaxKind.Identifier) {
    return refuseStmt(ctx, "TSL-E230", node, "destructuring for…of bindings are outside the verified subset — bind the element, then pick fields")
  }
  // The iterable is evaluated outside the binding's scope; the binding
  // scopes over the body only.
  const iterable = lowerExpr(ctx, view.expression)
  if ("code" in iterable) return iterable
  const state = labelState(ctx)
  state.loopDepth += 1
  const scoped = withLocalScope(ctx, () => {
    const binding = bindLocal(ctx, nameNode, (nameNode as unknown as { text: string }).text)
    return { binding, body: lowerBody(ctx, view.statement) }
  })
  state.loopDepth -= 1
  const { binding, body } = scoped
  if (isDiagnostic(body)) return body
  return [ { k: "forOf", binding, iterable, body, label } ]
}

function lowerForLoop(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { initializer?: Node; condition?: Node; incrementor?: Node; statement: Node }
  const label = takePendingLabel(ctx)
  const state = labelState(ctx)
  state.loopDepth += 1
  state.loopStack.push(label)
  // The head's bindings scope over the condition, the update and the body.
  const lowered = withLocalScope(ctx, (): LoweredStatements => {
    const init: TsirStmt[] = []
    if (view.initializer !== undefined) {
      const loweredInit = view.initializer.kind === SyntaxKind.VariableDeclarationList
        ? lowerVariableStatement(ctx, syntheticVariableStatement(view.initializer))
        : lowerExpressionStatement(ctx, syntheticExpressionStatement(view.initializer))
      if (isDiagnostic(loweredInit)) return loweredInit
      for (const statement of loweredInit) init.push(statement)
    }
    let cond: TsirExpr | null = null
    if (view.condition !== undefined) {
      const loweredCond = lowerExpr(ctx, view.condition)
      if ("code" in loweredCond) return loweredCond
      cond = loweredCond
    }
    const update: TsirStmt[] = []
    if (view.incrementor !== undefined) {
      const loweredUpdate = lowerExpressionStatement(ctx, syntheticExpressionStatement(view.incrementor))
      if (isDiagnostic(loweredUpdate)) return loweredUpdate
      for (const statement of loweredUpdate) update.push(statement)
    }
    const body = lowerBody(ctx, view.statement)
    if (isDiagnostic(body)) return body
    return [ { k: "loop", kind: "for", init, cond, update, body, label } ]
  })
  state.loopDepth -= 1
  return lowered
}

function lowerWhile(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { expression: Node; statement: Node }
  const label = takePendingLabel(ctx)
  const cond = lowerExpr(ctx, view.expression)
  if ("code" in cond) return cond
  const state = labelState(ctx)
  state.loopDepth += 1
  const body = lowerBody(ctx, view.statement)
  state.loopDepth -= 1
  if (isDiagnostic(body)) return body
  return [ { k: "loop", kind: "while", init: [], cond, update: [], body, label } ]
}

function lowerDoWhile(ctx: LowerContext, node: Node): LoweredStatements {
  const view = node as unknown as { statement: Node; expression: Node }
  const label = takePendingLabel(ctx)
  const state = labelState(ctx)
  state.loopDepth += 1
  const body = lowerBody(ctx, view.statement)
  if (isDiagnostic(body)) {
    state.loopDepth -= 1
    return body
  }
  const cond = lowerExpr(ctx, view.expression)
  state.loopDepth -= 1
  if ("code" in cond) return cond
  return [ { k: "loop", kind: "doWhile", init: [], cond, update: [], body, label } ]
}

/** The `for` initializer is a bare VariableDeclarationList (no statement
 * parent) and the incrementor a bare expression; these holders route both
 * through the ordinary statement lowering without duplicating its rules. */
function syntheticVariableStatement(list: Node): Node {
  return {
    kind: SyntaxKind.VariableStatement,
    forEachChild: (cb: (c: Node | undefined) => void) => {
      cb(list)
    },
    getText: () => list.getText(),
  } as unknown as Node
}

function syntheticExpressionStatement(expression: Node): Node {
  return {
    kind: SyntaxKind.ExpressionStatement,
    forEachChild: (cb: (c: Node | undefined) => void) => {
      cb(expression)
    },
    getText: () => expression.getText(),
  } as unknown as Node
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
  const lowered = lowerStatement(ctx, inner)
  state.loopLabels.pop()
  state.loopStack.pop()
  if (isDiagnostic(lowered)) return lowered
  return lowered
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
    if (state.loopDepth === 0) return refuseStmt(ctx, "TSL-E230", node, "`break` outside a loop")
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
  // v0: `continue` may only target the INNERMOST labeled loop — a continue
  // that unwinds past an intermediate loop boundary is exactly the multi-level
  // control flow the translator's loop shape cannot express yet.
  const innermost = state.loopStack[state.loopStack.length - 1]
  if (innermost === undefined || innermost !== name) {
    return refuseStmt(ctx, "TSL-E237", node, `continue ${name} skips past an intermediate loop — v0 keeps continue single-level`)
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
