/** T-P6-358: functions that take a callback, given a recursive function by `input.ts`. */
type Step = (n: number) => number
interface Box {
  readonly step: Step
}

export const app = (f: Step, n: number): number => f(n)

/** It passes the callback on. */
export const viaOther = (f: Step, n: number): number => app(f, n) + 1

/** Only `viaInner` is given a recursive function by another module. */
const inner = (f: Step, n: number): number => f(n) * 2
export const viaInner = (f: Step, n: number): number => inner(f, n)

/** Two callbacks: one recursive function gives itself as the first, another as the second, a third as one here and as the other elsewhere. */
export const viaFirst = (f: Step, g: Step, n: number): number => f(n) + g(0)
export const viaSecond = (f: Step, n: number): number => viaFirst((x) => x, f, n)

/** Only `fourth` gives itself to these two, once as the one callback and once as the other. */
export const viaFourth = (f: Step, g: Step, n: number): number => f(n) + g(0)
export const viaFourthToo = (f: Step, n: number): number => viaFourth((x) => x, f, n)
/** One function gives itself as the first callback, another one as the second. */
export const viaEither = (f: Step, g: Step, n: number): number => f(n) + g(0)
/** Its second callback changes, and is no recursive function. */
export const viaPartly = (f: Step, g: Step, n: number): number => (n <= 0 ? f(0) + g(1) : viaPartly(g, (x) => f(x) + 1, n - 1))

/** It gives the callback to itself, unchanged. */
export const viaSelf = (f: Step, k: number, n: number): number => (k <= 0 ? f(n) : viaSelf(f, k - 1, n) + 1)

/** It gives itself another callback at each call. */
export const viaChanging = (f: Step, k: number, n: number): number => (k <= 0 ? f(n) : viaChanging((m) => f(m) + k, k - 1, n))

/** Two that call one another; the second one also takes a function nobody gives a recursive one to. */
export const viaEven = (f: Step, k: number): number => (k <= 0 ? f(k) : viaOdd(k - 1, f, (x) => x + 1))
export const viaOdd = (k: number, f: Step, g: Step): number => (k <= 0 ? f(k) + g(1) : viaEven(f, k - 1))

/** One callback stays, another changes. */
export const viaBoth = (f: Step, k: number, g: Step): number => (k <= 0 ? f(g(1)) : viaBoth(f, k - 1, (x) => g(f(x)) + 1))

/** Two that change place. */
export const viaSwap = (f: Step, g: Step, k: number): number => (k <= 0 ? f(1) + g(0) : viaSwap(g, (x) => f(x) + g(x), k - 1))

/** Two that call one another with another callback, at another place. */
export const viaTurns = (k: number, f: Step): number => (k <= 0 ? f(0) : viaTurnsBack((x) => f(x) + k, k - 1, "a"))
const viaTurnsBack = (g: Step, k: number, s: string): number => (k <= 0 ? g(0) + s.length : viaTurns(k - 1, (x) => g(x) * 2))

/** Loops and a `try` with locals, around calls of itself. */
export const viaCarried = (f: Step, k: number): number => {
  if (k < 0) return f(0)
  let sum = 0
  for (let i = 0; i < k; i++) sum += viaCarried((x) => f(x) + i, i - 1)
  try {
    sum += f(0)
  } catch {
    sum = -1
  } finally {
    sum += viaCarried(f, k - 1)
  }
  return sum
}

/** Names that the lemma binds itself. */
export const ε = (f: Step, γ: number, h: Step, a: number, x: number): number => (γ <= 0 ? f(a) + h(x) : ε(f, γ - 1, h, a, x))

/** It keeps its other callback in a list. */
export const viaListed = (f: Step, g: Step, k: number): number => {
  const all = [g]
  return k <= 0 ? f(0) + all.length : viaListed(f, g, k - 1)
}

export const viaLoops = (f: Step, n: number): number => {
  let sum = 0
  for (let i = 0; i < 2; i++) sum += f(n)
  for (const x of [n, 0, 1]) {
    if (x > 1) continue
    const h = (y: number): number => f(y) + x
    sum += h(0)
  }
  while (sum < 3) {
    sum += f(0) + 1
    if (sum === 2) break
  }
  return sum
}

export const viaTry = (f: Step, n: number): number => {
  try {
    return f(n)
  } catch {
    return -1
  }
}

export const viaFinally = (f: Step, n: number): number => {
  let sum = 0
  try {
    sum = f(n)
  } catch {
    sum = 1
  } finally {
    sum += f(0)
  }
  return sum
}

export const viaLocals = (f: Step, n: number): number => {
  const g = f
  const h = (x: number): number => g(x) + 1
  const k = n > 1 ? h : g
  return app(h, n) + k(n)
}

export const viaRecord = (f: Step, n: number): number => {
  const box: Box = { step: f }
  const g = box.step
  return g(n)
}

export const viaSwitch = (f: Step, n: number): number => {
  switch (n) {
    case 0:
      return f(0)
    case 1: {
      const g = f
      return g(1) + 1
    }
    default:
      return f(n)
  }
}

/** The callbacks of the library. */
export const viaLibrary = (f: Step, n: number): number =>
  [n, 0].map(f).length + [n, 0].filter((x) => f(x) >= 0).reduce((a, b) => a + f(b), 0) + ([n].some((x) => f(x) > 1) ? 1 : 0) + [0, n].toSorted((a, b) => f(b) - f(a))[0]!

/** The callback has another place, other parameters and another result. */
export const several = (s: string, f: (b: boolean, n: number) => string, g: () => number): string => s + f(true, g()) + f(false, 1)

/** A list built by a loop. */
export const listed = (xs: readonly number[], f: Step): readonly number[] => {
  const out: number[] = []
  for (const x of xs) out.push(f(x))
  return out
}

/** The callback returns nothing. */
export const each = (xs: readonly number[], f: (n: number) => void): void => {
  for (const x of xs) f(x)
}

/** Its sibling keeps its callback in a list. */
export const viaSibling = (f: Step, k: number): number => (k <= 0 ? f(0) : keeps((x) => x, k - 1))
const keeps = (g: Step, k: number): number => {
  const all = [g]
  return all.length + viaSibling((x) => x, k - 1)
}
export const viaBox = (box: Box, n: number): number => {
  const g = box.step
  return g(n)
}
export const viaRest = (n: number, ...fs: readonly Step[]): number => n + fs.length

/** Its callback takes a function itself. */
export const givesOne = (f: (g: Step, n: number) => number, n: number): number => f((x) => x + 1, n)

/** Nobody gives it a recursive function. */
export const unused = (f: Step, n: number): number => f(n) + 2

/** They ask first whether the callback is there: the type answers, and the answer is all Lean sees of it. */
export const viaTypeof = (f: Step, n: number): number => (typeof f === "function" ? f(n) : 0)
export const viaTruth = (f: Step, n: number): number => {
  if (!f || n > 90) return 0
  const g = f
  return g ? app(g, n) : 1
}
/** The callback is called, and given, where a local that may be absent is not. */
export const viaAbsent = (f: Step, n: number): number => {
  const x = small(n)
  const xs = few(n)
  return (x ?? f(n - 1)) + (xs?.map(f).length ?? 9)
}
export const small = (n: number): number | undefined => (n > 1 ? undefined : n)
export const few = (n: number): readonly number[] | undefined => (n > 2 ? undefined : [n - 1])
/** The loop hands on a variable that is given the callback, and that nothing reads. */
export const viaUnread = (f: Step, n: number): number => {
  let i = 0
  while (i < 2) {
    let h: Step = (x) => x
    if (n > 1) {
      h = f
      i++
    } else i += 3
    i++
  }
  return n > 0 ? f(n - 1) : i
}
