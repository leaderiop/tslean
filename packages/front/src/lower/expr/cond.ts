import { typeKey } from "@ts-lean/tsir"
import type { TsirExpr, TsirType } from "@ts-lean/tsir"
import type { Node } from "../../tsapi.ts"
import type { LowerContext } from "../context.ts"
import { builtTypeAt, contextualType } from "./demanded-type.ts"
import { commonType, holdsLanded, landedType, landsIf } from "./landing.ts"
import { lowerExpr } from "./lower.ts"
import { ctxSpan, isDiagnostic, refuseType } from "./lowered.ts"
import type { Lowered } from "./lowered.ts"

/* Conditional expressions. */

export function lowerConditional(ctx: LowerContext, node: Node): Lowered {
  const view = node as unknown as { condition: Node; whenTrue: Node; whenFalse: Node }
  const test = lowerExpr(ctx, view.condition)
  if (isDiagnostic(test)) return test
  const thenBranch = lowerExpr(ctx, view.whenTrue)
  if (isDiagnostic(thenBranch)) return thenBranch
  const elseBranch = lowerExpr(ctx, view.whenFalse)
  if (isDiagnostic(elseBranch)) return elseBranch
  const typed = builtTypeAt(ctx, node, (demanded) => demanded)
  let type: TsirType
  const landed = landedType(ctx, node, [thenBranch, elseBranch])
  if (landed !== undefined) {
    type = landed
  } else if ("refusal" in typed) {
    // The checker types `c ? {} : { a }` as a union that is not a mappable
    // tagged union. The conditional's value is one of its branches, so the
    // type is the branches' common type, else the type the context demands.
    const resolved = commonType([thenBranch, elseBranch]) ?? contextualType(ctx, node)
    if (resolved === undefined) return refuseType(ctx, typed)
    type = resolved
  } else {
    type = typed.type
  }
  // With no type of the checker's, one that holds a landed value is at the type of its arms or of its context (T-P6-386).
  return landsIf(landed !== undefined || ("refusal" in typed && holdsLanded([thenBranch, elseBranch])), { k: "cond", test, then: nilsAt(thenBranch, type), else: nilsAt(elseBranch, type), type, span: ctxSpan(ctx, node) })
}

/** An arm of a conditional of type `type` that is itself a conditional between `null` and `undefined`, at `type` (T-P6-152).
 * The checker types such an arm `null | undefined`, which does not map, so it is lowered at the type its context demands,
 * the declared `U | null | undefined`; the enclosing conditional has the checker's type, which holds only the variant its
 * other arm builds (`UA | null | undefined`), and a `U` does not convert to that. The arm holds no value but nils, and
 * `type` holds each of them, for the checker's type of a conditional holds its arms'. Every other arm is returned as it is. */
function nilsAt(arm: TsirExpr, type: TsirType): TsirExpr {
  if (arm.k !== "cond" || !holdsOnlyNils(arm)) return arm
  return { ...arm, then: nilsAt(arm.then, type), else: nilsAt(arm.else, type), type }
}

function holdsOnlyNils(e: TsirExpr): boolean {
  return e.k === "cond" ? holdsOnlyNils(e.then) && holdsOnlyNils(e.else) : e.type.k === "null" || e.type.k === "undef"
}
