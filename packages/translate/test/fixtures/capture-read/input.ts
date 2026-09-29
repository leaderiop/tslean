// T-P0-34 translate fixture: the closures the read half of R-Capture still
// accepts, evaluated by the real Lean compiler against ECMAScript results.

export const constCapture = (n: number): number => {
  const k = n + 1
  const f = (x: number): number => x + k
  return f(1)
}

export const paramCapture = (k: number): number => {
  const f = (x: number): number => x + k
  return f(1)
}

export const assignedOnceBefore = (n: number): number => {
  let k = 0
  if (n > 0) {
    k = n
  }
  const f = (x: number): number => x + k
  return f(1)
}

export const reassignedBeforeOnly = (n: number): number => {
  let k = 1
  k = n
  k += 2
  const f = (x: number): number => x + k
  return f(1)
}

export const inPlaceMap = (xs: number[], n: number): number => {
  let k = 1
  const ys = xs.map((x) => x + k)
  k = n
  return ys.length + k
}

export const inPlaceBlockFilter = (xs: number[], n: number): number => {
  let k = 1
  const ys = xs.filter((x) => {
    return x > k
  })
  k = n
  return ys.length + k
}

export const inPlaceReduce = (xs: number[], n: number): number => {
  let k = 1
  const total = xs.reduce((acc, x) => acc + x * k, 0)
  k = n
  return total + k
}

export const nestedParam = (xs: number[], ys: number[]): number[] =>
  xs.map((x) => ys.map((y) => x + y).length)

export const noCapture = (n: number): number => {
  let k = n
  k = k + 1
  const f = (x: number): number => x * 2
  return f(k)
}
