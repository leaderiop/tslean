/** T-P6-92: the truthiness of an absent value of a union after the checker narrowed the union to fewer members. */

export type Text = string | Date | undefined

export interface Holder {
  readonly nullable: string | Date | null
  readonly optional?: string | number
  readonly both: string | Date | null | undefined
}

// `string | Date`: `null`, `undefined`, both.
export function dateNull(x: string | Date | null): number {
  if (x instanceof Date) return 100
  if (!x) return 0
  return x.length
}
export function dateUndef(x: string | Date | undefined): number {
  if (x instanceof Date) return 100
  if (!x) return 0
  return x.length
}
export function dateBoth(x?: string | Date | null): number {
  if (x instanceof Date) return x.getTime()
  if (!x) return 0
  return x.length
}

// `string | number`: narrowed to the number, then to the string.
export function numberNull(x: string | number | null): number {
  if (typeof x === "string") return 100
  return x ? x : 7
}
export function numberUndef(x: string | number | undefined): number {
  if (typeof x === "string") return 100
  return x ? x : 7
}
export function numberBoth(x: string | number | null | undefined): number {
  if (x !== null && x !== undefined && typeof x === "string") return 100
  if (x) return x
  return 7
}
export function stringNull(x: string | number | null): number {
  if (typeof x === "number") return 100
  return x ? x.length : 7
}
export function stringUndef(x: string | number | undefined): number {
  if (typeof x === "number") return 100
  return x ? x.length : 7
}
export function stringBoth(x: string | number | null | undefined): number {
  if (x !== null && x !== undefined && typeof x === "number") return 100
  return x ? x.length : 7
}

// One nil of the two narrowed away with the member.
export function bothLessNull(x: string | Date | null | undefined): number {
  if (x instanceof Date || x === null) return 100
  return x ? x.length : 7
}

// Narrowed to a smaller union, to the `Date`, to a boolean.
export function subUnion(x: string | number | boolean | null): number {
  if (typeof x === "boolean") return 100
  return x ? 1 : 0
}
export function onlyDate(x: string | Date | undefined): number {
  if (typeof x === "string") return 100
  return x ? 1 : 0
}
export function onlyBoolean(x: string | boolean | null): number {
  if (typeof x === "string") return 100
  return x ? 1 : 0
}

// The union behind an alias, a module constant, fields, a tuple member, an array element, an optional chain.
export function aliased(x: Text): number {
  if (x instanceof Date) return 100
  return x ? 1 : 0
}
export function fieldNull(h: Holder): number {
  if (h.nullable instanceof Date) return 100
  return h.nullable ? 1 : 0
}
export function fieldOptional(h: Holder): number {
  if (typeof h.optional === "string") return 100
  return h.optional ? 1 : 0
}
export function fieldBoth(h: Holder): number {
  if (h.both instanceof Date) return 100
  return !h.both ? 1 : 0
}
export function chained(h: Holder | undefined): number {
  if (typeof h?.optional === "string") return 100
  return h?.optional ? 1 : 0
}
export function member(t: readonly [number, string | Date | null]): number {
  if (t[1] instanceof Date) return 100
  return t[1] ? 1 : 0
}
export function element(xs: readonly (string | Date)[]): number {
  if (xs[0] instanceof Date) return 100
  return xs[0] ? 1 : 0
}

export function chainedElement(xs: readonly (string | Date)[] | undefined): number {
  if (xs?.[0] instanceof Date) return 100
  return xs?.[0] ? 1 : 0
}
export function boundElement(xs: readonly (string | Date)[]): number {
  const x = xs[0]
  if (x instanceof Date) return 100
  return x ? 1 : 0
}
export const TITLE: string | number | null = ""
export function constant(): number {
  if (typeof TITLE === "number") return 100
  return TITLE ? 1 : 0
}

// Operands of a tested `&&` / `||`, and a loop test.
export function andFlag(x: string | Date | undefined, c: boolean): number {
  if (x instanceof Date) return 100
  if (x && c) return 1
  return 0
}
export function orText(x: string | Date | undefined, y: string): number {
  if (x instanceof Date) return 100
  if (x || y) return 1
  return 0
}
export function textOr(x: string | Date | undefined, y: string | undefined): number {
  if (x instanceof Date) return 100
  if (y || x) return 1
  return 0
}
export function plainOr(x: string | undefined, y: string): number {
  if (x || y) return 1
  return 0
}
export function deep(x: string | Date | undefined, y: string, z: string): number {
  if (x instanceof Date) return 100
  return (y || x) && z ? 1 : 0
}
export function loop(y: string | Date | null): number {
  let x: string | Date | null = y
  let n = 0
  if (x instanceof Date) return 100
  while (x) {
    x = null
    n = n + 1
  }
  return n
}
