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

/** A generic function declaration reached through `typeof`: its own `T` has no binding at the use. */
export function identity<T>(x: T): T {
  return x
}
export function useIdentity(f: typeof identity): number {
  return 3
}

/** A generic function type whose text is longer than the detail quotes: the quote is cut. */
export function applyMany(f: <T>(first: T, second: T, third: T, fourth: T, fifth: T, sixth: T) => readonly T[]): number {
  return 4
}

/** A generic method of a class: its own `U` has no binding where the class is a type. */
export class Box {
  pick<U>(u: U): U {
    return u
  }
}
export function useBox(b: Box): number {
  return 5
}

/** A generic arrow function and a generic function expression reached through `typeof`: anonymous, so quoted. */
export const ident = <T>(x: T): T => x
export function useArrow(f: typeof ident): number {
  return 6
}
export const fexpr = function <T>(x: T): T {
  return x
}
export function useFexpr(f: typeof fexpr): number {
  return 7
}

/** A constrained generic function type: its own `T extends string` is refused, never widened to its constraint `string`. */
export function applyStr(f: <T extends string>(a: T) => T): number {
  return 8
}

/** A generic function type whose text is exactly as long as the detail quotes (80 characters): quoted whole, not cut. */
export function applyExact(f: <T>(first: T, second: T, third: T, fourth: T, fifth: T, last: T) => readonly T[]): number {
  return 9
}
