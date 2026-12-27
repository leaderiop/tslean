import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { READ_DEPTH, TEST_DEPTH } from "../costs.ts"
import { ev, tagged } from "../evaluation.ts"
import type { Run } from "../run.ts"
import { isArr, isNum, isRec } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** A test of the type of a value. */

export function* evalTypeTest(run: Run, e: Extract<TsirExpr, { readonly k: "typeTest" }>, scope: Scope, fr: Frame): Walk<Value> {
  const v = e.op === "tagEq" ? yield* tagged(run, e.arg, "_tag", scope, fr) : yield* ev(run, e.arg, scope, fr, { held: true })
  // A tag, the one `typeof` answers included, is a text, compared with the literal.
  run.defer(e.op === "tagEq" || e.op === "typeof" ? READ_DEPTH : TEST_DEPTH)
  switch (e.op) {
    case "isUndef": return v === undefined
    case "isNull": return v === null
    case "isArray": return isArr(v)
    // No value of this run is a `Date` (every `Date` form is `Undecidable`, so it stops the run).
    case "instanceof": return false
    // The test is `x._tag === "…"`, whatever field discriminates the union of `x` (T-P6-158).
    case "tagEq": return isRec(v) && v.f.get("_tag") === e.value
    case "typeof": {
      const tag = v === undefined ? "undefined" : v === null ? "object" : typeof v === "string" ? "string" : typeof v === "boolean" ? "boolean" : isNum(v) ? "number" : v.k === "big" ? "bigint" : v.k === "fn" ? "function" : "object"
      // `typeof x` read as a value (no literal to compare it with) is the tag itself (T-P6-111).
      return e.value === null ? tag : tag === e.value
    }
  }
  return undefined
}
