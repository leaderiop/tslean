// T-P6-35: the instance of `g` at `number` would be named `g__num`, the name of a user declaration of the same module.
export function g<T>(x: T): T {
  return x
}

export function g__num(): number {
  return 42
}

export function useInstance(n: number): number {
  return g(n)
}

export function useUser(): number {
  return g__num()
}

// A generic whose instance name collides with nothing keeps its instance.
export function h<T>(x: T): T {
  return x
}

export function useOther(s: string): string {
  return h(s)
}
