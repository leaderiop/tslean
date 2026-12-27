import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { assertsInChain, linkOf } from "../../chain-link.ts"
import { claims, judged } from "../claims.ts"
import { unjudged } from "../evaluation.ts"
import { takesNil } from "../places.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { fail } from "../stops.ts"
import { isNil } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"
import type { ConversionOverride } from "../../emission.ts"

/** A cast, or a `!`, whose claim is an assumption. */

export function* evalAssumeCast(run: Run, e: Extract<TsirExpr, { readonly k: "assumeCast" }>, scope: Scope, fr: Frame): Walk<Value> {
  const assumed: ConversionOverride = { assumed: String(e.assumption) }
  const to = run.types.resolve(e.to)
  const link = assertsInChain(e, to) ? linkOf<{ readonly value: Value }>(e.arg) : undefined
  run.link = link
  const v = yield* unjudged(run, e.arg, scope, fr, assumed)
  if (isNil(v) && (link === undefined ? !takesNil(run, to) : !isNil(link.held!.value))) {
    run.bind()
    return fail("unsupported", `the assumed cast at ${at(e)} (\`${e.assumption}\`) is violated: the value is absent`)
  }
  const violated = (): string => `the assumed cast at ${at(e)} (\`${e.assumption}\`) is violated: the value is not of the type asserted`
  // A nil at a type with one is converted as an option, or into the carrier (`convert.ts#conversion`): only a present value is a member.
  if (!isNil(v) && !claims(run, v, to, e.arg.type, false)) return fail("unsupported", violated())
  return judged(run, v, e.arg, scope, assumed, violated)
}
