// T-P2-116: every emitted `match … with | some <binder> =>` arm, reached by a source that has a mutable local named `v`
// (the binder the emitter used to fix). Each probe keeps `v` mutable (it is reassigned after the match), so a fixed `v`
// binder shadows a `let mut v` and Lean rejects the module.

export interface Zero { readonly _tag: "Zero" }
function failNum(): number { throw { _tag: "Zero" } as Zero }

// `a ?? b` with a fallible right operand: the `match` binds the left operand's payload (the repro of the task).
export const plainNullish = (x: number): number => {
  let v: number | undefined = x > 0 ? x : undefined
  const r = v ?? failNum()
  v = 2
  return r + v
}

// The truthiness of an option (`if (o)`).
export const optTruthy = (o: number | undefined): number => {
  let v = 1
  const r = o ? 10 : 20
  v = v + 1
  return r + v
}

// A value-returning `||` over an option left operand landed at an option (`o || p`): `o` is tested by `truthiness`.
export const optOr = (o: number | undefined, p: number | undefined): number | undefined => {
  let v = 1
  const r = o || p
  v = v + 1
  return r === undefined ? v : r + v
}

// A value-returning `||` over an option left operand landed at a non-optional result (`o || 5`): the left operand's
// payload is tested in a `match` (`landedTest`'s `inOption`).
export const optOrNum = (o: number | undefined): number => {
  let v = 1
  const r = o || 5
  v = v + 1
  return r + v
}

// A template literal over an option (`String` of `undefined` is "undefined").
export const optTemplate = (o: number | undefined): string => {
  let v = "a"
  const r = `${o}!`
  v = v + "b"
  return r + v
}

// A spread whose source has an optional key, at an optional slot of the merged record.
export interface Opt { readonly n?: number; readonly k: number }
//@ exact a
//@ exact o
export function optSpread(a: Opt, o: Opt): Opt {
  let v = 1
  v = v + 1
  return { ...a, ...o, k: v }
}
