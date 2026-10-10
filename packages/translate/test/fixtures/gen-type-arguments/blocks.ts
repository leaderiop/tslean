/** The `Effect.gen` rows (T-FLOW-18): the same bodies as `input.ts`, the declared type written on the block. They are lowered
 * with the test-only `keepEffectComputations` option (the production gate withholds them, TSL-E400) and the translator
 * refuses the block (TSL-E500): no Lean exists for them yet, so the twins of `input.ts` are what the real Lean compiler checks. */
import { Effect } from "effect"

export interface Len {
  readonly length: number
}

export interface Pair {
  readonly a: number
  readonly b: number
}

export interface Rule {
  readonly condition: string
  readonly effect: string
}

export interface NotedRule extends Rule {
  readonly note?: string
}

export function matching() {
  return Effect.gen<never, number>(function* () {
    return 1
  })
}

export function widening(xs: number[]) {
  return Effect.gen<never, ReadonlyArray<number>>(function* () {
    return xs
  })
}

export function narrowing(xs: number[]) {
  return Effect.gen<never, number[]>(function* () {
    return xs
  })
}

export function control(p: Pair) {
  return Effect.gen<never, Pair>(function* () {
    return p
  })
}

export function excessField(noted: NotedRule) {
  return Effect.gen<never, Rule>(function* () {
    return noted
  })
}

export function recordIntoLen(p: Len) {
  return Effect.gen<never, Len>(function* () {
    return p
  })
}

export function hole(xs: ReadonlyArray<number>) {
  return Effect.gen<never, Len>(function* () {
    return xs
  })
}

export function declaredReturn(xs: ReadonlyArray<number>) {
  return Effect.gen(function* (): Generator<never, Len> {
    return xs
  })
}

export function opaqueIntoRecord(xs: ReadonlyArray<number>) {
  return Effect.gen<never, Len>(function* () {
    return xs.slice(0)
  })
}
