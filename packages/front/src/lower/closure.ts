import type { Diagnostic, TsirExpr } from "@ts-lean/tsir"
import { lateCapturedWrite } from "../ownership/captures.ts"
import type { BindingRef } from "../ownership/captures.ts"
import { localSourceName } from "../tsir-scope.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import type { Node } from "../tsapi.ts"
import { refuseExpr } from "./context.ts"
import type { LowerContext } from "./context.ts"
import { ctxSpan } from "./expr/lowered.ts"

type Lambda = Extract<TsirExpr, { readonly k: "lambda" }>

/** How the source writes a function that is a value: what a refusal calls it, and whether it has run before the next statement starts. */
export interface ClosureForm {
  readonly what: "lambda" | "generator"
  readonly inPlace: boolean
}

/** When the assignment runs that a closure would see and the model would not. */
const LATER = {
  after: (what) => ` after the ${what} is created`,
  loop: (what) => ` in a loop that also creates the ${what}`,
  around: (what) => `, with a value that holds the ${what}`,
} as const satisfies Readonly<Record<string, (what: string) => string>>

/** The `lambda` of a function that is a value: the one place where the front end makes a closure (`tests/import-layers.test.ts` holds that).
 *
 * A closure reads a local around it when it runs, and the emitted `fun` holds the value of when it was made. So one that would see
 * another value, or that writes the local, is refused here (R-Capture, TSL-E302; T-P0-34, T-P6-742), before `rest` is asked for the
 * parts. `ctx` has the locals around the closure and no longer its own. */
export function closure(ctx: LowerContext, node: Node, { what, inPlace }: ClosureForm, rest: () => Omit<Lambda, "k" | "span"> | Diagnostic): Lambda | Diagnostic {
  const outerNames = new Set([...ctx.locals.values()].map(localSourceName))
  const late = lateCapturedWrite(
    node as never,
    (identifier) => bindingOf(ctx, identifier as Node),
    inPlace,
    // A cheap pre-filter only; the check itself is by symbol.
    (name) => outerNames.has(name),
  )
  if (late !== undefined) {
    const line = ctxSpan(ctx, late.write as Node).line
    return refuseExpr(
      ctx,
      "TSL-E302",
      node,
      late.reason === "inside"
        ? `the ${what} assigns the captured local "${late.name}" (line ${line}): JS mutates the shared binding, the model would mutate a copy inside the callback`
        : `the ${what} reads the captured local "${late.name}", which the enclosing function assigns again at line ${line}${LATER[late.reason](what)}: JS reads the binding when the ${what} runs, the model reads the value it had when the ${what} was created. Bind the value to a new const before creating the ${what}, or pass it as an argument`,
    )
  }
  const parts = rest()
  return "code" in parts ? parts : { k: "lambda", ...parts, span: ctxSpan(ctx, node) }
}

/** The checker binding an identifier names: the symbol id and the declaration
 * node (a shorthand property value resolves to the variable, not the property). */
export function bindingOf(ctx: LowerContext, identifier: Node): BindingRef | undefined {
  const parent = identifier.parent
  const shorthand = parent !== undefined && parent.kind === SyntaxKind.ShorthandPropertyAssignment && (parent as unknown as { name: Node }).name === identifier
  // No symbol means "not a binding" (a late write or a capture is not tracked): a
  // contained panic must not read as that.
  const symbol = certain(() => (shorthand ? ctx.adapter.shorthandValueSymbol(parent) : ctx.adapter.symbolAt(identifier)))
  if (symbol === undefined) return undefined
  return { id: ctx.adapter.symbolId(symbol), declaration: certain(() => ctx.adapter.primaryDeclaration(symbol)) as never }
}
