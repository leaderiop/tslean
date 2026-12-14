// T-P6-05: classes the record+methods shape sets aside, in a file of its own (the DRT part runs input.ts in Node, which
// does not run `declare` or a merged declaration's interface half).

/** A class merged with an interface of its name: the instance also has the interface's members, which the class body does
 * not declare, so it is not the record of its own fields. */
export interface Merged {
  readonly extra: number
}
export class Merged {
  readonly x!: number
}

export function mergedX(m: Merged): number {
  return m.x
}

/** An ambient class: no run-time code, so no lowering verdict. */
export declare class Ambient {
  readonly x: number
}

export function ambientX(a: Ambient): number {
  return a.x
}

/** Refused TSL-E121: an accessor is neither a readonly field nor a method. */
export class WithGetter {
  readonly x!: number
  get double(): number {
    return this.x * 2
  }
}

export function getterX(w: WithGetter): number {
  return w.x
}

/** Refused with its field type's code: a field typed `any` (TSL-E100). */
export class AnyField {
  readonly v!: any
}

/** An alias of a refused class is refused with it, at the alias (as an alias of a refused record is). */
export type GetterAlias = WithGetter

/** Refused TSL-E122 (generic); an alias of one of its instances is refused with it. */
export class Holder<T> {
  readonly held!: T
}

export type HolderOfNumber = Holder<number>
