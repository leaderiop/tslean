export class Money {
  readonly n: number
  constructor(n: number) {
    if (n < 1) throw new RangeError("low")
    this.n = n
  }
}
