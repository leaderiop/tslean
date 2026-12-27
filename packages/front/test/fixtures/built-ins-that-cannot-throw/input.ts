// T-P6-322: what a built-in without a model can throw by itself, beside a `throw`, in a `try`, and with a callback.

type Point = { readonly x: number; readonly y: number }

// --- nothing: a `throw` beside it and a `catch` around it are accepted
export const fixedBesideThrow = (n: number): string => {
  if (n < 0) throw new Error("negative")
  return n.toFixed(2)
}
export const fixedInTry = (n: number): string => {
  try {
    return n.toFixed(2)
  } catch {
    return ""
  }
}
export const fixedInFinally = (n: number): string => {
  try {
    return n.toFixed()
  } finally {
    n = 0
  }
}
const DIGITS = 2
export const digitsByConst = (n: number): string => {
  const d = 2 as const
  const same = d
  const inner = (): string => n.toFixed(d)
  if (n < 0) throw new Error("negative")
  return n.toFixed(d) + n.toFixed(same) + n.toFixed(DIGITS) + inner()
}
export const repeated = (s: string): string => {
  if (s === "") throw new Error("empty")
  return s.repeat(3)
}
export const hexadecimal = (n: number): string => {
  if (n < 0) throw new Error("negative")
  return n.toString(16)
}
export const joined = (xs: readonly number[]): string => {
  if (xs.length === 0) throw new Error("empty")
  return xs.join("-")
}
export const upper = (s: string): string => {
  if (s === "") throw new Error("empty")
  return s.toUpperCase().padStart(4, "0")
}
export const normalized = (s: string): string => {
  if (s === "") throw new Error("empty")
  return s.normalize("NFC")
}
export const compared = (a: string, b: string): number => {
  if (a === "") throw new Error("empty")
  return a.localeCompare(b)
}
export const utcText = (d: Date): string => {
  if (d.getTime() < 0) throw new Error("before the epoch")
  return d.toUTCString()
}
export const foundIndex = (xs: readonly number[]): number => {
  if (xs.length === 0) throw new Error("empty")
  return xs.findIndex((x) => x > 1)
}

// --- one error that the catalogue names: the `catch` is over a known type, a `throw` of another type is not
export const fixedTooLong = (): string => {
  try {
    return (1).toFixed(101)
  } catch {
    return "RangeError"
  }
}
export const fixedAnyDigits = (n: number, d: number): string => {
  try {
    return n.toFixed(d)
  } catch {
    return "RangeError"
  }
}
export const reducedInTry = (xs: readonly number[]): number => {
  try {
    return xs.reduce((a, b) => a + b)
  } catch {
    return -1
  }
}
export const isoInTry = (d: Date): string => {
  try {
    return d.toISOString()
  } catch {
    return "RangeError"
  }
}
export const isoAlone = (d: Date): string => d.toISOString()
export const twoOwnErrors = (xs: readonly number[], d: number): string => xs.reduce((a, b) => a + b).toFixed(d)
export const twoOwnErrorsInTry = (xs: readonly number[], d: number): string => {
  try {
    return xs.reduce((a, b) => a + b).toFixed(d)
  } catch {
    return ""
  }
}
export const fixedAnyDigitsBesideThrow = (n: number, d: number): string => {
  if (n < 0) throw new Error("negative")
  return n.toFixed(d)
}
export const fixedTooLongBesideThrow = (n: number): string => {
  if (n < 0) throw new Error("negative")
  return n.toFixed(101)
}

// --- a callback throws what it throws
const checked = (x: number): boolean => {
  if (x < 0) throw new Error("negative")
  return x > 1
}
export const callbackThrows = (xs: readonly number[]): number => {
  if (xs.length === 0) throw new Error("empty")
  return xs.findIndex(checked)
}
export const callbackThrowsAnother = (xs: readonly number[]): number => {
  if (xs.length === 0) throw "empty"
  return xs.findIndex(checked)
}
export const callbackInTry = (xs: readonly number[]): number => {
  try {
    return xs.findIndex(checked)
  } catch {
    return -2
  }
}

// --- anything: user code runs, or the arguments decide in a way the call does not show
export const localeInTry = (n: number, tag: string): string => {
  try {
    return n.toLocaleString(tag)
  } catch {
    return ""
  }
}
export const localeBesideThrow = (n: number, tag: string): string => {
  if (n < 0) throw new Error("negative")
  return n.toLocaleString(tag)
}
export const joinedRecords = (ps: readonly Point[]): string => {
  if (ps.length === 0) throw new Error("empty")
  return ps.join("-")
}
export const localeInFinally = (n: number, tag: string): string => {
  try {
    return n.toLocaleString(tag)
  } finally {
    n = 0
  }
}

// --- a modelled built-in that throws
export const parsed = (text: string): number => (JSON.parse(text) as number[]).length

// --- a type that claims a value: nothing tests the claim, so the call can throw what any argument makes it throw
type Two = { readonly digits: 2 }
const dyn = (): number => 200
const isTwo = (_n: number): _n is 2 => true
const isNone = (_n: number | undefined): _n is undefined => _n !== undefined
const isForm = (_s: string): _s is "NFC" => true
const isLetter = (_n: number): _n is 65 => true
function assertTwo(_n: number): asserts _n is 2 {}
const two = (): 2 => dyn() as 2
export const digitsByPredicate = (n: number): string => {
  const d = dyn()
  if (isTwo(d)) {
    try {
      return n.toFixed(d)
    } catch {
      return "RangeError"
    }
  }
  return ""
}
export const digitsByAssertion = (n: number): string => {
  const d = dyn()
  assertTwo(d)
  try {
    return n.toFixed(d)
  } catch {
    return "RangeError"
  }
}
export const digitsByCast = (n: number): string => {
  const d = dyn() as 2
  try {
    return n.toFixed(d)
  } catch {
    return "RangeError"
  }
}
export const digitsByParameter = (n: number, d: 2): string => {
  try {
    return n.toFixed(d)
  } catch {
    return "RangeError"
  }
}
export const digitsByField = (n: number, o: Two): string => {
  try {
    return n.toFixed(o.digits)
  } catch {
    return "RangeError"
  }
}
export const digitsByResult = (n: number): string => {
  try {
    return n.toFixed(two())
  } catch {
    return "RangeError"
  }
}
export const digitsByAbsence = (n: number, d?: number): string => {
  if (isNone(d)) {
    try {
      return n.toFixed(d)
    } catch {
      return "RangeError"
    }
  }
  return ""
}
export const formByPredicate = (s: string, form: string): string => {
  if (isForm(form)) {
    try {
      return s.normalize(form)
    } catch {
      return "RangeError"
    }
  }
  return ""
}
export const letterByPredicate = (n: number): string => {
  if (isLetter(n)) {
    try {
      return String.fromCodePoint(n)
    } catch {
      return "RangeError"
    }
  }
  return ""
}
export const digitsByWrite = (n: number, more: boolean): string => {
  let d = 2
  if (more) d = 200
  try {
    return n.toFixed(d)
  } catch {
    return "RangeError"
  }
}
export const digitsByCastBesideThrow = (n: number): string => {
  const d = dyn() as 2
  if (n < 0) throw new Error("negative")
  return n.toFixed(d)
}

// --- a text longer than the engine allows, which the arguments alone show
export const paddedTooLong = (): string => {
  try {
    return "a".padEnd(1073741824)
  } catch {
    return "RangeError"
  }
}
export const repeatedTooLong = (): string => {
  try {
    return "ab".repeat(1073741824)
  } catch {
    return "RangeError"
  }
}
export const paddedTooLongBesideThrow = (s: string): string => {
  const width = 1073741824
  if (s === "") throw new Error("empty")
  return s.padStart(width, "0")
}
/** The width is not known, so the realm assumption on the greatest length covers it. */
export const paddedInTry = (s: string, width: number): string => {
  try {
    return s.padStart(width)
  } catch {
    return "RangeError"
  }
}
