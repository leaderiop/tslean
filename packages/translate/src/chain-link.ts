import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import type { Emission } from "./emission.ts"

/* The last link of an optional chain, as the emission and the evaluation of a `!` read it. */

/** The last link of an optional chain under a `!` (`o?.a[0]!`, T-P6-308), whose emission, or evaluation, is under way: the receiver it reads
 * from, and what that was found to be. A `!` has to tell a chain that was skipped from a member that is nil, and the chain's value does not. */
export interface ChainLink<Held> {
  readonly receiver: TsirExpr
  held?: Held
}

/** The receiver of a link, emitted: its value has a name. */
export interface LinkEmission {
  readonly emission: Emission
  readonly name: string
}

/** A link that is emitted now. The `!` writes the text of the receiver, so its operations are noted there (T-P6-429). */
export interface EmittedLink extends ChainLink<LinkEmission> {
  readonly atAssertion: <T>(emit: () => T) => T
}

/** Is `expr`, of the type `type`, a `!` that more of its chain follows (`o?.a[0]!.b`)? Its type then keeps the `undefined` of a chain that is
 * skipped; the type of any other `!` has no nil. */
export const assertsInChain = (expr: Extract<TsirExpr, { readonly k: "assumeCast" }>, type: TsirType): boolean =>
  type.k === "option" && String(expr.assumption).startsWith("a:nonNull.")

/** The link that `expr` is the last of, or `undefined` when it is none. */
export const linkOf = <Held>(expr: TsirExpr): ChainLink<Held> | undefined => {
  const receiver = linkReceiver(expr)
  return receiver && { receiver }
}

/** The value the last link of the chain `expr` reads from: with a nil there, the chain is skipped, and with any other value the link is
 * evaluated. `undefined` for an expression that is no link. */
function linkReceiver(expr: TsirExpr): TsirExpr | undefined {
  switch (expr.k) {
    case "field":
      return expr.obj
    case "index":
      return expr.arr
    case "libCall":
    case "extCall":
      return expr.receiver ?? undefined
    default:
      return undefined
  }
}
