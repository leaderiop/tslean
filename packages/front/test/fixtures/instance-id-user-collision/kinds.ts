// T-P6-35: a class and an enum are declarations of the module too.
export function c<T>(x: T): T {
  return x
}

export class c__str {
  m(): number {
    return 1
  }
}

export function useClass(s: string): string {
  return c(s)
}

export function e<T>(x: T): T {
  return x
}

export enum e__num {
  A,
}

export function useEnum(n: number): number {
  return e(n)
}
