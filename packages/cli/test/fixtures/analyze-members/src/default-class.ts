// T-P6-643: the default export is a class, and its name is that of another class for the other modules.
export default class C {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  static less(x: number): number {
    return x - 1
  }
}
class D {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  static less(x: number): number {
    return x > 0 ? 1 : 2
  }
}
export { D as C }
