// T-P6-94: a class of another module whose instances serialize as what their `toJSON` answers.
export class Remote {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  get toJSON(): () => undefined {
    return () => undefined
  }
}
export const makeRemote = (n: number): Remote => new Remote(n)
