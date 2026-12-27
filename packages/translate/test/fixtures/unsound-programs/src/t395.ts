// T-P6-395: an instance of a class with a `toJSON`, held at a type that does not name it. `JSON.stringify` writes what the
// method answers, and the model sees the fields only: each equality was proved `true`, and Node answers `false`.
export class Named {
  readonly n: number
  constructor(n: number) {
    this.n = n
  }
  toJSON(): string {
    return "named"
  }
}
type Held = { readonly n: number }
const literal = (n: number): Held => ({ n })
const made = (n: number): Held => new Named(n)

export function ofCall(): boolean {
  return JSON.stringify(made(1)) === JSON.stringify(literal(1))
}
export function ofLocal(): boolean {
  const p: Held = new Named(1)
  return JSON.stringify(p) === JSON.stringify(literal(1))
}
export function ofChoice(): boolean {
  const p: Held = literal(1).n > 0 ? new Named(1) : literal(1)
  return JSON.stringify(p) === JSON.stringify(literal(1))
}
// A copy has the fields and not the method: Node answers `true`.
export function ofCopy(): boolean {
  return JSON.stringify({ ...made(1) }) === JSON.stringify(literal(1))
}
