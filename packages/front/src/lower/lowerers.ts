import { newLowerContext, type LowerContext, type Lowerers } from "./context.ts"
import { lowerExprKind } from "./expr/lower.ts"
import { lowerFunctionBody } from "./stmt.ts"

/** The lowerers every {@link LowerContext} hands down. The one place that knows them both: a module that lowers a part of another kind asks
 * its context and does not import this file. */
const LOWERERS: Lowerers = { expr: lowerExprKind, body: lowerFunctionBody }

/** A context for the lowering of one file, with no local in scope. */
export const makeLowerContext = (inputs: Parameters<typeof newLowerContext>[0]): LowerContext => newLowerContext(inputs, LOWERERS)
