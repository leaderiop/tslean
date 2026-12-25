// T-P6-163: a local whose initialiser holds only nils inside an array, a tuple, a function result or the branches of a
// conditional. No read of the local names the payload type, so nothing but the declared type gives it to Lean.

// Arrays.
export function arrayUndef(v: number): number {
  const x: (number | undefined)[] = [undefined]
  return x.length + v
}

export function arrayNull(v: number): number {
  const x: readonly (string | null)[] = [null, null]
  return x.length + v
}

export function arrayBoth(v: number): number {
  const x: (number | null | undefined)[] = [undefined, null]
  return x.length + v
}

export function arrayNested(v: number): number {
  const x: (number | undefined)[][] = [[undefined], [undefined, undefined]]
  return x.length + v
}

export function arrayElementRead(): boolean {
  const x: (number | undefined)[] = [undefined]
  return x[0] === undefined
}

export function arrayOfNilType(ys: undefined[]): number {
  const x: (number | undefined)[] = ys
  return x.length
}

export function arraySpreads(ys: undefined[], zs: null[]): number {
  const x: (number | null | undefined)[] = [...ys, ...zs]
  return x.length
}

export function arrayInOption(v: number): boolean {
  const x: (number | undefined)[] | undefined = v > 1 ? [undefined] : undefined
  return x === undefined
}

export function arrayOfConditional(v: number): number {
  const x: (number | null | undefined)[] = [v > 1 ? undefined : null]
  return x.length
}

export function arrayOfFunctions(v: number): number {
  const x: (() => number | undefined)[] = [() => undefined]
  return x.length + v
}

export function arrayCast(v: number): number {
  const x = [undefined, null] as (number | null | undefined)[]
  return x.length + v
}

export function arrayMutable(v: number): number {
  let x: (number | undefined)[] = [undefined]
  if (v > 1) x = [undefined, undefined]
  return x.length
}

export function arrayInLoop(): number {
  let t = 0
  for (let x: (number | undefined)[] = [undefined]; t < 3; t++) {
    t += x.length
  }
  return t
}

export function tupleMember(v: number): number {
  const x: [number | null | undefined, number] = [v > 1 ? undefined : null, v]
  return x[1]
}

export function tupleSecondMember(v: number): number {
  const x: [number, number | null | undefined] = [v, v > 1 ? undefined : null]
  return x[0]
}

// Conditionals.
export function conditional(v: number): boolean {
  const x: number | null | undefined = v > 1 ? undefined : null
  return x === undefined
}

export function conditionalNested(v: number): boolean {
  const x: number | null | undefined = v > 1 ? undefined : v > 0 ? null : undefined
  return x === null
}

export function conditionalArrays(v: number): number {
  const x: (number | null | undefined)[] = v > 1 ? [undefined, null] : [null]
  return x.length
}

export function conditionalFunctions(v: number): boolean {
  const x = v > 1 ? (): number | undefined => undefined : (): number | undefined => undefined
  return x() === undefined
}

// Functions.
export function functionTyped(): boolean {
  const x: () => number | undefined = () => undefined
  return x() === undefined
}

export function functionDropsParameter(v: number): boolean {
  const x: (n: number) => number | undefined = () => undefined
  return x(v) === undefined
}

export function functionResult(): boolean {
  const x = (): number | null => null
  return x() === null
}

export function functionBothNils(v: number): boolean {
  const x = (n: number): number | null | undefined => (n > 1 ? undefined : null)
  return x(v) === null
}

export function functionOfArray(v: number): number {
  const x = (): (number | undefined)[] => [undefined]
  return x().length + v
}

export function functionBlock(v: number): boolean {
  const x = (n: number): number | undefined => {
    for (const k of [1, 2]) {
      if (k > n) return undefined
    }
    return undefined
  }
  return x(v) === undefined
}

export function functionBareReturn(v: number): boolean {
  const x = (n: number): number | undefined => {
    if (n > 1) return
    return undefined
  }
  return x(v) === undefined
}

export function functionFallsOff(v: number): boolean {
  const x = (n: number): number | undefined => {
    if (n > 1) return undefined
  }
  return x(v) === undefined
}

export function functionInnerReturn(v: number): boolean {
  const x = (n: number): number | undefined => {
    const inner = (): number => n
    inner()
    return undefined
  }
  return x(v) === undefined
}

export function functionThrows(v: number): boolean {
  const x = (n: number): number | undefined => {
    if (n > 1) throw new Error("more than one")
    return undefined
  }
  try {
    return x(v) === undefined
  } catch {
    return false
  }
}

export function functionNoReturn(v: number): boolean {
  const x: (n: number) => number | undefined = (n) => {
    if (n > 1) throw new Error("more than one")
  }
  return x(v) === undefined
}

export function functionSwitch(v: number): number {
  const x = (n: number): (number | undefined)[] => {
    switch (n) {
      case 1:
        return [undefined]
      default:
        return [undefined, undefined]
    }
  }
  return x(v).length
}

// The local is declared in a `try` that carries `t`: the errors of `x` still reach the handler with the value of `t`.
export function functionInTry(v: number): number {
  let t = 0
  try {
    t = 1
    const x = (n: number): number | undefined => {
      if (n > 1) throw new Error("more than one")
      return undefined
    }
    t = 2
    if (x(v) === undefined) t = 3
  } catch {
    return t
  }
  return t
}

// One value of a known type fixes the payload: the text has no ascription.
export function fixedArray(v: number): number {
  const x: (number | undefined)[] = [undefined, v]
  return x.length
}

export function fixedSpread(ys: undefined[], zs: number[]): number {
  const x: (number | undefined)[] = [...ys, ...zs]
  return x.length
}

export function fixedConditional(v: number): boolean {
  const x: number | null | undefined = v > 1 ? v : null
  return x === null
}

export function fixedConditionalElse(v: number): boolean {
  const x: number | null | undefined = v > 1 ? null : v
  return x === null
}

export function fixedTuple(v: number): number {
  const x: [number | undefined, number] = [v > 1 ? v : undefined, v]
  return x[1]
}

export function fixedEmpty(v: number): number {
  const x: (number | undefined)[] = []
  return x.length + v
}

export function fixedFunction(v: number): boolean {
  const x = (n: number): number | undefined => {
    if (n > 1) return n
    return undefined
  }
  return x(v) === undefined
}

export function fixedFunctionLater(v: number): boolean {
  const x = (n: number): number | undefined => {
    if (n > 1) return undefined
    return n
  }
  return x(v) === undefined
}

export function fixedVoid(v: number): number {
  const x = (n: number): void => {
    if (n > 1) return
  }
  x(v)
  return v
}

export function fixedParameter(v: number): number {
  const x = (n: number | undefined): number => (n === undefined ? 0 : n)
  return x(v)
}

export function fixedVoidEnd(v: number): number {
  const x = (n: number): void => {
    if (n > 1) throw new Error("more than one")
  }
  x(v)
  return v
}

export function fixedVoidReturn(v: number): number {
  const x = (): void => {
    return
  }
  x()
  return v
}

export function fixedOnlyThrows(v: number): number | undefined {
  const x = (): number | undefined => {
    throw new Error("always")
  }
  return v > 1 ? x() : v
}
