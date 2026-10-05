// T-CHK-17: calls into the `tsl-shapes` package declaration file.
import { defaultParam, destructured, fixedThenRest, leadingThenTupleRest, optionalParam, optionalTupleRest, tupleRest, tupleWithRest, clock, emptyRest, unionRest, variadicRest, genericRest } from "tsl-shapes"

export function callAll(): void {
  fixedThenRest(1, "x", true, false)
  tupleRest(1, "x")
  leadingThenTupleRest(true, 1, "x")
  optionalTupleRest(1)
  tupleWithRest(1, "a", "b")
  clock.tick(1)
  destructured({ a: 1, b: "x" })
  optionalParam()
  defaultParam(1, "x")
  emptyRest()
  unionRest(1)
  variadicRest<[number, boolean]>(1, true, "s")
  genericRest(1, "x", true)
}
