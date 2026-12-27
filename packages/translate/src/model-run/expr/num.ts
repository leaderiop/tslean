import type { TsirExpr, Walk } from "@ts-lean/tsir"
import { SETTLED } from "../costs.ts"
import type { Nesting } from "../costs.ts"
import { values } from "../evaluation.ts"
import { add, div, flip, floorDiv, mod, mul, order, showNum, strictEq, sub } from "../numbers.ts"
import type { Num } from "../numbers.ts"
import { at } from "../run.ts"
import type { Run } from "../run.ts"
import { Fail, Undecided } from "../stops.ts"
import { isNum } from "../values.ts"
import type { Frame, Scope, Value } from "../values.ts"

/** An operation on numbers. */

/** The depth of each `num` operation: `+`, `-`, `*`, `/` and `Math.floor(a / b)` check that their operands are safe integers; the others
 * look at the kind of each. */
const NUM_DEPTH: Readonly<Record<Extract<TsirExpr, { readonly k: "num" }>["op"], Nesting>> = {
  add: SETTLED, sub: SETTLED, mul: SETTLED, div: SETTLED, floorDiv: SETTLED,
  mod: 2, neg: 2, lt: 3, le: 3, gt: 3, ge: 3, eq: 3, ne: 5,
}

export function* evalNum(run: Run, e: Extract<TsirExpr, { readonly k: "num" }>, scope: Scope, fr: Frame): Walk<Value> {
  const args = yield* values(run, e.args, scope, fr)
  const nums = args.map((a) => (isNum(a) ? a : undefined))
  if (nums.some((n) => n === undefined)) throw new Undecided(`the \`${e.op}\` operation on a value that is not a number`)
  const [a, b] = nums as [Num, Num]
  run.bind()
  // Each but `-` looks at the kind of its operands, so a constant is evaluated here.
  if (e.op !== "neg") run.unread = 0
  run.defer(NUM_DEPTH[e.op])
  const at_ = `${at(e)}`
  try {
    switch (e.op) {
      case "add": return add(a, b)
      case "sub": return sub(a, b)
      case "mul": return mul(a, b)
      case "div": return div(a, b)
      case "mod": return mod(a, b)
      case "neg": return flip(a)
      case "floorDiv": return floorDiv(a, b)
      case "lt": return order(a, b, true, `\`${showNum(a)} < ${showNum(b)}\``)
      case "le": return order(a, b, false, `\`${showNum(a)} <= ${showNum(b)}\``)
      case "gt": return order(b, a, true, `\`${showNum(a)} > ${showNum(b)}\``)
      case "ge": return order(b, a, false, `\`${showNum(a)} >= ${showNum(b)}\``)
      case "eq": return strictEq(a, b)
      case "ne": return !strictEq(a, b)
    }
  } catch (error) {
    if (error instanceof Fail) throw new Fail(`${error.why} (at ${at_})`)
    throw error
  }
  return undefined
}
