import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { DEFER_DEPTH } from "../costs.ts"
import { ev } from "../evaluation.ts"
import type { Run } from "../run.ts"
import { Undecided } from "../stops.ts"
import { arr, isArr, isMap, isSet } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** An array literal. */

export function* evalArray(run: Run, e: Extract<TsirExpr, { readonly k: "array" }>, scope: Scope, fr: Frame): Walk<Value> {
  const items: Value[] = []
  for (const [i, item] of e.items.entries()) {
    const v = yield* ev(run, item.value, scope, fr, { listed: item.k === "spread" })
    // The segments are appended from the left (`expr.ts`): each is put after a copy of those before it.
    if (i > 0 && (item.k === "spread" || e.items[i - 1]!.k === "spread")) run.walk(items.length)
    if (item.k === "item") items.push(v)
    else if (isArr(v) || isSet(v) || isMap(v)) {
      if (!isArr(v)) run.keyed(v)
      // An entry of a map is the pair of its key and its value.
      for (const member of isMap(v) ? v.e.map(arr) : v.a) items.push(member)
    } else throw new Undecided("a spread of a value that is no array, set or map")
  }
  if (e.items.some((item) => item.k === "spread")) run.defer(DEFER_DEPTH)
  return arr(items)
}
