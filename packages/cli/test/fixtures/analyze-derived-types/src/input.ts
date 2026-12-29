/* What TypeScript derives from a class, by every route that keeps its private or protected member, and types beside them that any caller can write. */
export class Prot {
  readonly n: number
  protected readonly z: number
  constructor(n: number) {
    if (n < 1) throw new RangeError("low")
    this.n = n
    this.z = 1
  }
}
export const Expr = class {
  readonly n: number
  protected readonly z: number
  constructor(n: number) {
    if (n < 1) throw new RangeError("low")
    this.n = n
    this.z = 1
  }
}
export interface From extends Prot {
  readonly extra: number
}
export interface Again extends From {}
export interface OfExpr extends InstanceType<typeof Expr> {
  readonly extra: number
}
export type Alias = Prot
export interface Holds {
  readonly at: { readonly deep: readonly From[] }
}

//@ ensures __result >= 1
export function from(y: From): number { return y.n }
//@ ensures __result >= 1
export function again(y: Again): number { return y.n }
//@ ensures __result >= 1
export function expr(y: InstanceType<typeof Expr>): number { return y.n }
//@ ensures __result >= 1
export function ofExpr(y: OfExpr): number { return y.n }
//@ ensures __result >= 1
export function alias(y: Alias): number { return y.n }
//@ ensures __result >= 1
export function inter(y: Prot & { readonly j: number }): number { return y.n }
//@ ensures __result >= 1
export function deep(y: Holds): number { return y.at.deep.length === 0 ? 1 : y.at.deep[0]!.n }

export interface Base {
  readonly n: number
}
export interface Sub extends Base {
  readonly m: number
}
export interface Gen<T> extends Base {
  readonly t: T
}
//@ ensures __result >= 1
export function sub(y: Sub): number { return y.n }
//@ ensures __result >= 1
export function gen(y: Gen<string>): number { return y.n }
//@ ensures __result >= 1
export function both(y: Base & { readonly j: number }): number { return y.n }
//@ ensures __result >= 1
export function literal(y: { readonly a: { readonly n: number } }): number { return y.a.n }
//@ ensures __result >= 1
export function picked(y: Pick<Sub, "n">): number { return y.n }
