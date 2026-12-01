// T-BLT-16: `a[b]` evaluates the container `a`, then the index `b`, then the lookup.
// Every operand is observable: it throws a distinct string, so which operand's
// error a call reports is the evaluation order (Node's answer is the oracle).
// A shared-array marker (`log.push`) is not expressible: a built-in that mutates a
// non-fresh receiver is refused (TSL-E313), so the observable is the thrown value.
// Checked against fresh Node runs by `packages/translate/test/index-eval-order.test.ts`.
// A read whose use needs the element carries `!` (T-P6-27): with `noUncheckedIndexedAccess` off (this project), such a
// read is otherwise refused TSL-E246 (ADR-EL-006 clause (e)); every row indexes in range, so `!` never fires.

function arrOrThrow(a: number[], fail: boolean, tag: string): number[] {
  if (fail) throw tag
  return a
}

function optArrOrThrow(a: number[] | undefined, fail: boolean, tag: string): number[] | undefined {
  if (fail) throw tag
  return a
}

function rowsOrThrow(a: number[][], fail: boolean, tag: string): number[][] {
  if (fail) throw tag
  return a
}

function optRowsOrThrow(a: number[][] | undefined, fail: boolean, tag: string): number[][] | undefined {
  if (fail) throw tag
  return a
}

function optObjOrThrow(o: { readonly xs: number[] } | undefined, fail: boolean, tag: string): { readonly xs: number[] } | undefined {
  if (fail) throw tag
  return o
}

function strOrThrow(s: string, fail: boolean, tag: string): string {
  if (fail) throw tag
  return s
}

function idxOrThrow(i: number, fail: boolean, tag: string): number {
  if (fail) throw tag
  return i
}

/** `f(a)[g(b)]` on an array. */
export function bothThrow(a: number[], i: number, failA: boolean, failB: boolean): number {
  return arrOrThrow(a, failA, "A")[idxOrThrow(i, failB, "B")]!
}

/** `f(s)[g(i)]` on a string (`JsString.get`). */
export function bothThrowStr(s: string, i: number, failA: boolean, failB: boolean): string {
  return strOrThrow(s, failA, "A")[idxOrThrow(i, failB, "B")]!
}

/** `f(a)?.[g(i)]`: an absent receiver skips the index operand. */
export function chainArr(a: number[] | undefined, i: number, failA: boolean, failB: boolean): number | undefined {
  return optArrOrThrow(a, failA, "A")?.[idxOrThrow(i, failB, "B")]
}

/** `f(o)?.xs[g(i)]`. */
export function chainObj(o: { readonly xs: number[] } | undefined, i: number, failA: boolean, failB: boolean): number | undefined {
  return optObjOrThrow(o, failA, "A")?.xs[idxOrThrow(i, failB, "B")]
}

/** `f(s)[g(i)]` where the container is an optional string chain: `f(o)?.s[g(i)]`. */
export function chainStr(o: { readonly s: string } | undefined, i: number, failA: boolean, failB: boolean): string | undefined {
  return optStrObjOrThrow(o, failA, "A")?.s[idxOrThrow(i, failB, "B")]
}

function optStrObjOrThrow(o: { readonly s: string } | undefined, fail: boolean, tag: string): { readonly s: string } | undefined {
  if (fail) throw tag
  return o
}

/** `f(a)[g(b)][h(c)]`: A, then B, then C. */
export function nested3(rows: number[][], i: number, j: number, failA: boolean, failB: boolean, failC: boolean): number {
  return rowsOrThrow(rows, failA, "A")[idxOrThrow(i, failB, "B")]![idxOrThrow(j, failC, "C")]!
}

/** `f(a)?.[g(b)]?.[h(c)]`: a chain of two reads; an absent link skips every later operand. */
export function nestedChain(rows: number[][] | undefined, i: number, j: number, failA: boolean, failB: boolean, failC: boolean): number | undefined {
  return optRowsOrThrow(rows, failA, "A")?.[idxOrThrow(i, failB, "B")]?.[idxOrThrow(j, failC, "C")]
}

/** A pure index: only the container operand is observable (its binding must survive in the chained and unchained forms). */
export function pureIdx(a: number[], failA: boolean): number {
  return arrOrThrow(a, failA, "A")[1]!
}

export function pureIdxChain(a: number[] | undefined, failA: boolean): number | undefined {
  return optArrOrThrow(a, failA, "A")?.[1]
}

/** A pure container: only the index operand is observable (its binding must survive, and run only on a present receiver). */
export function pureContainer(a: number[], i: number, failB: boolean): number {
  return a[idxOrThrow(i, failB, "B")]!
}

export function pureContainerChain(a: number[] | undefined, i: number, failB: boolean): number | undefined {
  return a?.[idxOrThrow(i, failB, "B")]
}
