// T-P6-628: how a declaration is exported does not show where it is declared. Node can call all of these but `renamed`.
function listed(x: number): number {
  return x - 1
}
const late = (x: number): number => x - 1
class Listed {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  static less(x: number): number {
    return x - 1
  }
}
function renamed(x: number): number {
  return x - 1
}
export { listed, late, Listed, renamed as other }
export default function byDefault(x: number): number {
  return x - 1
}
/** A generic function runs at the types of a call. */
export function use<T>(x: T, n: number): number {
  return n - 1
}
export const useIt = (): number => use("a", 3)
