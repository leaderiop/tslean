export const singleThrow = (b: boolean): number => {
  if (b) {
    throw "boom"
  }
  return 1
}

export const knownCatch = (b: boolean): number => {
  try {
    if (b) {
      throw "boom"
    }
  } catch {
    return -1
  }
  return 1
}

export const swallower = (s: string): string => {
  try {
    console.log(s)
  } catch {
    return "unavailable"
  }
  return s
}

export const externalCaller = (s: string): void => {
  console.log(s)
}

export const mixedThrower = (b: boolean): number => {
  if (b) {
    throw "boom"
  }
  throw 42
}

export const reduceCaller = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

export const chainThrower = (b: boolean): number => singleThrow(b)

// T-P0-30: no initial value throws a TypeError on an empty array; it stays the
// opaque external, whose thrown type is the unknown one.
export const reduceNoInitCaller = (xs: number[]): number => xs.reduce((a, b) => a + b)
