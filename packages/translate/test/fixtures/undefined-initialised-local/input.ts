// T-P6-156: a local declared at `T | undefined`, `T | null` or both, initialised with a value that is only the nil. Most
// functions read the local only where the checker decided the test, so nothing but the declared type names `T`.
type MaybeText = string | undefined

interface Item {
  readonly n: number
}

export function returned(): number | undefined {
  const x: number | undefined = undefined
  return x
}

export function returnedNull(): number | null {
  const x: number | null = null
  return x
}

export function element(ys: undefined[]): number | undefined {
  const y = ys[0]
  const x: number | undefined = y
  return x
}

export function popped(ys: undefined[]): number | undefined {
  const xs = [...ys]
  const x: number | undefined = xs.pop()
  return x
}

export function testedUndef(): boolean {
  const x: number | undefined = undefined
  return x === undefined
}

export function testedNull(): boolean {
  const x: number | null = null
  return x === null
}

export function bothUndef(): boolean {
  const x: number | null | undefined = undefined
  return x === undefined
}

export function bothNull(): boolean {
  const x: number | null | undefined = null
  return x === null
}

export function widened(): number | null | undefined {
  const x: number | undefined = undefined
  const y: number | null | undefined = x
  return y
}

export function throughAlias(): boolean {
  const x: MaybeText = undefined
  return x === undefined
}

export function record(v: number): number {
  const x: Item | undefined = undefined
  return x === undefined ? v : 0
}

export function array(v: number): number {
  const x: number[] | null = null
  return x === null ? v : 0
}

export function callback(v: number): number {
  const x: ((n: number) => number) | undefined = undefined
  return x === undefined ? v : 0
}

export function parameter(v: undefined): boolean {
  const x: number | undefined = v
  return x === undefined
}

export function mutable(): boolean {
  let x: number | undefined = undefined
  return x === undefined
}

export function assigned(v: number): number | undefined {
  let x: number | undefined = undefined
  if (v > 1) {
    x = v
  }
  return x
}

export function loopState(): number {
  let t = 0
  for (let x: number | undefined = undefined; t < 3; t++) {
    if (x === undefined) t++
  }
  return t
}

export function inLambda(v: number): number {
  const f = (n: number): number => {
    const x: number | null = null
    return x === null ? n : 0
  }
  return f(v)
}

export function present(v: number): number | undefined {
  const x: number | undefined = v
  return x
}

export function atMostOne(v: number): undefined {
  if (v > 1) throw new Error("more than one")
  return undefined
}

// The call that gives the nil still runs.
export function initialiserThrows(v: number): boolean {
  try {
    const x: number | undefined = atMostOne(v)
    return x === undefined
  } catch {
    return false
  }
}
