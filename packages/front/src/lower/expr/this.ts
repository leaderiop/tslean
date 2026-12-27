import type { LocalId, TsirType } from "@ts-lean/tsir"
import { SyntaxKind, certain } from "../../tsapi.ts"
import type { Node } from "../../tsapi.ts"
import { refuseExpr } from "../context.ts"
import type { LowerContext } from "../context.ts"
import { ctxSpan } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"
import { sameNode } from "./syntax.ts"

/* `this` and the class whose member is being lowered. */

/** The `self` local of every method and get accessor of a record class (`lowerClass`): reserved, so no source binding
 * takes it. */
export const SELF_ID: LocalId = "l:self"

/** Whose `this` a class member's body reads (T-P6-09): an instance member's (a method or a get accessor, lowered as a
 * function over `self` of the record `selfType`), or a static method's, whose `this` is the class itself (not a value of
 * the model). `node` is the member: a `this` inside a nested `function` (its own `this`) is not the member's. */
export type ClassReceiver =
  | { readonly k: "instance"; readonly node: Node; readonly selfType: TsirType }
  | { readonly k: "static"; readonly node: Node; readonly className: string }

/** The receiver of the member being lowered, per context (kept off `LowerContext`, like `stmt.ts`'s label state). */
const classReceivers = new WeakMap<LowerContext, ClassReceiver>()

/** Lower `body` with `receiver` as the member whose `this` the lowering reads; the previous receiver is restored on exit. */
export function withClassReceiver<A>(ctx: LowerContext, receiver: ClassReceiver, body: () => A): A {
  const previous = classReceivers.get(ctx)
  classReceivers.set(ctx, receiver)
  try {
    return body()
  } finally {
    if (previous === undefined) classReceivers.delete(ctx)
    else classReceivers.set(ctx, previous)
  }
}

/** The nearest enclosing node that binds `this` for `node`: arrow functions do not (they read their enclosing `this`). */
function thisContainer(ctx: LowerContext, node: Node): Node | undefined {
  let current = certain(() => ctx.adapter.parentOf(node))
  while (current !== undefined) {
    switch (current.kind) {
      case SyntaxKind.FunctionDeclaration:
      case SyntaxKind.FunctionExpression:
      case SyntaxKind.MethodDeclaration:
      case SyntaxKind.GetAccessor:
      case SyntaxKind.SetAccessor:
      case SyntaxKind.Constructor:
      case SyntaxKind.ClassStaticBlockDeclaration:
      case SyntaxKind.PropertyDeclaration:
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ClassExpression:
      case SyntaxKind.SourceFile:
        return current
    }
    current = certain(() => ctx.adapter.parentOf(current!))
  }
  return undefined
}

/** `this` (T-P6-09): inside an instance member of a record class (a method or a get accessor, through any arrow function)
 * it is the member's `self`; anywhere else it is refused, located (TSL-E211): a static method's `this` is the class, and
 * a nested `function` or a function outside a class has its own. */
export function lowerThis(ctx: LowerContext, node: Node): Lowered {
  const receiver = classReceivers.get(ctx)
  const container = receiver === undefined ? undefined : thisContainer(ctx, node)
  if (receiver !== undefined && container !== undefined && sameNode(container, receiver.node)) {
    if (receiver.k === "instance") return { k: "var", ref: SELF_ID, type: receiver.selfType, span: ctxSpan(ctx, node) }
    return refuseExpr(ctx, "TSL-E211", node, `\`this\` in a static method of class ${receiver.className} is the class itself, which is not a value of the model`)
  }
  return refuseExpr(ctx, "TSL-E211", node, "`this` outside a method")
}
