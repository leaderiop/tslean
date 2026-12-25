// T-P6-245: functions that have the name of an instance Lean derives for a type of the module: `structure Record_Holder …
// deriving Repr, BEq` declares `instReprRecord_Holder` and `instBEqRecord_Holder`, and `string | number` (`Sum_StringOrNumber`) its two.
export type Prim = string | number

export interface Holder {
  readonly held: Prim
}

/** Lean spells the `$` of the type `ᵤ0024`, and a JavaScript name can hold that text. */
export interface Paid$ {
  readonly paid: Prim
}

export function instReprRecord_Holder(x: Holder): number {
  return typeof x.held === "string" ? 1 : x.held
}

/** Calls itself. */
export function instBEqRecord_Holder(n: number): number {
  return n <= 0 ? 0 : n + instBEqRecord_Holder(n - 1)
}

export function instReprSum_StringOrNumber(x: Prim): number {
  return typeof x === "string" ? 2 : x
}

export function instBEqSum_StringOrNumber(n: number): number {
  return instReprSum_StringOrNumber(n) + instReprRecord_Holder({ held: "a" })
}

export function instReprRecord_Paidᵤ0024(p: Paid$): number {
  return typeof p.paid === "string" ? 3 : p.paid
}

export function instBEqRecord_Paidᵤ0024(n: number): number {
  return instReprRecord_Paidᵤ0024({ paid: n }) * 2
}

/** A parameter and a local of such a name: no declaration of the module. */
export function bound(instReprRecord_Holder: number): number {
  const instBEqSum_StringOrNumber = instReprRecord_Holder * 3
  return instBEqSum_StringOrNumber + instReprRecord_Holder
}

/** Names of another shape, which keep their text. */
export function instRepr(n: number): number {
  return n + 10
}
export function instReprHolder(n: number): number {
  return n + 20
}
export function instHashableRecord_Holder(n: number): number {
  return n + 30
}
export function my_instReprRecord_Holder(n: number): number {
  return n + 40
}
