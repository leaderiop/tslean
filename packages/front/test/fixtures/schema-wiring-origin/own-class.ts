// T-P6-288: the program's own class named `Schema`, with the members of Effect's.
export class Schema {
  readonly Type: number
  constructor(Type: number) { this.Type = Type }
  static Struct(n: number): number { return n + 10 }
}
export const made = Schema.Struct(5)
export const useMade = (): number => made
