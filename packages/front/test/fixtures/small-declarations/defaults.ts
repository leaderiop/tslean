export class Overloaded {
  readonly n: number
  constructor(n: number)
  constructor(n: string, by: number)
  constructor(n: number | string, by = 1) {
    this.n = typeof n === "number" ? n + by : by
  }
}
export class Property {
  constructor(readonly n = 1) {}
}
/** The model cannot tell `undefined` from another `unknown` value. */
export class Unknown {
  readonly n: unknown
  constructor(n: unknown = 1) {
    this.n = n
  }
}
export class Plain {
  readonly n: number
  constructor(n = 1) {
    this.n = n
  }
}
