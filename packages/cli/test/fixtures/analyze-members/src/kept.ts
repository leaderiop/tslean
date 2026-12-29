// T-P6-628: a class that only the default export names.
class Kept {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  less(x: number): number {
    return this.n - x
  }
  static minus(x: number): number {
    return x - 1
  }
}
export default Kept
