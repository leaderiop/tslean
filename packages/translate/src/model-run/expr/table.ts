import { evalArray } from "./array.ts"
import { evalAssumeCast } from "./assume-cast.ts"
import { evalCall } from "./call.ts"
import { evalCond } from "./cond.ts"
import { evalEq } from "./eq.ts"
import { evalField } from "./field.ts"
import { evalIndex } from "./index-read.ts"
import { evalLambda } from "./lambda.ts"
import { evalLibCall } from "./lib-call.ts"
import { evalLibConst } from "./lib-const.ts"
import { evalLit } from "./lit.ts"
import { evalLogic } from "./logic.ts"
import { evalNot } from "./not.ts"
import { evalNum } from "./num.ts"
import { evalObject } from "./object.ts"
import { evalRel } from "./rel.ts"
import { evalSpreadMerge } from "./spread-merge.ts"
import { evalSpreadUpdate } from "./spread-update.ts"
import { evalStrConcat } from "./str-concat.ts"
import { evalTypeTest } from "./type-test.ts"
import { evalExtCall, evalYieldStar } from "./undecided.ts"
import { evalVar } from "./var.ts"
import type { Forms } from "../run.ts"

/** The kinds of expression: one evaluation each. */

/** The evaluation of every kind of expression. */
export const FORMS: Forms = {
  lit: evalLit,
  libConst: evalLibConst,
  var: evalVar,
  num: evalNum,
  strConcat: evalStrConcat,
  eq: evalEq,
  rel: evalRel,
  not: evalNot,
  logic: evalLogic,
  cond: evalCond,
  field: evalField,
  index: evalIndex,
  call: evalCall,
  libCall: evalLibCall,
  extCall: evalExtCall,
  object: evalObject,
  spreadUpdate: evalSpreadUpdate,
  spreadMerge: evalSpreadMerge,
  array: evalArray,
  lambda: evalLambda,
  typeTest: evalTypeTest,
  assumeCast: evalAssumeCast,
  yieldStar: evalYieldStar,
}
