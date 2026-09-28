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

export interface CaptureMutation {
  readonly name: string
  readonly kind: "assign" | "compound" | "update"
}

type Node = {
  readonly kind: number
  readonly text?: string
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
