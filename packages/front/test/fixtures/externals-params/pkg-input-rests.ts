// T-CHK-19: one function per call, so a refused call refuses only its own function.
import * as s from "tsl-shapes"
export function call_roTupleRest(): void {
  s.roTupleRest(1, "x")
}
export function call_tupleObjRest(): void {
  s.tupleObjRest(1, "x")
}
export function call_tupleEmptyRest(): void {
  s.tupleEmptyRest(1, "x")
}
export function call_brandedRest(): void {
  s.brandedRest(1, "x")
}
export function call_sameTuplesRest(): void {
  s.sameTuplesRest(1, "x")
}
export function call_aliasRest(): void {
  s.aliasRest(1, "x")
}
export function call_aliasBrandedRest(): void {
  s.aliasBrandedRest(1, "x")
}
export function call_roAliasRest(): void {
  s.roAliasRest(1, "x")
}
export function call_emptyBrandedRest(): void {
  s.emptyBrandedRest()
}
export function call_optionalObjRest(): void {
  s.optionalObjRest(1)
}
export function call_arrayObjRest(): void {
  s.arrayObjRest(1, 2)
}
export function call_roArrayRest(): void {
  s.roArrayRest(1, 2)
}
export function call_roArrayObjRest(): void {
  s.roArrayObjRest(1, 2)
}
export function call_unionMixedRest(): void {
  s.unionMixedRest(1, "x")
}
export function call_unionSameElemRest(): void {
  s.unionSameElemRest(1)
}
export function call_unionBrandedRest(): void {
  s.unionBrandedRest("a", true)
}
export function call_unionArraysRest(): void {
  s.unionArraysRest(1)
}
export function call_unionArrayRoRest(): void {
  s.unionArrayRoRest(1)
}
export function call_tuplesRest(): void {
  s.tuplesRest(1, "x")
}
export function call_tupleRoArrayRest(): void {
  s.tupleRoArrayRest(1, "x")
}

// the same id from several declarations, at different instantiations (C09.17b)
export function dupA(): void {
  s.genericRest(1, "x")
  s.tupleRest(1, "x")
  s.constrainedRest(1, "x")
  s.pickRest(1)
}
export function dupB(): void {
  s.genericRest(true)
  s.tupleRest(2, "y")
  s.constrainedRest(2, "y")
  s.pickRest("a")
}
export function dupC(): void {
  s.genericRest(2, true)
}

// two calls of one generic id inside ONE function, both orders and different arities (C09.17b)
export function sameFnIdentStrNum(x: number, y: string): void {
  s.ident(y)
  s.ident(x)
}
export function sameFnIdentNumStr(x: number, y: string): void {
  s.ident(x)
  s.ident(y)
}
export function sameFnGenArrShortLong(x: number, y: string): void {
  s.genArr(x)
  s.genArr(y, y)
}
export function sameFnGenArrLongShort(x: number, y: string): void {
  s.genArr(y, y)
  s.genArr(x)
}
// the SECOND call of one id is the refused one: the declaration is refused
export function secondCallRefused(): void {
  s.refusedLater(1)
  s.refusedLater(1, "x")
}
