// T-P2-54 / T-P6-05: a standalone record class (readonly fields and methods). The type mapper and the class lowering read
// one shape predicate (`recordClassShape`), so the class is the record `Named` of its fields and its method takes `self` of
// that record. The translator's guard of T-P2-54 (a method whose `self` record no module declares is refused TSL-E507)
// is exercised on this module with the record's declaration removed.
export class Named {
  readonly a!: number
  m(): number {
    return 2
  }
}

export const useNamed = (x: Named): number => x.a
