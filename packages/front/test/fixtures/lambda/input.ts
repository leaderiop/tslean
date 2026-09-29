// T-P0-30 fixture: block-bodied lambdas in expression position, callback
// shapes of identifiers, and the structural recursion gate. Every function is
// self-contained so one declaration's refusal never hides another's status.

export interface Tree {
  readonly name: string
  readonly kids: ReadonlyArray<Tree>
}

// --- block-bodied lambdas ----------------------------------------------------

export const blockMap = (xs: number[]): number[] => xs.map((x) => { const y = x + 1; return y * 2 })

export const blockEarly = (xs: number[]): number[] =>
  xs.map((x) => {
    if (x > 3) {
      return 0
    }
    return x
  })

export const blockCapture = (xs: number[], k: number): number[] =>
  xs.map((x) => {
    const y = x + k
    return y
  })

export const blockReduce = (xs: number[]): number =>
  xs.reduce((acc, x) => {
    const d = x * 2
    return acc + d
  }, 0)

export const blockMutatesCapture = (xs: number[]): number[] => {
  let n = 0
  return xs.map((x) => {
    n += 1
    return x + n
  })
}

export const blockAssignsParam = (xs: number[]): number[] =>
  xs.map((x) => {
    x = x + 1
    return x
  })

export interface Counter {
  n: number
}

export const blockWritesCapturedField = (c: Counter, xs: number[]): number[] =>
  xs.map((x) => {
    c.n = x
    return x
  })

export const blockWritesParamField = (cs: Counter[]): number[] =>
  cs.map((c) => {
    c.n = 1
    return c.n
  })

export const blockWritesOwnLocal = (xs: number[]): number[] =>
  xs.map((x) => {
    const c: Counter = { n: 0 }
    c.n = x
    return c.n
  })

// --- callback shapes ---------------------------------------------------------

function oneArg(x: number): number { return x }
function twoArgs(x: number, i: number): number { return x + i }
function optionalIndex(x: number, i?: number): number { return i === undefined ? x : x + i }
function restArgs(...a: number[]): number { return a.length }
function noArgs(): number { return 1 }
function pair(acc: number, x: number): number { return acc + x }
function triple(acc: number, x: number, i: number): number { return acc + x + i }

export const mapOne = (xs: number[]): number[] => xs.map(oneArg)
export const mapTwo = (xs: number[]): number[] => xs.map(twoArgs)
export const mapOptional = (xs: number[]): number[] => xs.map(optionalIndex)
export const mapRest = (xs: number[]): number[] => xs.map(restArgs)
export const mapNone = (xs: number[]): number[] => xs.map(noArgs)
export const mapLiteralTwo = (xs: number[]): number[] => xs.map((x, i) => x + i)
export const mapLiteralRest = (xs: number[]): number[] => xs.map((...a) => a.length)
export const reducePair = (xs: number[]): number => xs.reduce(pair, 0)
export const reduceTriple = (xs: number[]): number => xs.reduce(triple, 0)
export const reduceLiteralTriple = (xs: number[]): number => xs.reduce((acc, x, i) => acc + x + i, 0)
export const reduceNoInit = (xs: number[]): number => xs.reduce((acc, x) => acc + x)

// --- recursion gate for read-only arrays -------------------------------------

export function callRecursive(t: Tree): ReadonlyArray<string> {
  return t.kids.length === 0 ? [t.name] : t.kids.map((k) => callRecursive(k)).flat()
}

export function referenceRecursive(t: Tree): ReadonlyArray<ReadonlyArray<string>> {
  return t.kids.map(referenceRecursive)
}

// `commentOnly(` and "commentOnly(" occur only in a comment and a string.
export function commentOnly(t: Tree): ReadonlyArray<string> {
  // commentOnly(t) would recurse here, but this line is only a comment
  const note = "commentOnly(t)"
  return t.kids.map((k) => k.name + note)
}

export function shadowedName(t: Tree): ReadonlyArray<string> {
  const other = (k: Tree): string => k.name
  return t.kids.map((k) => other(k))
}

// --- registered Array rows ---------------------------------------------------

export const sliceTwo = (xs: number[]): number[] => xs.slice(1, 3)
export const sliceOne = (xs: number[]): number[] => xs.slice(1)
export const sliceNone = (xs: number[]): number[] => xs.slice()
export const concatArrays = (xs: number[], ys: number[]): number[] => xs.concat(ys)
export const concatElement = (xs: number[][], y: number[]): number[][] => xs.concat(y)
export const includesNum = (xs: number[], x: number): boolean => xs.includes(x)
export const includesFrom = (xs: number[], x: number): boolean => xs.includes(x, 1)
export const includesStr = (xs: string[], x: string): boolean => xs.includes(x)
export const indexOfNum = (xs: number[], x: number): number => xs.indexOf(x)
export const joinNums = (xs: number[]): string => xs.join(",")

// --- thrown types and catches through block-bodied lambdas -----------------------

function thrower(b: boolean): number {
  if (b) {
    throw "boom"
  }
  return 1
}

// T-P0-30: a throw inside a block-bodied callback propagates out of the
// function that runs it; a callback that only computes does not make it throw.
export const lambdaThrower = (xs: number[]): number[] =>
  xs.map((x) => {
    if (x < 0) {
      throw "neg"
    }
    return x
  })

export const lambdaCalm = (xs: number[]): number[] =>
  xs.map((x) => {
    const y = x + 1
    return y
  })

export const lambdaCallsThrower = (xs: boolean[]): number[] =>
  xs.map((b) => {
    const r = thrower(b)
    return r
  })

// A catch inside a lambda body over an unknown-thrown union is refused like any other.
export const lambdaSwallower = (xs: string[]): string[] =>
  xs.map((s) => {
    try {
      console.log(s)
    } catch (e) {
      return "x"
    }
    return s
  })
