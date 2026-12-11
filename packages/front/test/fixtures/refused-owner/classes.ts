// T-P2-54: a class that is not an Effect data or service class is refused
// (TSL-E107); its methods take `self` of that class and are refused with it.
export class Named {
  readonly a!: number
  m(): number {
    return 2
  }
}

export const useNamed = (x: Named): number => x.a
