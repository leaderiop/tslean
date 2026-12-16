// T-P6-16: a type parameter genuinely unbound at its use is refused there (TSL-E111), naming it and its generic.

/** A generic function type as a parameter: its own `T` has no binding at the use. */
export function applyAny(f: <T>(a: T) => T): number {
  return 13
}

/** A generic method of an interface: its own `U` has no binding in the interface's record. */
export interface Mapper {
  map<U>(f: (x: number) => U): U
}
export function useMapper(m: Mapper): number {
  return 1
}
