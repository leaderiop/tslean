import type { TsirExpr } from "@ts-lean/tsir"
import type { ConversionOverride, Emission } from "../emission.ts"
import type { DeclarationScope } from "../scope.ts"

/** The value of an operand that is only read: tested, compared, measured, or taken apart (a tuple). No place gives it a type,
 * so one whose functions leave theirs open carries it (T-P6-190, {@link typedFunctions}); any other is as emitted. */
export const emitOperand = (expr: TsirExpr, ctx: DeclarationScope, override: ConversionOverride = {}): Emission => ctx.emit.expr(expr, ctx, { ...override, read: true })
