// Callbacks and captures (T-P3-06, R-Capture in spec/components/007
// §9, ADR-EL-012). A function value created inside the analyzed function
// must not capture a local by reference for mutation: a closure that
// assigns to a captured local, or that is observed through another path
// while the function can still read the local, is refused with TSL-E302 —
// JS mutates the shared binding; a snapshot-passing model would print a
// stale value (the spec's counterexample: `let n = 0;
// items.forEach(() => { n += 1 })` prints 3 in JS, 0 behind snapshots).
//
// The scan is syntactic over TS7 SourceFile handles (parser-grade walking,
// the trust.ts pattern): for one lambda node and its captured names it
// finds every assignment target that names a capture — `=`, compound
// assignments, and `++`/`--` updates.

import { SyntaxKind } from "../tsapi.ts"
import type { SourceFile } from "../tsapi.ts"
import { within } from "../lower/syntax-shape.ts"

export interface CaptureMutation {
  readonly name: string
  readonly kind: "assign" | "compound" | "update"
}

type Node = {
  readonly kind: number
  readonly text?: string
  readonly pos: number
  readonly end: number
  readonly parent?: Node
  getSourceFile(): SourceFile
  forEachChild(cb: (child: Node) => void): void
  getStart(sf: unknown): number
}

/** Collect the captured locals a lambda body assigns to. */
export function scanCaptureMutations(
  lambda: Node,
  captured: ReadonlySet<string>,
): readonly CaptureMutation[] {
  const found: CaptureMutation[] = []
  const push = (name: string, kind: CaptureMutation["kind"]): void => {
    if (!captured.has(name)) return
    if (found.some((f) => f.name === name && f.kind === kind)) return
    found.push({ name, kind })
  }

  const targetName = (node: Node | undefined): string | undefined => {
    if (node === undefined) return undefined
    if (node.kind === SyntaxKind.Identifier) return node.text
    // `a.b = …` and `a[i] = …` mutate through the object, not the binding.
    return undefined
  }

  const walk = (node: Node): void => {
    switch (node.kind) {
      case SyntaxKind.BinaryExpression: {
        const view = node as unknown as {
          operatorToken?: { readonly kind: number }
          left?: Node
        }
        const op = view.operatorToken?.kind
        if (op === SyntaxKind.EqualsToken) {
          const name = targetName(view.left)
          if (name !== undefined) push(name, "assign")
        } else if (
          op === SyntaxKind.PlusEqualsToken ||
          op === SyntaxKind.MinusEqualsToken ||
          op === SyntaxKind.AsteriskEqualsToken ||
          op === SyntaxKind.SlashEqualsToken ||
          op === SyntaxKind.PercentEqualsToken
        ) {
          const name = targetName(view.left)
          if (name !== undefined) push(name, "compound")
        }
        break
      }
      case SyntaxKind.PostfixUnaryExpression:
      case SyntaxKind.PrefixUnaryExpression: {
        const view = node as unknown as { operator?: number; operand?: Node }
        if (
          view.operator === SyntaxKind.PlusPlusToken ||
          view.operator === SyntaxKind.MinusMinusToken
        ) {
          const name = targetName(view.operand)
          if (name !== undefined) push(name, "update")
        }
        break
      }
      default:
        break
    }
    node.forEachChild(walk)
  }
  walk(lambda)
  return found
}

/** The TSL-E302 refusal for one mutating capture. */
export function captureRefusal(name: string): string {
  return `closure mutates captured local "${name}" (TSL-E302): JS mutates the shared binding; the model would observe a snapshot. Return the accumulated value instead.`
}

// --- the read half (T-P0-34) --------------------------------------------------
//
// A closure reads a captured local when it RUNS; the model (a Lean `fun`)
// reads the value the local had when the closure was CREATED. The two agree
// exactly when the local is not assigned again while the closure can still be
// called. The write half above refuses a closure that assigns; this half
// refuses an ENCLOSING function that assigns after the closure exists:
//
//   let k = 1; const f = (x) => x + k; k = n; f(1)   // JS: 1 + n, model: 2
//
// "After" is decided on the source, conservatively (a refusal, never a guess):
//   1. inside  — the closure itself assigns the local;
//   2. after   — an assignment lies textually after the closure ends, in the
//                function that declares the local (nested closures included);
//   3. loop    — an assignment lies in a loop that also contains the closure,
//                and the local is declared OUTSIDE that loop (a closure of an
//                earlier iteration can observe the assignment of a later one).
//                A local declared inside the loop, or in a `for (let …)` head,
//                is a fresh binding per iteration and is not carried over. One order is not seen here: in
//                `for (let i = 0; i++ < 3; fs.push(() => i))` the condition stands before the incrementor
//                and writes the same copy after it. An assignment in a condition is refused (TSL-E215).
//   4. around  — the closure stands in the value that is assigned (`go = (m) => go(m - 1)`), however
//                deep: the local gets its new value after the closure is made (T-P6-778).
// An assignment textually BEFORE the closure, outside any such loop, is fine:
// the model captures exactly the value JS will read. A closure consumed in place
// (handed to a built-in that only calls it, or invoked at once) has finished
// running before any later statement, so only case 1 applies to it (`inPlace`).

/** What the checker knows about an identifier: the symbol id and the node of
 * the declaration that introduced it. */
export interface BindingRef {
  readonly id: number
  readonly declaration: Node | undefined
}

export interface LateCapture {
  readonly name: string
  readonly write: Node
  readonly reason: "inside" | "after" | "loop" | "around"
}

const FUNCTION_LIKE = new Set<number>([
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
  SyntaxKind.FunctionDeclaration,
  SyntaxKind.MethodDeclaration,
  SyntaxKind.Constructor,
  SyntaxKind.GetAccessor,
  SyntaxKind.SetAccessor,
])

const LOOPS = new Set<number>([
  SyntaxKind.ForStatement,
  SyntaxKind.ForInStatement,
  SyntaxKind.ForOfStatement,
  SyntaxKind.WhileStatement,
  SyntaxKind.DoStatement,
])

const unwrap = (node: Node | undefined): Node | undefined => {
  let current = node
  while (current !== undefined && current.kind === SyntaxKind.ParenthesizedExpression) {
    current = (current as unknown as { expression?: Node }).expression
  }
  return current
}

/** The identifiers an assignment target binds a new value to: the target itself,
 * or the leaves of an array/object destructuring assignment. */
function targetIdentifiers(target: Node | undefined, out: Node[]): void {
  const node = unwrap(target)
  if (node === undefined) return
  switch (node.kind) {
    case SyntaxKind.Identifier:
      out.push(node)
      return
    case SyntaxKind.ArrayLiteralExpression:
      for (const element of (node as unknown as { elements: readonly Node[] }).elements) targetIdentifiers(element, out)
      return
    case SyntaxKind.ObjectLiteralExpression:
      for (const property of (node as unknown as { properties: readonly Node[] }).properties) targetIdentifiers(property, out)
      return
    case SyntaxKind.ShorthandPropertyAssignment:
      out.push((node as unknown as { name: Node }).name)
      return
    case SyntaxKind.PropertyAssignment:
      targetIdentifiers((node as unknown as { initializer?: Node }).initializer, out)
      return
    case SyntaxKind.SpreadElement:
    case SyntaxKind.SpreadAssignment:
      targetIdentifiers((node as unknown as { expression?: Node }).expression, out)
      return
    case SyntaxKind.BinaryExpression: {
      // `[a = 1] = xs`: the default value does not bind; the left side does.
      const view = node as unknown as { operatorToken: { kind: number }; left: Node }
      if (view.operatorToken.kind === SyntaxKind.EqualsToken) targetIdentifiers(view.left, out)
      return
    }
    default:
      // `o.f = …`, `a[i] = …` write through the value, not the binding.
      return
  }
}

/** Every identifier in `root` (nested functions included) that receives a new
 * value: `=` and the compound/logical assignments, `++`/`--`, a destructuring
 * assignment, and the head of a `for … in/of` whose left side is an existing
 * binding. */
export function assignedIdentifiers(root: Node): readonly Node[] {
  const out: Node[] = []
  const walk = (node: Node): void => {
    switch (node.kind) {
      case SyntaxKind.BinaryExpression: {
        const view = node as unknown as { operatorToken: { kind: number }; left: Node }
        const op = view.operatorToken.kind
        if (op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment) targetIdentifiers(view.left, out)
        break
      }
      case SyntaxKind.PostfixUnaryExpression:
      case SyntaxKind.PrefixUnaryExpression: {
        const view = node as unknown as { operator: number; operand: Node }
        if (view.operator === SyntaxKind.PlusPlusToken || view.operator === SyntaxKind.MinusMinusToken) targetIdentifiers(view.operand, out)
        break
      }
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement: {
        const initializer = (node as unknown as { initializer: Node }).initializer
        if (initializer.kind !== SyntaxKind.VariableDeclarationList) targetIdentifiers(initializer, out)
        break
      }
      default:
        break
    }
    node.forEachChild(walk)
  }
  walk(root)
  return out
}

const writesMemo = new WeakMap<Node, ReadonlyMap<string, readonly Node[]>>()
/** The {@link assignedIdentifiers} of a function or a statement, by name: each closure, or each variable, in it asks for those of one name. */
export function writesByName(owner: Node): ReadonlyMap<string, readonly Node[]> {
  const known = writesMemo.get(owner)
  if (known !== undefined) return known
  const writes = new Map<string, Node[]>()
  for (const target of assignedIdentifiers(owner)) {
    const name = target.text ?? ""
    const named = writes.get(name)
    if (named === undefined) writes.set(name, [target])
    else named.push(target)
  }
  writesMemo.set(owner, writes)
  return writes
}

/** Whether `part` stands in the value that an assignment gives to `target`. */
function isAssignedWith(target: Node, part: Node): boolean {
  for (let up = target.parent; up !== undefined && !FUNCTION_LIKE.has(up.kind); up = up.parent) {
    if (up.kind !== SyntaxKind.BinaryExpression) continue
    const { operatorToken, left, right } = up as unknown as { readonly operatorToken: { readonly kind: number }; readonly left: Node; readonly right: Node }
    if (operatorToken.kind >= SyntaxKind.FirstAssignment && operatorToken.kind <= SyntaxKind.LastAssignment && within(target, left) && within(part, right)) return true
  }
  return false
}

/** The first assignment that a closure over `lambda` would observe differently
 * from the model, or `undefined`. `symbolOf` resolves an identifier to its
 * binding (a shorthand property value included); `inPlace` says the closure is
 * consumed before the next statement runs. */
export function lateCapturedWrite(
  lambda: Node,
  symbolOf: (node: Node) => BindingRef | undefined,
  inPlace: boolean,
  mayCapture: (name: string) => boolean = () => true,
): LateCapture | undefined {
  // The locals the closure reads: variables and parameters declared outside it.
  const captured = new Map<number, { readonly name: string; readonly declaration: Node }>()
  const collect = (node: Node): void => {
    if (node.kind === SyntaxKind.Identifier && mayCapture(node.text ?? "")) {
      const ref = symbolOf(node)
      const declaration = ref?.declaration
      if (
        ref !== undefined &&
        declaration !== undefined &&
        (declaration.kind === SyntaxKind.VariableDeclaration ||
          declaration.kind === SyntaxKind.Parameter ||
          declaration.kind === SyntaxKind.BindingElement) &&
        !within(declaration, lambda) &&
        !captured.has(ref.id)
      ) {
        captured.set(ref.id, { name: node.text ?? "", declaration })
      }
    }
    node.forEachChild(collect)
  }
  collect(lambda)
  if (captured.size === 0) return undefined

  // The loops that contain the closure, up to the function that declares it.
  const loopsAround: Node[] = []
  for (let up = lambda.parent; up !== undefined; up = up.parent) {
    if (LOOPS.has(up.kind)) loopsAround.push(up)
  }

  for (const [id, { name, declaration }] of captured) {
    // The function that owns the binding: writes in it, at any depth, can
    // reach the closure. A module-level binding has no such function.
    let owner = declaration.parent
    while (owner !== undefined && !FUNCTION_LIKE.has(owner.kind)) owner = owner.parent
    if (owner === undefined) continue
    // Of a closure consumed in place only its own writes matter. A binding is assigned by its name.
    for (const target of writesByName(inPlace ? lambda : owner).get(name) ?? []) {
      if (symbolOf(target)?.id !== id) continue
      if (within(target, lambda)) return { name, write: target, reason: "inside" }
      if (isAssignedWith(target, lambda)) return { name, write: target, reason: "around" }
      if (target.pos >= lambda.end) return { name, write: target, reason: "after" }
      for (const loop of loopsAround) {
        if (within(declaration, loop)) continue
        if (within(target, loop)) return { name, write: target, reason: "loop" }
      }
    }
  }
  return undefined
}
