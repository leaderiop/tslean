/** `Brand.nominal<T>()` of effect (EL-COMP-011 §4.2, T-P6-827): the function that gives its argument back. */
import { typeKey } from "@ts-lean/tsir"
import type { Diagnostic, LocalId, TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node } from "../tsapi.ts"
import { refuseExpr, spanIn } from "../lower/context.ts"
import type { LowerContext } from "../lower/context.ts"
import { refuseType, typeAt } from "../lower/expr/lowered.ts"
import { skipParentheses } from "./async.ts"
import { n } from "./effect-syntax.ts"
import { effectNameAt } from "./effect-types.ts"
import type { EffectName } from "./effect-types.ts"

/** Is `node` a `Brand.nominal<T>()`? An argument of it, which TypeScript refuses, would run and is not read. */
export function isNominalBrand(adapter: CheckerAdapter, node: Node): boolean {
  if (node.kind !== SyntaxKind.CallExpression || (n(node)["arguments"] as readonly Node[]).length > 0) return false
  const name = effectNameAt(adapter, skipParentheses(n(node)["expression"] as Node))
  return name?.module === "brand" && name.name === "nominal"
}

interface NominalBrand {
  readonly given: TsirFunction["params"][number]
  readonly result: TsirType
  readonly body: () => readonly TsirStmt[]
}

/** The function that `initializer`, the value of the constant `name` of a module, is; `undefined` when it is no `Brand.nominal`. */
export function nominalBrand(ctx: LowerContext, initializer: Node, name: Node): NominalBrand | Diagnostic | undefined {
  const node = skipParentheses(initializer)
  if (!isNominalBrand(ctx.adapter, node)) return undefined
  const declared = typeAt(ctx, name)
  if (!("type" in declared)) return refuseType(ctx, declared)
  const [type, ...more] = declared.type.k === "fn" ? declared.type.params : []
  // A brand and its base are one type here, so the value needs no conversion: a constant annotated with any other function type does.
  if (declared.type.k !== "fn" || type === undefined || more.length > 0 || typeKey(type) !== typeKey(declared.type.result)) {
    return refuseExpr(ctx, "TSL-E401", name, "a constant that holds a `Brand.nominal<T>()` is read where its type is a function from the base of the brand to the brand")
  }
  const id: LocalId = "l:unbranded"
  const span = spanIn(ctx, node)
  return { given: { id, name: "unbranded", type }, result: type, body: () => [{ k: "return", value: { k: "var", ref: id, type, span } }] }
}

/** A `Brand.nominal<T>()` at any other place. */
export const refuseMisplacedBrand = (ctx: LowerContext, node: Node, name: EffectName): Diagnostic | undefined =>
  name.module === "brand" && name.name === "nominal" ? refuseExpr(ctx, "TSL-E401", node, "a `Brand.nominal<T>()` is read as the value of a constant of a module") : undefined
